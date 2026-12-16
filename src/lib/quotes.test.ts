import { describe, expect, it } from "vitest";
import {
  calcularTotais,
  formatarMoeda,
  lerOrcamento,
  lerValorEmCentavos,
  mensagemEnvio,
  numeroOrcamento,
  primeiroNome,
  vencido,
} from "./quotes";

const CLIENTE = "0bba003f-da55-403d-a507-cbd52095d80b";

describe("calcularTotais", () => {
  const itens = [
    { quantity: 1, unitPriceCents: 450_000, billing: "one_time" as const },
    { quantity: 2, unitPriceCents: 25_050, billing: "one_time" as const },
    { quantity: 1, unitPriceCents: 9_900, billing: "monthly" as const },
    { quantity: 1, unitPriceCents: 6_000, billing: "yearly" as const },
  ];
  it("separa único, mensal e anual", () => {
    expect(calcularTotais(itens, { type: "none", value: 0 })).toEqual({
      subtotalOneTimeCents: 500_100,
      discountCents: 0,
      totalOneTimeCents: 500_100,
      totalMonthlyCents: 9_900,
      totalYearlyCents: 6_000,
      vatRate: 0,
      vatOneTimeCents: 0,
      vatMonthlyCents: 0,
      vatYearlyCents: 0,
    });
  });
  // Kreativ.ae - Digital Agency — IVA 23% (Portugal) e itens inclusos.
  it("IVA 23% depois do desconto, também nas recorrências", () => {
    const t = calcularTotais(itens, { type: "percent", value: 1000 }, 2300);
    expect(t.vatOneTimeCents).toBe(Math.round(450_090 * 0.23));
    expect(t.totalOneTimeCents).toBe(450_090 + Math.round(450_090 * 0.23));
    expect(t.totalMonthlyCents).toBe(9_900 + Math.round(9_900 * 0.23));
  });
  it("item incluso não soma no total", () => {
    const t = calcularTotais(
      [
        { quantity: 1, unitPriceCents: 830_000, billing: "one_time" },
        { quantity: 1, unitPriceCents: 50_000, billing: "one_time", included: true },
      ],
      { type: "none", value: 0 },
    );
    expect(t.totalOneTimeCents).toBe(830_000);
  });
  it("desconto percentual só no valor único", () => {
    const t = calcularTotais(itens, { type: "percent", value: 1000 }); // 10%
    expect(t.discountCents).toBe(50_010);
    expect(t.totalOneTimeCents).toBe(450_090);
    expect(t.totalMonthlyCents).toBe(9_900);
  });
  it("desconto em valor nunca passa do subtotal", () => {
    expect(calcularTotais(itens, { type: "amount", value: 9_999_999 }).totalOneTimeCents).toBe(0);
  });
  it("quantidade fracionada arredonda o centavo", () => {
    expect(
      calcularTotais([{ quantity: 1.5, unitPriceCents: 333, billing: "one_time" }], { type: "none", value: 0 })
        .totalOneTimeCents,
    ).toBe(500);
  });
});

describe("moeda e números", () => {
  it("formata BRL e EUR", () => {
    expect(formatarMoeda(123456, "BRL").replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(formatarMoeda(123456, "EUR").replace(/\s/g, " ")).toMatch(/1\s?234,56 €/);
  });
  it("lê valores digitados", () => {
    expect(lerValorEmCentavos("1.234,56")).toBe(123456);
    expect(lerValorEmCentavos("R$ 4.500")).toBe(450000);
    expect(lerValorEmCentavos("99,9")).toBe(9990);
    expect(lerValorEmCentavos("1234.5")).toBe(123450);
    expect(lerValorEmCentavos("1,234.50")).toBe(123450);
    expect(lerValorEmCentavos("abc")).toBeNull();
  });
  it("numeroOrcamento", () => {
    expect(numeroOrcamento(7)).toBe("ORC-0007");
    expect(numeroOrcamento(12345)).toBe("ORC-12345");
  });
  it("vencido compara só a data", () => {
    const hoje = new Date(2026, 11, 10, 23, 0);
    expect(vencido("2026-12-10", hoje)).toBe(false);
    expect(vencido("2026-12-09", hoje)).toBe(true);
    expect(vencido(null, hoje)).toBe(false);
  });
});

describe("lerOrcamento", () => {
  const base = {
    clientId: CLIENTE,
    title: "Site institucional",
    items: [
      { description: "Site 5 páginas", quantity: 1, unitPriceCents: 450000, billing: "one_time" },
      { description: "", quantity: 1, unitPriceCents: 0 },
    ],
  };
  it("aceita e ignora linha em branco", () => {
    const r = lerOrcamento(base);
    expect(r.ok && r.itens.length).toBe(1);
    expect(r.ok && r.campos.currency).toBe("BRL");
  });
  it("exige cliente, título e item", () => {
    expect(lerOrcamento({ ...base, clientId: "x" })).toMatchObject({ ok: false, error: "Escolha o cliente." });
    expect(lerOrcamento({ ...base, title: " " })).toMatchObject({ ok: false });
    expect(lerOrcamento({ ...base, items: [] })).toMatchObject({ ok: false, error: "Adicione pelo menos um item." });
  });
  it("recusa valores inválidos", () => {
    expect(
      lerOrcamento({ ...base, items: [{ description: "x", quantity: 0, unitPriceCents: 1 }] }),
    ).toMatchObject({ ok: false, error: "Item 1: quantidade inválida." });
    expect(lerOrcamento({ ...base, discountType: "percent", discountValue: 20000 })).toMatchObject({
      ok: false,
      error: "Desconto acima de 100%.",
    });
    expect(lerOrcamento({ ...base, validUntil: "31/12/2026" })).toMatchObject({ ok: false, error: "Validade inválida." });
  });
});

it("mensagemEnvio", () => {
  const m = mensagemEnvio({
    nomeContato: "Ana Lima",
    titulo: "Site",
    numero: 3,
    link: "https://x.test/p/abc",
    country: "BR",
  });
  expect(m).toContain("Olá, Ana!");
  expect(m).toContain("ORC-0003");
  expect(m).toContain("https://x.test/p/abc");
});

it("primeiroNome pula títulos", () => {
  expect(primeiroNome("Dra. Ana Lima")).toBe("Ana");
  expect(primeiroNome("Sr João")).toBe("João");
  expect(primeiroNome("Carlos")).toBe("Carlos");
  expect(primeiroNome(null)).toBeNull();
});

// Kreativ.ae - Digital Agency — número aleatório / personalizado
import { codigoAleatorio } from "@/lib/quotes";
describe("número do orçamento", () => {
  it("mostra o código quando existe", () => {
    expect(numeroOrcamento(7, "0472")).toBe("#0472");
    expect(numeroOrcamento(7, null)).toBe("ORC-0007");
  });
  it("sorteia 0XXX sem repetir os usados", () => {
    const usados = new Set(Array.from({ length: 998 }, (_, i) => `0${String(i + 1).padStart(3, "0")}`));
    expect(codigoAleatorio(usados)).toBe("0999");
    expect(codigoAleatorio(new Set([...usados, "0999"]))).toBeNull();
    expect(codigoAleatorio(new Set(), () => 0)).toBe("0001");
  });
});
