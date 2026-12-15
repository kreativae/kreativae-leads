import { db } from "@/db";
import { settings, waAccounts } from "@/db/schema";
import { garantirColunasWaAccounts } from "@/lib/garantir-colunas";
import { normalizarBaseUrl, type EvolutionServer } from "@/lib/whatsapp";
import { asc, eq } from "drizzle-orm";
import { ANTHROPIC_MODELS } from "@/lib/anthropic-models";

export const SETTING_KEYS = [
  "google_places_key",
  "serper_api_key",
  "anthropic_api_key",
  "anthropic_admin_api_key",
  "anthropic_model",
  "data_source", // auto | osm | places
  "wa_verify_token", // token secreto na URL do webhook da Evolution (?token=)
  "evolution_url",
  "evolution_api_key",
  "ig_access_token",
  "ig_user_id",
  "wa_enabled",
  "debug_panel_enabled",
  "debug_easter_egg_enabled",
  "resend_api_key",
  "resend_from_email",
  "automation_style", // "" (aleatório) | consultivo | direto | proximo | curto | pergunta
  "automation_include_about",
  "automation_wa_pause_ms",
  "automation_wa_template_br_body",
  "automation_wa_template_pt_body",
  "automation_wa_account_br",
  "automation_wa_account_pt",
  "automation_enabled",
  "vercel_api_token",
  "nav_order", // JSON com a ordem dos hrefs do menu lateral — compartilhada, nao por navegador
  "comandos_modelos", // JSON com os modelos salvos da aba Comandos — compartilhados entre a equipe
  "issuer_profile", // JSON com os dados de quem emite orçamentos (nome, morada, IBAN/BIC, Pix) — ver lib/emissor.ts
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

export async function getSetting(key: SettingKey): Promise<string | null> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1);
  return row?.value ?? null;
}

/** Database value takes precedence; falls back to env var. */
export async function getEffectiveSetting(
  key: SettingKey,
  envFallback?: string,
): Promise<string | null> {
  const v = await getSetting(key);
  if (v && v.trim()) return v.trim();
  const env = envFallback ? process.env[envFallback] : undefined;
  return env && env.trim() ? env.trim() : null;
}

/** Modelo do Claude usado na aba IA — o recomendado (primeiro da lista) se nunca configurado. */
export async function getAnthropicModel(): Promise<string> {
  const v = await getEffectiveSetting("anthropic_model", "ANTHROPIC_MODEL");
  return v || ANTHROPIC_MODELS[0].id;
}

export async function setSetting(
  key: SettingKey,
  value: string | null,
): Promise<void> {
  if (value === null) {
    await db.delete(settings).where(eq(settings.key, key));
    return;
  }
  await db
    .insert(settings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: new Date() },
    });
}

export function maskSecret(v: string | null): string | null {
  if (!v) return null;
  if (v.length <= 4) return "••••";
  return "••••" + v.slice(-4);
}

/**
 * Interruptor do omnichannel. Ausente = ligado, para nao mudar o
 * comportamento de quem ja usava antes deste botao existir.
 */
export async function isWaEnabled(): Promise<boolean> {
  const v = await getSetting("wa_enabled");
  return v !== "no";
}

/**
 * Interruptor do botão "Automatizar" do lead. Ausente = ligado, para nao
 * mudar o comportamento de quem ja usava antes deste botao existir.
 */
export async function isAutomationEnabled(): Promise<boolean> {
  const v = await getSetting("automation_enabled");
  return v !== "no";
}

/**
 * Interruptor mestre do painel de debug (/configuracoes/logs) — FAB e
 * ícone escondido incluídos. Desligado, nada disso funciona, não importa
 * o toggle do easter egg abaixo. Ausente = ligado, já que a funcionalidade
 * já estava no ar quando este toggle foi criado.
 */
export async function isDebugPanelEnabled(): Promise<boolean> {
  const v = await getSetting("debug_panel_enabled");
  return v !== "no";
}

/**
 * Interruptor só do easter egg (ícone de bug quase invisível + sequência
 * secreta em Configurações). Independente do painel em si: com o painel
 * ligado e isto desligado, o único jeito de entrar continua sendo o FAB
 * visível — a "brincadeira" some, o recurso não.
 */
