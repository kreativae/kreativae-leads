/**
 * Interpreta o payload do webhook da Evolution API (v2) sem tocar no banco —
 * a rota /api/webhooks/whatsapp só decide o que gravar a partir daqui. Fica
 * separado pra dar pra testar os formatos (que variam entre versões da
 * Evolution) sem subir servidor.
 */

export type TipoMidia = "image" | "video" | "audio" | "sticker" | "document";

export interface EvoMidia {
  type: TipoMidia;
  /** Conteúdo já embutido no webhook (instância com base64 ligado). */
  base64: string | null;
  mimeType: string | null;
  fileName: string | null;
  caption: string;
}

export interface EvoMensagem {
  kind: "message";
  instance: string;
  id: string;
  /** true = enviada por nós (celular ou API), false = recebida do contato. */
  fromMe: boolean;
  /** Dígitos com DDI do CONTATO (nunca o nosso número). */
  phone: string;
  pushName: string | null;
  text: string;
  media: EvoMidia | null;
  timestamp: Date;
}

export type EvoStatusMsg = "sent" | "delivered" | "read" | "failed";

export interface EvoStatus {
  kind: "status";
  instance: string;
  id: string;
  status: EvoStatusMsg;
  timestamp: Date;
}

export interface EvoConexao {
  kind: "connection";
  instance: string;
  state: "open" | "connecting" | "close";
}

export interface EvoIgnorado {
  kind: "ignore";
  reason: string;
}

export type EvoEvento = EvoMensagem | EvoStatus | EvoConexao | EvoIgnorado;

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

/** "messages.upsert" e "MESSAGES_UPSERT" são o mesmo evento. */
export function normalizarEvento(ev: unknown): string {
  return typeof ev === "string" ? ev.toLowerCase().replace(/_/g, ".") : "";
}

/** messageTimestamp vem como número, string ou Long ({low, high}). */
function lerTimestamp(v: unknown): Date {
  let s: number = NaN;
  if (typeof v === "number") s = v;
  else if (typeof v === "string") s = Number(v);
  else if (obj(v) && typeof (v as Obj).low === "number") s = (v as Obj).low as number;
  if (Number.isFinite(s) && s > 0) return new Date(s < 1e12 ? s * 1000 : s);
  return new Date();
}

/**
 * JID → telefone do contato. Grupo, status e canal ficam de fora; JID "@lid"
 * (identificador anônimo do WhatsApp) só serve se a Evolution mandar o
 * número real ao lado (remoteJidAlt / senderPn).
 */
export function telefoneDoJid(key: Obj): string | null {
  const remote = str(key.remoteJid);
  if (!remote) return null;
  if (
    remote.endsWith("@g.us") ||
    remote.endsWith("@broadcast") ||
    remote.endsWith("@newsletter")
  )
    return null;
  let jid = remote;
  if (remote.endsWith("@lid")) {
    const alt = str(key.remoteJidAlt) ?? str(key.senderPn);
    if (!alt) return null;
    jid = alt;
  }
  const digitos = jid.split("@")[0].split(":")[0].replace(/\D+/g, "");
  return digitos.length >= 8 ? digitos : null;
}

/** Tira os invólucros (efêmera, visualização única, documento com legenda). */
function desembrulhar(message: Obj): Obj {
  let m = message;
  for (let i = 0; i < 4; i++) {
    const inner =
      obj(obj(m.ephemeralMessage)?.message) ??
      obj(obj(m.viewOnceMessage)?.message) ??
      obj(obj(m.viewOnceMessageV2)?.message) ??
      obj(obj(m.documentWithCaptionMessage)?.message);
    if (!inner) break;
    m = { ...inner, base64: m.base64 ?? inner.base64 };
  }
  return m;
}

const CHAVES_MIDIA: Record<string, TipoMidia> = {
  imageMessage: "image",
  videoMessage: "video",
  audioMessage: "audio",
  stickerMessage: "sticker",
  documentMessage: "document",
};

function extrairConteudo(
  messageRaw: Obj,
): { text: string; media: EvoMidia | null } | null {
  const m = desembrulhar(messageRaw);
  const texto = str(m.conversation) ?? str(obj(m.extendedTextMessage)?.text);
  if (texto) return { text: texto, media: null };

  for (const [chave, tipo] of Object.entries(CHAVES_MIDIA)) {
    const mid = obj(m[chave]);
    if (!mid) continue;
    return {
      text: str(mid.caption) ?? "",
      media: {
        type: tipo,
        base64: str(m.base64),
        mimeType: str(mid.mimetype),
        fileName: str(mid.fileName) ?? str(mid.title),
        caption: str(mid.caption) ?? "",
      },
    };
  }

  // Respostas de botão/lista: guarda o texto escolhido.
  const escolha =
    str(obj(m.buttonsResponseMessage)?.selectedDisplayText) ??
    str(obj(obj(m.listResponseMessage)?.singleSelectReply)?.selectedRowId) ??
    str(obj(m.templateButtonReplyMessage)?.selectedDisplayText);
  if (escolha) return { text: escolha, media: null };

  if (obj(m.locationMessage)) {
    const loc = obj(m.locationMessage)!;
    return {
      text: `[localização] https://maps.google.com/?q=${loc.degreesLatitude},${loc.degreesLongitude}`,
      media: null,
    };
  }
  if (obj(m.contactMessage))
    return { text: `[contato] ${str(obj(m.contactMessage)!.displayName) ?? ""}`.trim(), media: null };

  return null;
}

