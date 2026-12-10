import { db } from "@/db";
import { conversations, leads, messages } from "@/db/schema";
import { garantirColunasMensagens } from "@/lib/garantir-colunas";
import { desc, eq, sql } from "drizzle-orm";
import {
  getAutomationSettings,
  getEnvioWa,
  getWaAccount,
  getWaAccountForLocale,
  type ResendConfig,
} from "@/lib/settings-db";
import { sendWaText } from "@/lib/whatsapp";
import { digitsOnly } from "@/lib/phone";
import { sendEmail } from "@/lib/email";
import { logEvent } from "@/lib/system-log";
import {
  buildWhatsappMessage,
  emailSubject,
  textoParaHtmlEmail,
  type MessageLead,
  type MessageStyle,
} from "@/lib/messages";

const MAX_PARTES = 10;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export interface AutomationLead {
  id: string;
  companyName: string;
  whatsapp: string | null;
  email: string | null;
  country: string;
}

/**
 * A mesma "Abordagem pronta" do drawer: leva em conta se o lead tem site e
 * o diagnostico coletado. WhatsApp nao leva assinatura; o e-mail leva.
 * `style`/`includeAbout` vem de Configurações → Automação — fica a cargo de
 * quem chama buscar isso (getAutomationSettings) e passar aqui; a função
 * continua pura e sem I/O, então dá pra testar sem tocar no banco.
 */
export function buildAutomationContent(
  lead: MessageLead,
  senderName: string | null,
  opts: { style?: MessageStyle; includeAbout?: boolean } = {},
): { message: string; subject: string; html: string } {
  const useAnalysis = (lead.websiteChecks?.length ?? 0) > 0;
  const geracaoOpts = { useAnalysis, style: opts.style, includeAbout: opts.includeAbout };
  const message = buildWhatsappMessage(lead, geracaoOpts);
  const subject = emailSubject(lead);
  const corpoEmail = buildWhatsappMessage(lead, {
    ...geracaoOpts,
    includeSignature: true,
    senderName,
  });
  const html = textoParaHtmlEmail(corpoEmail);
  return { message, subject, html };
}

export interface EnvioResult {
  ok: boolean;
  detail: string;
  semConversa: boolean;
}

/** {{empresa}} → nome do lead na primeira mensagem configurada por idioma. */
export function renderWaTemplateBody(bodyTemplate: string, companyName: string): string {
  return bodyTemplate.replaceAll("{{empresa}}", companyName);
}

/**
 * Pela Evolution não existe janela de 24h nem template: manda as partes
 * direto. Usa a conta da conversa que já existe com o lead (pra continuar
 * no mesmo número); sem conversa, a conta do idioma do lead, abrindo com a
 * "primeira mensagem" configurada antes da abordagem. `semConversa: true`
 * só quando não há conta nenhuma pra mandar — aí quem chamou cai pra e-mail.
 */
