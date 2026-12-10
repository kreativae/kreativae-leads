/**
 * Cliente da Evolution API (v2) — WhatsApp via instâncias conectadas por QR
 * code, sem a Cloud API da Meta. Cada número nosso é uma instância na
 * Evolution; a URL do servidor e a API key global ficam em Configurações →
 * WhatsApp (settings "evolution_url" / "evolution_api_key").
 *
 * Diferente da Meta, não existe janela de 24h nem template aprovado: dá pra
 * mandar texto livre para qualquer número a qualquer momento.
 */

export interface EvolutionServer {
  /** Sem barra no final, ex.: https://evo.kreativ.ae */
  baseUrl: string;
  /** API key global do servidor (AUTHENTICATION_API_KEY). */
  apiKey: string;
}

export interface WaSendResult {
  ok: boolean;
  waMessageId?: string;
  error?: string;
}

export function normalizarBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

interface EvoErro {
  status?: number;
  error?: string;
  message?: unknown;
  response?: { message?: unknown };
}

/** A Evolution devolve o erro em formatos diferentes conforme a rota/versão. */
export function erroEvolution(data: unknown, httpStatus: number): string {
  const d = (data ?? {}) as EvoErro;
  const partes: string[] = [];
  const coletar = (v: unknown) => {
    if (typeof v === "string" && v.trim()) partes.push(v.trim());
    else if (Array.isArray(v)) v.forEach(coletar);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (o.exists === false && typeof o.number === "string")
        partes.push(`O número ${o.number} não tem WhatsApp.`);
      else if (typeof o.message === "string") partes.push(o.message);
    }
  };
  coletar(d.response?.message);
  coletar(d.message);
  if (partes.length === 0 && typeof d.error === "string") partes.push(d.error);
  return partes.length > 0
    ? partes.join(" — ")
    : `Evolution respondeu HTTP ${httpStatus}.`;
}

async function chamar<T>(
  server: EvolutionServer,
  path: string,
  init: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }> {
  let res: Response;
  try {
    res = await fetch(`${normalizarBaseUrl(server.baseUrl)}${path}`, {
      method: init.method ?? "GET",
      headers: {
        apikey: server.apiKey,
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(init.timeoutMs ?? 20_000),
      cache: "no-store",
    });
  } catch {
    return { ok: false, error: "Sem conexão com o servidor da Evolution.", status: 0 };
  }
  const data = (await res.json().catch(() => ({}))) as T;
  if (!res.ok) return { ok: false, error: erroEvolution(data, res.status), status: res.status };
  return { ok: true, data };
}

function inst(nome: string): string {
  return encodeURIComponent(nome);
}

interface EvoSendResponse {
  key?: { id?: string };
}

/** Texto livre. `to` = dígitos com DDI. */
export async function sendWaText(opts: {
  server: EvolutionServer;
  instance: string;
  to: string;
  body: string;
}): Promise<WaSendResult> {
  const r = await chamar<EvoSendResponse>(opts.server, `/message/sendText/${inst(opts.instance)}`, {
    method: "POST",
    body: { number: opts.to, text: opts.body, linkPreview: true },
  });
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, waMessageId: r.data.key?.id };
}

export type WaMediaType = "image" | "document" | "audio" | "video" | "sticker";

export function waMediaTypeFromMime(mime: string): WaMediaType {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
}

/**
 * Mídia por URL pública (a Evolution baixa o arquivo na hora do envio) —
 * reaproveita a URL do Blob onde o arquivo já está hospedado. Áudio vai pela
 * rota própria, que entrega como mensagem de voz.
 */
export async function sendWaMedia(opts: {
  server: EvolutionServer;
  instance: string;
  to: string;
  type: WaMediaType;
  link: string;
  mimeType?: string;
  caption?: string;
  filename?: string;
}): Promise<WaSendResult> {
  const r =
    opts.type === "audio"
      ? await chamar<EvoSendResponse>(
          opts.server,
          `/message/sendWhatsAppAudio/${inst(opts.instance)}`,
          { method: "POST", body: { number: opts.to, audio: opts.link }, timeoutMs: 60_000 },
        )
      : await chamar<EvoSendResponse>(opts.server, `/message/sendMedia/${inst(opts.instance)}`, {
          method: "POST",
          body: {
            number: opts.to,
            // Sticker não existe em sendMedia; vai como imagem.
            mediatype: opts.type === "sticker" ? "image" : opts.type,
            mimetype: opts.mimeType,
            media: opts.link,
            caption: opts.caption,
            fileName: opts.filename,
          },
          timeoutMs: 60_000,
        });
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, waMessageId: r.data.key?.id };
}

export type WaConnectionState = "open" | "connecting" | "close" | "unknown";

export interface WaInstanceStatus {
  state: WaConnectionState;
  /** Dígitos do número conectado, quando a Evolution informa. */
  phone: string | null;
  profileName: string | null;
}

function estado(v: unknown): WaConnectionState {
  return v === "open" || v === "connecting" || v === "close" ? v : "unknown";
}