export async function isDebugEasterEggEnabled(): Promise<boolean> {
  const v = await getSetting("debug_easter_egg_enabled");
  return v !== "no";
}

export interface IgConfig {
  accessToken: string;
  igUserId: string;
}

/** Credenciais do Instagram Business Discovery, ou null se nao configurado. */
export async function getIgConfig(): Promise<IgConfig | null> {
  const [accessToken, igUserId] = await Promise.all([
    getEffectiveSetting("ig_access_token", "IG_ACCESS_TOKEN"),
    getEffectiveSetting("ig_user_id", "IG_USER_ID"),
  ]);
  if (!accessToken || !igUserId) return null;
  return { accessToken, igUserId };
}

export interface ResendConfig {
  apiKey: string;
  from: string;
}

/** Credenciais do Resend (envio de e-mail), ou null se não configurado. */
export async function getResendConfig(): Promise<ResendConfig | null> {
  const [apiKey, from] = await Promise.all([
    getEffectiveSetting("resend_api_key", "RESEND_API_KEY"),
    getEffectiveSetting("resend_from_email", "RESEND_FROM_EMAIL"),
  ]);
  if (!apiKey || !from) return null;
  return { apiKey, from };
}

export interface WaAccount {
  id: string;
  label: string;
  instanceName: string | null;
  instanceToken: string | null;
  displayPhone: string | null;
  connectionState: string | null;
}

const COLUNAS_WA = {
  id: waAccounts.id,
  label: waAccounts.label,
  instanceName: waAccounts.instanceName,
  instanceToken: waAccounts.instanceToken,
  displayPhone: waAccounts.displayPhone,
  connectionState: waAccounts.connectionState,
};

/** Contas de WhatsApp (instâncias da Evolution) cadastradas. */
export async function listWaAccounts(): Promise<WaAccount[]> {
  await garantirColunasWaAccounts();
  return db.select(COLUNAS_WA).from(waAccounts).orderBy(asc(waAccounts.createdAt));
}

/** Servidor da Evolution configurado (URL + API key global), ou null. */
export async function getEvolutionServer(): Promise<EvolutionServer | null> {
  const [url, apiKey] = await Promise.all([
    getEffectiveSetting("evolution_url", "EVOLUTION_URL"),
    getEffectiveSetting("evolution_api_key", "EVOLUTION_API_KEY"),
  ]);
  if (!url || !apiKey) return null;
  return { baseUrl: normalizarBaseUrl(url), apiKey };
}

/**
 * Servidor + instância prontos pra enviar por uma conta. A apikey da própria
 * instância tem preferência (escopo menor); sem ela, a global.
 */
export async function getEnvioWa(
  conta: WaAccount,
): Promise<{ server: EvolutionServer; instance: string } | { error: string }> {
  if (!conta.instanceName)
    return {
      error: `A conta "${conta.label}" ainda não tem instância da Evolution. Edite em Configurações → WhatsApp.`,
    };
  const server = await getEvolutionServer();
  if (!server)
    return { error: "Evolution API não configurada (URL e API key em Configurações → WhatsApp)." };
  return {
    server: conta.instanceToken ? { ...server, apiKey: conta.instanceToken } : server,
    instance: conta.instanceName,
  };
}

export async function getWaAccount(id: string): Promise<WaAccount | null> {
  await garantirColunasWaAccounts();
  const [row] = await db.select(COLUNAS_WA).from(waAccounts).where(eq(waAccounts.id, id)).limit(1);
  return row ?? null;
}

/**
 * Conta certa pra abrir um contato frio num idioma. Prioriza a escolha
 * explícita em Configurações → Automação; sem ela, casa Portugal pelo
 * `label` (precisa ter "portugal" no nome) e BR fica com qualquer conta que
 * NAO seja essa — funciona mesmo se a conta do Brasil ficou com o nome
 * padrão antigo ("Principal") em vez de "Brasil".
 */