export async function sendViaWhatsapp(
  lead: AutomationLead,
  partesEntrada: string[],
): Promise<EnvioResult> {
  await garantirColunasMensagens();
  const partes = partesEntrada
    .filter((m) => typeof m === "string" && m.trim().length > 0)
    .map((m) => m.trim())
    .slice(0, MAX_PARTES);

  if (partes.length === 0 || !lead.whatsapp)
    return {
      ok: false,
      semConversa: false,
      detail: "Mensagem ausente, ou WhatsApp do lead ausente.",
    };

  const [convoExistente] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.leadId, lead.id))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(1);

  const locale: "BR" | "PT" = lead.country === "PT" ? "PT" : "BR";
  const conta =
    (convoExistente?.waAccountId ? await getWaAccount(convoExistente.waAccountId) : null) ??
    (await getWaAccountForLocale(locale));
  if (!conta)
    return {
      ok: false,
      semConversa: true,
      detail: `Não há conta de WhatsApp configurada pra ${locale === "PT" ? "Portugal" : "Brasil"}.`,
    };
  const envio = await getEnvioWa(conta);
  if ("error" in envio) return { ok: false, semConversa: true, detail: envio.error };

  const destino = convoExistente?.contactPhone ?? lead.whatsapp;
  if (conta.displayPhone && digitsOnly(conta.displayPhone) === digitsOnly(destino))
    // Dado errado no lead (ex.: capturado o widget do próprio site,
    // apontando pro nosso número).
    return {
      ok: false,
      semConversa: false,
      detail: "WhatsApp cadastrado neste lead é o mesmo número da nossa conta — corrija o número do lead antes de automatizar.",
    };

  const { waPauseMs, templates } = await getAutomationSettings();
  // Contato frio: a primeira mensagem configurada abre a conversa antes da
  // abordagem — mesmo texto que antes ia como template da Meta.
  const fila = convoExistente
    ? partes
    : [renderWaTemplateBody(templates[locale].bodyTemplate, lead.companyName), ...partes];

  let convo = convoExistente;
  if (!convo) {
    const now = new Date();
    [convo] = await db
      .insert(conversations)
      .values({
        leadId: lead.id,
        contactName: lead.companyName,
        waAccountId: conta.id,
        contactPhone: destino,
        lastMessageAt: now,
      })
      .onConflictDoUpdate({
        target: [conversations.contactPhone, conversations.waAccountId],
        set: { leadId: sql`coalesce(${conversations.leadId}, ${lead.id})` },
      })
      .returning();
  }

  let enviadas = 0;
  let ultimoErro: string | null = null;
  for (let i = 0; i < fila.length; i++) {
    const parte = fila[i];
    const result = await sendWaText({ ...envio, to: destino, body: parte });
    if (!result.ok) {
      ultimoErro = result.error ?? "Falha no envio.";
      break; // para na primeira falha — nao manda partes fora de ordem
    }
    enviadas++;
    await db
      .insert(messages)
      .values({
        conversationId: convo.id,
        direction: "out",
        body: parte,
        waMessageId: result.waMessageId ?? null,
        status: "sent",
        type: "text",
      })
      .onConflictDoNothing({ target: messages.waMessageId });
    if (i < fila.length - 1) await sleep(waPauseMs);
  }
  if (enviadas > 0) {
    const now = new Date();
    await db
      .update(conversations)
      .set({
        lastMessageAt: now,
        lastMessagePreview: fila[enviadas - 1].slice(0, 140),
        updatedAt: now,
      })
      .where(eq(conversations.id, convo.id));
  }
  const ok = enviadas === fila.length;
  return {
    ok,
    semConversa: false,
    detail: ok
      ? ""
      : enviadas > 0
        ? `${enviadas}/${fila.length} parte(s) enviada(s) — parou em: ${ultimoErro}`
        : ultimoErro ?? "Falha no envio.",
  };
}

export async function sendViaEmail(
  lead: AutomationLead,
  resendConfig: ResendConfig | null,
  subject: string,
  html: string,
): Promise<{ ok: boolean; detail: string }> {
  if (!resendConfig || !lead.email || !subject.trim() || !html)
    return {
      ok: false,
      detail: "E-mail não configurado, ou faltou e-mail do lead, assunto ou conteúdo.",
    };
  const result = await sendEmail({
    apiKey: resendConfig.apiKey,
    from: resendConfig.from,
    to: lead.email,
    subject: subject.trim(),
    html,
  });
  return { ok: result.ok, detail: result.ok ? "" : result.error ?? "Falha no envio." };
}

/** Grava o resultado da automação no lead e no log. */
export async function finalizeAutomation(opts: {
  leadId: string;
  companyName: string;
  ok: boolean;
  canalUsado: "whatsapp" | "email";
  detail: string;
  caiuParaEmail: boolean;
}) {
  const { leadId, companyName, ok, canalUsado, detail, caiuParaEmail } = opts;
  const [updated] = await db
    .update(leads)
    .set({
      automationStatus: ok ? "done" : "failed",
      automationChannel: canalUsado,
      automationAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(leads.id, leadId))
    .returning();

  await logEvent({
    source: "automation",
    status: ok ? "ok" : "error",
    message: caiuParaEmail
      ? `WhatsApp indisponível — caiu para e-mail: ${companyName}`
      : `${canalUsado === "whatsapp" ? "WhatsApp" : "E-mail"} ${ok ? "enviado" : "falhou"}: ${companyName}`,
    detail: ok ? null : detail,
    leadId,
  });

  return updated;
}
