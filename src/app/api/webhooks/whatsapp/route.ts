import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { db } from "@/db";
import { conversations, leads, messages } from "@/db/schema";
import { garantirColunasMensagens } from "@/lib/garantir-colunas";
import { and, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import {
  getEffectiveSetting,
  getEnvioWa,
  getWaAccountByInstance,
  updateWaAccount,
  type WaAccount,
} from "@/lib/settings-db";
import { getWaMediaBase64 } from "@/lib/whatsapp";
import {
  parseEvolutionWebhook,
  variantesTelefoneBr,
  type EvoMensagem,
  type EvoStatus,
  type TipoMidia,
} from "@/lib/evolution-webhook";
import { uploadToBlob } from "@/lib/blob";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

function iguais(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * A Evolution não assina o webhook. Aceita o POST se a URL trouxer o token
 * secreto (?token=, é como as instâncias criadas por aqui são configuradas)
 * ou se o "apikey" que a Evolution manda no corpo bater com a API key global
 * ou com a da instância — cobre instância configurada à mão no painel.
 */
async function autorizado(
  req: Request,
  corpoApikey: unknown,
  conta: WaAccount | null,
): Promise<boolean> {
  const token = new URL(req.url).searchParams.get("token");
  const esperado = await getEffectiveSetting("wa_verify_token", "WA_VERIFY_TOKEN");
  if (token && esperado && iguais(token, esperado)) return true;

  if (typeof corpoApikey !== "string" || !corpoApikey) return false;
  const global = await getEffectiveSetting("evolution_api_key", "EVOLUTION_API_KEY");
  if (global && iguais(corpoApikey, global)) return true;
  return !!conta?.instanceToken && iguais(corpoApikey, conta.instanceToken);
}

interface MidiaSalva {
  type: TipoMidia;
  mediaUrl: string;
  mimeType: string;
  fileName: string | null;
}

/**
 * Sobe uma cópia nossa da mídia pro Blob. O base64 normalmente vem no
 * próprio webhook; se não vier, pede pra Evolution. Qualquer falha cai no
 * texto/placeholder em vez de perder a mensagem.
 */
async function salvarMidia(msg: EvoMensagem, conta: WaAccount | null): Promise<MidiaSalva | null> {
  const m = msg.media;
  if (!m) return null;
  let base64 = m.base64;
  let mimeType = m.mimeType;
  if (!base64 && conta) {
    const envio = await getEnvioWa(conta);
    if (!("error" in envio)) {
      const r = await getWaMediaBase64({ ...envio, messageId: msg.id });
      if (r.ok) {
        base64 = r.base64;
        mimeType = mimeType ?? r.mimeType;
      }
    }
  }
  if (!base64) {
    await logEvent({
      source: "whatsapp_webhook",
      status: "error",
      message: `Mídia sem conteúdo (${m.type}) — ligue "Webhook base64" na instância`,
    });
    return null;
  }
  const tipoMime = (mimeType ?? "application/octet-stream").split(";")[0].trim();
  try {
    const bytes = Buffer.from(base64.replace(/^data:[^,]+,/, ""), "base64");
    const mediaUrl = await uploadToBlob({
      bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      contentType: tipoMime,
      filename: m.fileName ?? `${m.type}.${tipoMime.split("/")[1] ?? "bin"}`,
    });
    return { type: m.type, mediaUrl, mimeType: tipoMime, fileName: m.fileName };
  } catch (err) {
    await logEvent({
      source: "whatsapp_webhook",
      status: "error",
      message: `Falha ao subir mídia no Blob (${m.type})`,
      detail: String(err),
    });
    return null;
  }
}

async function findLeadByPhone(phone: string): Promise<string | null> {
  const last9s = [...new Set(variantesTelefoneBr(phone).map((v) => v.slice(-9)))].filter(
    (l9) => l9.length >= 8,
  );
  if (last9s.length === 0) return null;

  const byWhats = await db
    .select({ id: leads.id })
    .from(leads)
    .where(and(isNotNull(leads.whatsapp), or(...last9s.map((l9) => ilike(leads.whatsapp, `%${l9}`)))))
    .limit(1);
  if (byWhats[0]) return byWhats[0].id;

  const byPhone = await db
    .select({ id: leads.id })
    .from(leads)
    .where(and(isNotNull(leads.phone), or(...last9s.map((l9) => ilike(leads.phone, `%${l9}`)))))
    .limit(1);
  return byPhone[0]?.id ?? null;
}

async function aplicarStatus(st: EvoStatus) {
  const quando = st.timestamp;
  if (st.status === "read") {
    // "Lida" às vezes chega sem o "entregue" antes: quem leu recebeu.
    await db
      .update(messages)
      .set({
        status: "read",
        readAt: sql`coalesce(${messages.readAt}, ${quando})`,
        deliveredAt: sql`coalesce(${messages.deliveredAt}, ${quando})`,
      })
      .where(eq(messages.waMessageId, st.id));
  } else if (st.status === "delivered") {
    await db
      .update(messages)
      .set({ deliveredAt: sql`coalesce(${messages.deliveredAt}, ${quando})` })
      .where(eq(messages.waMessageId, st.id));
    // O status só avança: um "delivered" atrasado não desfaz o "read".
    await db
      .update(messages)
      .set({ status: "delivered" })
      .where(and(eq(messages.waMessageId, st.id), sql`${messages.status} = 'sent'`));
  } else if (st.status === "failed") {
    await db.update(messages).set({ status: "failed" }).where(eq(messages.waMessageId, st.id));
    await logEvent({
      source: "whatsapp_webhook",
      status: "error",
      message: "Mensagem não entregue pelo WhatsApp",
      detail: `id ${st.id}`,
    });
  }
}

async function gravarMensagem(msg: EvoMensagem, conta: WaAccount | null) {
  // A Evolution reenvia (retry) e também ecoa o que mandamos pela API: o
  // waMessageId é o mesmo que gravamos no envio, então o dedup cobre os dois.
  const existing = await db
    .select({ id: messages.id })
    .from(messages)
    .where(eq(messages.waMessageId, msg.id))
    .limit(1);
  if (existing.length > 0) return;

  const midia = await salvarMidia(msg, conta);
  const bodyText = midia ? msg.media?.caption ?? "" : msg.text;
  const preview = (bodyText || (midia ? `[${midia.type}]` : "")).slice(0, 140);
  const leadId = await findLeadByPhone(msg.phone);
  const now = new Date();
  const entrada = !msg.fromMe;

  const [convo] = await db
    .insert(conversations)
    .values({
      contactPhone: msg.phone,
      contactName: msg.pushName,
      leadId,
      waAccountId: conta?.id ?? null,
      lastMessageAt: now,
      lastMessagePreview: preview,
      lastInboundAt: entrada ? now : null,
      unreadCount: entrada ? 1 : 0,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [conversations.contactPhone, conversations.waAccountId],
      set: {
        contactName: msg.pushName ?? undefined,
        leadId: sql`coalesce(${conversations.leadId}, ${leadId})`,
        lastMessageAt: now,
        lastMessagePreview: preview,
        ...(entrada
          ? { lastInboundAt: now, unreadCount: sql`${conversations.unreadCount} + 1` }
          : // Respondeu pelo celular = já leu a conversa.
            { unreadCount: 0 }),
        updatedAt: now,
      },
    })
    .returning();

  await db
    .insert(messages)
    .values({
      conversationId: convo.id,
      direction: entrada ? "in" : "out",
      body: bodyText,
      waMessageId: msg.id,
      status: entrada ? "received" : "sent",
      type: midia ? midia.type : "text",
      mediaUrl: midia?.mediaUrl ?? null,
      mimeType: midia?.mimeType ?? null,
      fileName: midia?.fileName ?? null,
    })
    // Corrida com o insert do envio pela API (eco chegou antes do nosso
    // insert terminar): quem chegou primeiro fica.
    .onConflictDoNothing({ target: messages.waMessageId });

  if (entrada)
    await logEvent({
      source: "whatsapp_webhook",
      status: "ok",
      message: `Mensagem de ${msg.phone}: ${bodyText.slice(0, 80)}`,
      leadId,
    });
}

export async function POST(req: Request) {
  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: true }); // ACK pra não ficar em retry
  }

  const eventos = parseEvolutionWebhook(payload);
  const instance = eventos.find((e) => e.kind !== "ignore");
  const conta =
    instance && "instance" in instance ? await getWaAccountByInstance(instance.instance) : null;

  if (!(await autorizado(req, payload.apikey, conta)))
    return NextResponse.json({ ok: false, error: "Token inválido." }, { status: 401 });

  await garantirColunasMensagens();

  try {
    for (const ev of eventos) {
      if (ev.kind === "ignore") continue;
      if (!conta && ev.kind === "message" && !ev.fromMe) {
        await logEvent({
          source: "whatsapp_webhook",
          status: "error",
          message: "Instância desconhecida recebeu mensagem",
          detail: `instance "${ev.instance}" não bate com nenhuma conta cadastrada — a conversa fica sem número para responder.`,
        });
      }
      if (ev.kind === "status") await aplicarStatus(ev);
      else if (ev.kind === "message") await gravarMensagem(ev, conta);
      else if (ev.kind === "connection" && conta) {
        await updateWaAccount(conta.id, { connectionState: ev.state });
        if (ev.state === "close")
          await logEvent({
            source: "whatsapp_webhook",
            status: "error",
            message: `WhatsApp desconectado: ${conta.label}`,
            detail: "Reconecte lendo o QR code em Configurações → WhatsApp.",
          });
      }
    }
  } catch (err) {
    console.error("WhatsApp webhook error:", err);
    await logEvent({
      source: "whatsapp_webhook",
      status: "error",
      message: "Erro ao processar payload do webhook",
      detail: String(err),
    });
  }

  return NextResponse.json({ ok: true });
}