export async function getWaAccountForLocale(locale: "BR" | "PT"): Promise<WaAccount | null> {
  const contas = await listWaAccounts();
  if (contas.length === 0) return null;

  const escolhidoId = await getSetting(
    locale === "PT" ? "automation_wa_account_pt" : "automation_wa_account_br",
  );
  if (escolhidoId) {
    const escolhido = contas.find((c) => c.id === escolhidoId);
    if (escolhido) return escolhido;
  }

  const pt = contas.find((c) => c.label.toLowerCase().includes("portugal"));
  if (locale === "PT") return pt ?? null;
  return contas.find((c) => c.id !== pt?.id) ?? null;
}

const AUTOMATION_STYLES = ["consultivo", "direto", "proximo", "curto", "pergunta"] as const;

const DEFAULT_WA_TEMPLATE_BODY: Record<"BR" | "PT", string> = {
  BR: "Olá! Sou da Kreativ.ae, estúdio de criação de sites. Vi a {{empresa}} e percebi que dá pra melhorar bastante a forma como o negócio aparece online. Topa ver algumas ideias rápidas, sem compromisso?",
  PT: "Olá! Sou da Kreativ.ae, estúdio especializado na criação de sites profissionais. Reparei que há espaço para melhorar a forma como a {{empresa}} aparece online. Topa ver algumas ideias rápidas, sem qualquer compromisso?",
};

/** Primeira mensagem para um contato frio, por idioma. {{empresa}} vira o nome do lead. */
export interface AutomationWaTemplate {
  bodyTemplate: string;
}

export interface AutomationSettings {
  /** null = deixa o gerador escolher um estilo pseudo-aleatorio por lead. */
  style: (typeof AUTOMATION_STYLES)[number] | null;
  includeAbout: boolean;
  /** Pausa entre partes de uma mensagem em varias bolhas, em ms. */
  waPauseMs: number;
  templates: Record<"BR" | "PT", AutomationWaTemplate>;
}

/** Config editavel em Configuracoes -> Automacao, com os mesmos padroes de sempre quando nada foi mudado. */
export async function getAutomationSettings(): Promise<AutomationSettings> {
  const [style, includeAbout, pauseMs, brBody, ptBody] = await Promise.all([
    getSetting("automation_style"),
    getSetting("automation_include_about"),
    getSetting("automation_wa_pause_ms"),
    getSetting("automation_wa_template_br_body"),
    getSetting("automation_wa_template_pt_body"),
  ]);

  const pauseParsed = pauseMs ? Number(pauseMs) : NaN;

  return {
    style: (AUTOMATION_STYLES as readonly string[]).includes(style ?? "")
      ? (style as AutomationSettings["style"])
      : null,
    includeAbout: includeAbout === "yes",
    waPauseMs: Number.isFinite(pauseParsed) && pauseParsed >= 0 ? pauseParsed : 15_000,
    templates: {
      BR: {
        bodyTemplate: brBody || DEFAULT_WA_TEMPLATE_BODY.BR,
      },
      PT: {
        bodyTemplate: ptBody || DEFAULT_WA_TEMPLATE_BODY.PT,
      },
    },
  };
}

export async function getWaAccountByInstance(instanceName: string): Promise<WaAccount | null> {
  await garantirColunasWaAccounts();
  const [row] = await db
    .select(COLUNAS_WA)
    .from(waAccounts)
    .where(eq(waAccounts.instanceName, instanceName))
    .limit(1);
  return row ?? null;
}

export interface WaAccountInput {
  label: string;
  instanceName: string;
  instanceToken: string | null;
  displayPhone: string | null;
}

export async function createWaAccount(input: WaAccountInput): Promise<WaAccount> {
  await garantirColunasWaAccounts();
  const [row] = await db.insert(waAccounts).values(input).returning(COLUNAS_WA);
  return row;
}

export async function updateWaAccount(
  id: string,
  patch: Partial<WaAccountInput & { connectionState: string | null }>,
): Promise<WaAccount | null> {
  await garantirColunasWaAccounts();
  const [row] = await db
    .update(waAccounts)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(waAccounts.id, id))
    .returning(COLUNAS_WA);
  return row ?? null;
}

export async function deleteWaAccount(id: string): Promise<void> {
  await db.delete(waAccounts).where(eq(waAccounts.id, id));
}
