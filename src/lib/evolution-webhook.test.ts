import { describe, expect, it } from "vitest";
import {
  lerStatus,
  parseEvolutionWebhook,
  telefoneDoJid,
  variantesTelefoneBr,
} from "./evolution-webhook";

function upsert(data: Record<string, unknown>, event = "messages.upsert") {
  return { event, instance: "kreativ-brasil", data, apikey: "x" };
}

describe("parseEvolutionWebhook — messages.upsert", () => {
  it("texto simples recebido", () => {
    const [ev] = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "5511987654321@s.whatsapp.net", fromMe: false, id: "ABC" },
        pushName: "Maria",
        message: { conversation: "Oi, tudo bem?" },
        messageType: "conversation",
        messageTimestamp: 1765000000,
      }),
    );
    expect(ev).toMatchObject({
      kind: "message",
      instance: "kreativ-brasil",
      id: "ABC",
      fromMe: false,
      phone: "5511987654321",
      pushName: "Maria",
      text: "Oi, tudo bem?",
      media: null,
    });
    expect(ev.kind === "message" && ev.timestamp.getTime()).toBe(1765000000 * 1000);
  });

  it("aceita o nome do evento em maiúsculas (MESSAGES_UPSERT)", () => {
    const [ev] = parseEvolutionWebhook(
      upsert(
        {
          key: { remoteJid: "351912345678@s.whatsapp.net", fromMe: false, id: "1" },
          message: { extendedTextMessage: { text: "Olá" } },
        },
        "MESSAGES_UPSERT",
      ),
    );
    expect(ev).toMatchObject({ kind: "message", text: "Olá", phone: "351912345678" });
  });

  it("mensagem enviada pelo celular vem fromMe e sem pushName do contato", () => {
    const [ev] = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "5511987654321@s.whatsapp.net", fromMe: true, id: "ECHO" },
        pushName: "Kreativ",
        message: { conversation: "Já te mando a proposta" },
      }),
    );
    expect(ev).toMatchObject({ kind: "message", fromMe: true, pushName: null });
  });

  it("imagem com base64 e legenda", () => {
    const [ev] = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "5511987654321@s.whatsapp.net", fromMe: false, id: "IMG" },
        message: {
          imageMessage: { caption: "fachada", mimetype: "image/jpeg" },
          base64: "AAAA",
        },
        messageType: "imageMessage",
      }),
    );
    expect(ev).toMatchObject({
      kind: "message",
      text: "fachada",
      media: { type: "image", base64: "AAAA", mimeType: "image/jpeg", caption: "fachada" },
    });
  });

  it("documento dentro de documentWithCaptionMessage", () => {
    const [ev] = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "5511987654321@s.whatsapp.net", fromMe: false, id: "DOC" },
        message: {
          documentWithCaptionMessage: {
            message: {
              documentMessage: { fileName: "briefing.pdf", mimetype: "application/pdf", caption: "segue" },
            },
          },
          base64: "BBBB",
        },
      }),
    );
    expect(ev).toMatchObject({
      kind: "message",
      media: { type: "document", fileName: "briefing.pdf", base64: "BBBB", caption: "segue" },
    });
  });

  it("mensagem efêmera é desembrulhada", () => {
    const [ev] = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "5511987654321@s.whatsapp.net", fromMe: false, id: "EPH" },
        message: { ephemeralMessage: { message: { extendedTextMessage: { text: "some" } } } },
      }),
    );
    expect(ev).toMatchObject({ kind: "message", text: "some" });
  });

  it("ignora grupo, status e reação", () => {
    const grupo = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "120363@g.us", fromMe: false, id: "G" },
        message: { conversation: "oi grupo" },
      }),
    );
    const status = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "status@broadcast", fromMe: false, id: "S" },
        message: { conversation: "story" },
      }),
    );
    const reacao = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "5511987654321@s.whatsapp.net", fromMe: false, id: "R" },
        message: { reactionMessage: { text: "👍" } },
      }),
    );
    expect([grupo[0].kind, status[0].kind, reacao[0].kind]).toEqual(["ignore", "ignore", "ignore"]);
  });

  it("tipo desconhecido vira placeholder em vez de sumir", () => {
    const [ev] = parseEvolutionWebhook(
      upsert({
        key: { remoteJid: "5511987654321@s.whatsapp.net", fromMe: false, id: "P" },
        message: { pollCreationMessage: { name: "?" } },
        messageType: "pollCreationMessage",
      }),
    );
    expect(ev).toMatchObject({ kind: "message", text: "[pollCreation recebida]" });
  });
});

describe("parseEvolutionWebhook — messages.update e connection.update", () => {
  it("status textual da v2 usa keyId", () => {
    const [ev] = parseEvolutionWebhook({
      event: "messages.update",
      instance: "kreativ-brasil",
      data: { keyId: "ABC", messageId: "cuid123", status: "READ", remoteJid: "x" },
    });
    expect(ev).toMatchObject({ kind: "status", id: "ABC", status: "read" });
  });

  it("formato antigo: lista com update.status numérico", () => {
    const evs = parseEvolutionWebhook({
      event: "messages.update",
      instance: "kreativ-brasil",
      data: [
        { key: { id: "A" }, update: { status: 3 } },
        { key: { id: "B" }, update: { status: 0 } },
      ],
    });
    expect(evs).toMatchObject([
      { kind: "status", id: "A", status: "delivered" },
      { kind: "status", id: "B", status: "failed" },
    ]);
  });

  it("connection.update", () => {
    const [ev] = parseEvolutionWebhook({
      event: "connection.update",
      instance: "kreativ-brasil",
      data: { instance: "kreativ-brasil", state: "close", statusReason: 401 },
    });
    expect(ev).toEqual({ kind: "connection", instance: "kreativ-brasil", state: "close" });
  });

  it("payload sem instance é ignorado", () => {
    expect(parseEvolutionWebhook({ event: "messages.upsert", data: {} })[0].kind).toBe("ignore");
    expect(parseEvolutionWebhook("lixo")[0].kind).toBe("ignore");
  });
});

describe("helpers", () => {
  it("telefoneDoJid usa o número real quando o JID é @lid", () => {
    expect(telefoneDoJid({ remoteJid: "123456@lid", remoteJidAlt: "5511987654321@s.whatsapp.net" })).toBe(
      "5511987654321",
    );
    expect(telefoneDoJid({ remoteJid: "123456@lid" })).toBeNull();
    expect(telefoneDoJid({ remoteJid: "5511987654321:12@s.whatsapp.net" })).toBe("5511987654321");
  });

  it("lerStatus", () => {
    expect(lerStatus("DELIVERY_ACK")).toBe("delivered");
    expect(lerStatus("PLAYED")).toBe("read");
    expect(lerStatus(2)).toBe("sent");
    expect(lerStatus("???")).toBeNull();
  });

  it("variantesTelefoneBr gera com e sem o 9º dígito", () => {
    expect(variantesTelefoneBr("5543991301402")).toEqual(["5543991301402", "554391301402"]);
    expect(variantesTelefoneBr("554391301402")).toEqual(["554391301402", "5543991301402"]);
    expect(variantesTelefoneBr("351912345678")).toEqual(["351912345678"]);
  });
});