const STATUS_TEXTO: Record<string, EvoStatusMsg> = {
  ERROR: "failed",
  PENDING: "sent",
  SERVER_ACK: "sent",
  DELIVERY_ACK: "delivered",
  READ: "read",
  PLAYED: "read",
};
const STATUS_NUM: EvoStatusMsg[] = ["failed", "sent", "sent", "delivered", "read", "read"];

export function lerStatus(v: unknown): EvoStatusMsg | null {
  if (typeof v === "number") return STATUS_NUM[v] ?? null;
  if (typeof v === "string") return STATUS_TEXTO[v.toUpperCase()] ?? null;
  return null;
}

function parseUpsert(instance: string, data: Obj): EvoEvento {
  const key = obj(data.key);
  if (!key) return { kind: "ignore", reason: "sem key" };
  const id = str(key.id);
  if (!id) return { kind: "ignore", reason: "sem id" };
  const phone = telefoneDoJid(key);
  if (!phone) return { kind: "ignore", reason: `jid fora do escopo (${String(key.remoteJid)})` };
  const message = obj(data.message);
  if (!message) return { kind: "ignore", reason: "sem message" };
  if (obj(message.reactionMessage) || obj(message.protocolMessage))
    return { kind: "ignore", reason: "reação/protocolo" };
  const conteudo = extrairConteudo(message);
  const fromMe = key.fromMe === true;
  const tipo = str(data.messageType) ?? "mídia";
  return {
    kind: "message",
    instance,
    id,
    fromMe,
    phone,
    // pushName de mensagem nossa é o NOSSO nome — não serve pro contato.
    pushName: fromMe ? null : str(data.pushName),
    text: conteudo?.text ?? `[${tipo.replace(/Message$/, "")} ${fromMe ? "enviada" : "recebida"}]`,
    media: conteudo?.media ?? null,
    timestamp: lerTimestamp(data.messageTimestamp),
  };
}

function parseUpdate(instance: string, data: Obj): EvoEvento {
  const key = obj(data.key);
  const id = str(data.keyId) ?? str(key?.id) ?? str(data.messageId);
  const status = lerStatus(data.status ?? obj(data.update)?.status);
  if (!id || !status) return { kind: "ignore", reason: "update sem id/status" };
  return {
    kind: "status",
    instance,
    id,
    status,
    timestamp: lerTimestamp(data.dateTime ?? data.messageTimestamp),
  };
}

/**
 * Um POST pode trazer um evento só (o normal) ou uma lista em "data" (alguns
 * messages.update antigos). Devolve sempre uma lista.
 */
export function parseEvolutionWebhook(payload: unknown): EvoEvento[] {
  const p = obj(payload);
  if (!p) return [{ kind: "ignore", reason: "payload inválido" }];
  const evento = normalizarEvento(p.event);
  const instance = str(p.instance) ?? str(obj(p.data)?.instance);
  if (!instance) return [{ kind: "ignore", reason: "sem instance" }];

  const lista = Array.isArray(p.data) ? p.data : [p.data];
  const datas = lista.map(obj).filter((d): d is Obj => d !== null);
  if (datas.length === 0) return [{ kind: "ignore", reason: "sem data" }];

  if (evento === "messages.upsert") return datas.map((d) => parseUpsert(instance, d));
  if (evento === "messages.update") return datas.map((d) => parseUpdate(instance, d));
  if (evento === "connection.update") {
    const st = str(datas[0].state);
    if (st === "open" || st === "connecting" || st === "close")
      return [{ kind: "connection", instance, state: st }];
    return [{ kind: "ignore", reason: "connection sem state" }];
  }
  return [{ kind: "ignore", reason: `evento ${evento || "(vazio)"}` }];
}

/**
 * Celular BR tem um 9º dígito que nem sempre aparece nos dois lados: o
 * WhatsApp às vezes manda o JID sem ele (formato antigo) e o lead tem ele —
 * ou vice-versa. Devolve as duas grafias.
 */
export function variantesTelefoneBr(phone: string): string[] {
  if (!phone.startsWith("55")) return [phone];
  const ddd = phone.slice(0, 4);
  const resto = phone.slice(4);
  if (resto.length === 8) return [phone, ddd + "9" + resto];
  if (resto.length === 9 && resto[0] === "9") return [phone, ddd + resto.slice(1)];
  return [phone];
}
