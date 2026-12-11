import { describe, expect, it } from "vitest";
import { erroEvolution, normalizarBaseUrl } from "./whatsapp";

describe("erroEvolution", () => {
  it("número sem WhatsApp", () => {
    expect(
      erroEvolution(
        { status: 400, error: "Bad Request", response: { message: [{ exists: false, jid: "x", number: "5511900000000" }] } },
        400,
      ),
    ).toBe("O número 5511900000000 não tem WhatsApp.");
  });
  it("mensagem em lista de strings", () => {
    expect(erroEvolution({ response: { message: ["Instance not found"] } }, 404)).toBe("Instance not found");
  });
  it("sem corpo", () => {
    expect(erroEvolution(undefined, 500)).toBe("Evolution respondeu HTTP 500.");
  });
});

it("normalizarBaseUrl tira barras finais", () => {
  expect(normalizarBaseUrl(" https://evo.exemplo.com// ")).toBe("https://evo.exemplo.com");
});
