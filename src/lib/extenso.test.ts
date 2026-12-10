import { describe, expect, it } from "vitest";
import { numeroPorExtenso, valorPorExtenso } from "./extenso";

describe("numeroPorExtenso", () => {
  it.each([
    [0, "zero"], [1, "um"], [15, "quinze"], [21, "vinte e um"], [40, "quarenta"], [90, "noventa"],
    [100, "cem"], [101, "cento e um"], [110, "cento e dez"], [999, "novecentos e noventa e nove"],
    [1000, "mil"], [1001, "mil e um"], [1050, "mil e cinquenta"], [1200, "mil e duzentos"],
    [1230, "mil duzentos e trinta"], [5200, "cinco mil e duzentos"], [21000, "vinte e um mil"],
    [100000, "cem mil"], [1000000, "um milhão"], [2500000, "dois milhões e quinhentos mil"],
    [1000001, "um milhão e um"],
  ])("%i → %s", (n, s) => expect(numeroPorExtenso(n)).toBe(s));

  it("feminino", () => {
    expect(numeroPorExtenso(2, true)).toBe("duas");
    expect(numeroPorExtenso(1, true)).toBe("uma");
    expect(numeroPorExtenso(21, true)).toBe("vinte e uma");
    expect(numeroPorExtenso(200, true)).toBe("duzentas");
  });
});

describe("valorPorExtenso", () => {
  it.each([
    [520000, "BRL", "cinco mil e duzentos reais"],
    [100, "BRL", "um real"],
    [156000, "BRL", "mil quinhentos e sessenta reais"],
    [5050, "BRL", "cinquenta reais e cinquenta centavos"],
    [1, "BRL", "um centavo"],
    [0, "BRL", "zero reais"],
    [100000000, "BRL", "um milhão de reais"],
    [120000000, "BRL", "um milhão e duzentos mil reais"],
    [250050, "EUR", "dois mil e quinhentos euros e cinquenta cêntimos"],
  ])("%i %s → %s", (c, m, s) => expect(valorPorExtenso(c, m)).toBe(s));
});
