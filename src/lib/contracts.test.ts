import { describe, expect, it } from "vitest";
import { MODELO_SITE } from "./contract-template";
import {
  blocos,
  dominioDe,
  parcelas,
  preencher,
  problemas,
  qualificacao,
  textoPuro,
  variaveisIniciais,
  type ClienteParaContrato,
} from "./contracts";

const forWheels: ClienteParaContrato = {
  name: "Vzan",
  legalName: "For Wheels Industria e Comercio Ltda",
  docType: "cnpj",
  document: "04200406000179",
  address: "Rua Ronald Tkotz, 9991",
  neighborhood: null,
  city: "Cambé",
  state: "pr",
  postcode: "86192171",
  country: "BR",
  website: "https://www.vzan.com.br/",
};

function contrato() {
  const vars = variaveisIniciais({
    cliente: forWheels,
    representante: "Sheila Aparecida Vieira",
    valorCentavos: 520000,
    hoje: "2026-05-20",
  });
  return { vars, texto: preencher(MODELO_SITE, vars).replace(/\u00a0/g, " ") };
}

describe("contrato de site preenchido (caso For Wheels)", () => {
  it("reproduz os trechos do contrato original", () => {
    const { texto, vars } = contrato();
    expect(texto).toContain(
      "**CONTRATANTE: FOR WHEELS INDUSTRIA E COMERCIO LTDA**, pessoa jurídica de direito privado, com sede na Rua Ronald Tkotz, 9991, na cidade de Cambé (PR), CEP 86.192-171, inscrita no CNPJ/MF sob nº 04.200.406/0001-79.",
    );
    expect(texto).toContain("domínio **www.vzan.com.br**");
    expect(texto).toContain("prazo de até 15 (quinze) dias corridos");
    expect(texto).toContain("limitada a até 2 (duas) reformulações completas");
    expect(texto).toContain("até 10 (dez) dias úteis");
    expect(texto).toContain("garantia de 90 (noventa) dias corridos");
    expect(texto).toContain("é de R$ 5.200,00 (cinco mil e duzentos reais), a ser pago via cartão de crédito");
    expect(texto).toContain("(I) 30% (trinta por cento) do valor total, correspondente a R$ 1.560,00,");
    expect(texto).toContain("(II) 40% (quarenta por cento) do valor total, correspondente a R$ 2.080,00,");
    expect(texto).toContain("(III) 30% (trinta por cento) do valor total, correspondente a R$ 1.560,00,");
    expect(texto).toContain("multa moratória de 2% (dois por cento)");
    expect(texto).toContain("**Londrina, PR, 20 de maio de 2026.**");
    expect(texto).not.toMatch(/⟦|\{\{/);
    expect(problemas(vars, MODELO_SITE)).toEqual([]);
  });

  it("monta os blocos e o texto puro", () => {
    const { texto, vars } = contrato();
    const b = blocos(texto);
    expect(b[0]).toMatchObject({ tipo: "titulo" });
    expect(b.filter((x) => x.tipo === "secao")).toHaveLength(6);
    expect(b.at(-1)).toEqual({ tipo: "assinaturas", comPessoa: false });
    const puro = textoPuro(texto, vars);
    expect(puro).not.toContain("**");
    expect(puro.startsWith("CONTRATO DE PRESTAÇÃO DE SERVIÇOS")).toBe(true);
    expect(puro).not.toContain("SHEILA APARECIDA VIEIRA");
  });
});

describe("campos faltando", () => {
  it("marca o que falta no cadastro e bloqueia o envio", () => {
    const q = qualificacao({ ...forWheels, document: null, postcode: null });
    expect(q).toContain("CEP ⟦CEP⟧");
    expect(q).toContain("⟦CNPJ⟧");
    const vars = variaveisIniciais({ cliente: { ...forWheels, document: null }, representante: null, valorCentavos: null, hoje: "2026-05-20" });
    const p = problemas(vars, MODELO_SITE);
    expect(p).toContain("Preencha “Valor total”.");
    // Assina só a empresa: o nome da pessoa não é exigido.
    expect(p.some((x) => x.includes("Quem assina"))).toBe(false);
    expect(p.some((x) => x.includes("CNPJ faltando"))).toBe(true);
  });

  it("etapas precisam somar 100% e campo desconhecido é apontado", () => {
    const { vars } = contrato();
    expect(problemas({ ...vars, pct_layout: "50" }, MODELO_SITE)).toContain(
      "As etapas de pagamento somam 110% — precisam somar 100%.",
    );
    expect(problemas(vars, "{{inventado}}")).toEqual(["O texto usa {{inventado}}, que não existe."]);
  });

  it("cliente de Portugal sem documento pede NIF", () => {
    expect(qualificacao({ ...forWheels, docType: null, document: null, country: "PT" })).toContain("com NIF nº ⟦NIF⟧");
  });

  it("pessoa física", () => {
    const q = qualificacao({ ...forWheels, docType: "cpf", document: "12345678909", legalName: null });
    expect(q).toMatch(/^pessoa física, residente e domiciliada na Rua Ronald Tkotz/);
    expect(q).toContain("inscrita no CPF/MF sob nº 123.456.789-09");
  });
});

describe("auxiliares", () => {
  it("parcelas fecham no total", () => {
    expect(parcelas(100001, [30, 40, 30])).toEqual([30000, 40000, 30001]);
    expect(parcelas(520000, [30, 40, 30]).reduce((a, b) => a + b)).toBe(520000);
  });
  it("domínio sem protocolo", () => {
    expect(dominioDe("https://www.vzan.com.br/contato")).toBe("www.vzan.com.br");
    expect(dominioDe(null)).toBe("");
  });
});
