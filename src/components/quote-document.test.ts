// Kreativ.ae - Digital Agency — Condições: rótulo antes do ":" em negrito.
import { describe, expect, it } from "vitest";
import { separarRotulo } from "./quote-document";

describe("separarRotulo", () => {
  it("separa o rótulo", () => {
    expect(separarRotulo("Prazo de produção: em até 60 dias")).toEqual({
      rotulo: "Prazo de produção:",
      texto: "em até 60 dias",
    });
  });
  it("linha sem dois-pontos fica normal", () => {
    expect(separarRotulo("50% na aprovação")).toEqual({ rotulo: null, texto: "50% na aprovação" });
  });
  it("link não vira rótulo", () => {
    expect(separarRotulo("https://kreativ.ae").rotulo).toBeNull();
  });
});