/** Estado da conexão + número/nome do perfil conectado na instância. */
export async function checkWaInstance(opts: {
  server: EvolutionServer;
  instance: string;
}): Promise<({ ok: true } & WaInstanceStatus) | { ok: false; error: string; status: number }> {
  const r = await chamar<{ instance?: { state?: string } }>(
    opts.server,
    `/instance/connectionState/${inst(opts.instance)}`,
    { timeoutMs: 10_000 },
  );
  if (!r.ok) return r;
  const state = estado(r.data.instance?.state);

  // fetchInstances traz o número conectado; formato varia entre versões
  // (v2.1: [{instance:{owner,profileName}}], v2.2+: [{ownerJid,profileName}]).
  let phone: string | null = null;
  let profileName: string | null = null;
  const f = await chamar<unknown[]>(
    opts.server,
    `/instance/fetchInstances?instanceName=${inst(opts.instance)}`,
    { timeoutMs: 10_000 },
  );
  if (f.ok && Array.isArray(f.data) && f.data[0] && typeof f.data[0] === "object") {
    const raw = f.data[0] as Record<string, unknown>;
    const o = (raw.instance && typeof raw.instance === "object" ? raw.instance : raw) as Record<
      string,
      unknown
    >;
    const jid = (o.ownerJid ?? o.owner ?? o.number) as unknown;
    if (typeof jid === "string") phone = jid.split("@")[0].replace(/\D+/g, "") || null;
    if (typeof o.profileName === "string") profileName = o.profileName;
  }
  return { ok: true, state, phone, profileName };
}

/** QR code (data URL base64) e/ou código de pareamento para conectar o celular. */
export async function connectWaInstance(opts: {
  server: EvolutionServer;
  instance: string;
}): Promise<
  | { ok: true; qrBase64: string | null; pairingCode: string | null; state: WaConnectionState }
  | { ok: false; error: string; status: number }
> {
  const r = await chamar<{
    base64?: string;
    pairingCode?: string | null;
    instance?: { state?: string };
  }>(opts.server, `/instance/connect/${inst(opts.instance)}`, { timeoutMs: 20_000 });
  if (!r.ok) return r;
  return {
    ok: true,
    qrBase64: r.data.base64 ?? null,
    pairingCode: r.data.pairingCode ?? null,
    state: estado(r.data.instance?.state),
  };
}

export const EVENTOS_WEBHOOK = [
  "MESSAGES_UPSERT",
  "MESSAGES_UPDATE",
  "CONNECTION_UPDATE",
] as const;

function configWebhook(webhookUrl: string) {
  return {
    enabled: true,
    url: webhookUrl,
    byEvents: false,
    base64: true,
    events: [...EVENTOS_WEBHOOK],
  };
}

/** Cria a instância já apontando o webhook pra cá. */
export async function createWaInstance(opts: {
  server: EvolutionServer;
  instance: string;
  webhookUrl: string;
}): Promise<{ ok: true; instanceToken: string | null } | { ok: false; error: string; status: number }> {
  const r = await chamar<{ hash?: string | { apikey?: string } }>(opts.server, "/instance/create", {
    method: "POST",
    body: {
      instanceName: opts.instance,
      integration: "WHATSAPP-BAILEYS",
      qrcode: true,
      groupsIgnore: true,
      webhook: configWebhook(opts.webhookUrl),
    },
  });
  if (!r.ok) return r;
  const hash = r.data.hash;
  return {
    ok: true,
    instanceToken: typeof hash === "string" ? hash : (hash?.apikey ?? null),
  };
}

/** (Re)aponta o webhook de uma instância que já existe na Evolution. */
export async function setWaWebhook(opts: {
  server: EvolutionServer;
  instance: string;
  webhookUrl: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await chamar<unknown>(opts.server, `/webhook/set/${inst(opts.instance)}`, {
    method: "POST",
    body: { webhook: configWebhook(opts.webhookUrl) },
  });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Desconecta o celular da instância (a instância continua existindo). */
export async function logoutWaInstance(opts: {
  server: EvolutionServer;
  instance: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await chamar<unknown>(opts.server, `/instance/logout/${inst(opts.instance)}`, {
    method: "DELETE",
  });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/**
 * Baixa a mídia de uma mensagem recebida — usado quando o webhook chegou sem
 * o base64 embutido (instância configurada fora daqui com base64 desligado).
 */
export async function getWaMediaBase64(opts: {
  server: EvolutionServer;
  instance: string;
  messageId: string;
}): Promise<{ ok: true; base64: string; mimeType: string | null } | { ok: false; error: string }> {
  const r = await chamar<{ base64?: string; mimetype?: string }>(
    opts.server,
    `/chat/getBase64FromMediaMessage/${inst(opts.instance)}`,
    {
      method: "POST",
      body: { message: { key: { id: opts.messageId } }, convertToMp4: false },
      timeoutMs: 30_000,
    },
  );
  if (!r.ok) return { ok: false, error: r.error };
  if (!r.data.base64) return { ok: false, error: "Evolution não devolveu a mídia." };
  return { ok: true, base64: r.data.base64, mimeType: r.data.mimetype ?? null };
}

/** Confere URL + API key global sem mexer em nada: lista as instâncias. */
export async function checkEvolutionServer(
  server: EvolutionServer,
): Promise<{ ok: true; instances: number } | { ok: false; error: string }> {
  const r = await chamar<unknown[]>(server, "/instance/fetchInstances", { timeoutMs: 10_000 });
  if (!r.ok)
    return {
      ok: false,
      error: r.status === 401 || r.status === 403 ? "API key recusada pela Evolution." : r.error,
    };
  return { ok: true, instances: Array.isArray(r.data) ? r.data.length : 0 };
}
