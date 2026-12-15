import { describe, expect, it } from "vitest";
import {
  adivinharDocType,
  clienteDoLead,
  cnpjValido,
  cpfValido,
  formatarDocumento,
  lerCamposCliente,
  lerCamposContato,
  nifValido,
} from "./clients";

describe("documentos", () => {
  it("CPF", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });
  it("CNPJ", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
    expect(cnpjValido("00000000000000")).toBe(false);
  });
  it("NIF", () => {
    expect(nifValido("123456789")).toBe(true);
    expect(nifValido("123456780")).toBe(false);
    expect(nifValido("412345678")).toBe(false); // não começa com 4
  });
  it("adivinha e formata", () => {
    expect(adivinharDocType("11.222.333/0001-81", "BR")).toBe("cnpj");
    expect(adivinharDocType("52998224725", "BR")).toBe("cpf");
    expect(adivinharDocType("123456789", "PT")).toBe("nif");
    expect(formatarDocumento("11222333000181", "cnpj")).toBe("11.222.333/0001-81");
    expect(formatarDocumento("52998224725", "cpf")).toBe("529.982.247-25");
    expect(formatarDocumento("123456789", "nif")).toBe("123 456 789");
  });
});

describe("lerCamposCliente", () => {
  it("exige nome na criação", () => {
    expect(lerCamposCliente({}, { parcial: false })).toEqual({ ok: false, error: "Informe o nome do cliente." });
  });

  it("normaliza documento, whatsapp, site, e-mail e instagram", () => {
    const r = lerCamposCliente(
      {
        name: "  Clínica Sorriso ",
        document: "11.222.333/0001-81",
        whatsapp: "(11) 98765-4321",
        website: "clinicasorriso.com.br",
        email: "Contato@Sorriso.com.br",
        instagram: "https://instagram.com/clinicasorriso/",
      },
      { parcial: false },
    );
    expect(r).toEqual({
      ok: true,
      campos: {
        name: "Clínica Sorriso",
        country: "BR",
        docType: "cnpj",
        document: "11222333000181",
        whatsapp: "5511987654321",
        website: "https://clinicasorriso.com.br/",
        email: "contato@sorriso.com.br",
        instagram: "clinicasorriso",
      },
    });
  });

  it("recusa CNPJ inválido e e-mail inválido", () => {
    expect(lerCamposCliente({ name: "X", document: "11.222.333/0001-80" }, { parcial: false })).toMatchObject({
      ok: false,
      error: "CNPJ inválido.",
    });
    expect(lerCamposCliente({ name: "X", billingEmail: "nada" }, { parcial: false })).toMatchObject({
      ok: false,
      error: "E-mail de cobrança inválido.",
    });
  });

  it("PATCH parcial só devolve o que veio; null limpa", () => {
    expect(lerCamposCliente({ city: "Lisboa", document: null }, { parcial: true, countryAtual: "PT" })).toEqual({
      ok: true,
      campos: { city: "Lisboa", document: null, docType: null },
    });
  });

  it("WhatsApp de Portugal usa o país atual", () => {
    expect(lerCamposCliente({ whatsapp: "912 345 678" }, { parcial: true, countryAtual: "PT" })).toEqual({
      ok: true,
      campos: { whatsapp: "351912345678" },
    });
  });
});

describe("contatos e conversão de lead", () => {
  it("lerCamposContato", () => {
    expect(lerCamposContato({ name: "Ana", role: "Financeiro", isPrimary: true }, { parcial: false, country: "BR" })).toEqual({
      ok: true,
      campos: { name: "Ana", role: "Financeiro", isPrimary: 1 },
    });
    expect(lerCamposContato({ role: "x" }, { parcial: false, country: "BR" })).toMatchObject({ ok: false });
  });

  it("clienteDoLead copia os dados de contato e endereço", () => {
    const c = clienteDoLead({
      companyName: "Padaria Pão Bom",
      segment: "Padarias",
      email: "oi@paobom.pt",
      phone: "+351 213 000 000",
      whatsapp: "351912345678",
      website: "https://paobom.pt/",
      instagram: "https://instagram.com/paobom",
      igUsername: null,
      address: "Rua A, 1",
      neighborhood: null,
      city: "Lisboa",
      state: null,
      postcode: "1000-001",
      country: "PT",
      notes: "fechou o site",
    });
    expect(c).toMatchObject({ name: "Padaria Pão Bom", instagram: "paobom", country: "PT", status: "active" });
  });
});

// Kreativ.ae - Digital Agency — VAT europeu
import { normalizarVat } from "@/lib/clients";
describe("normalizarVat", () => {
  it("aceita com prefixo, tira espaços e pontos", () => {
    expect(normalizarVat("pt 516.977.458", "BR")).toBe("PT516977458");
  });
  it("sem prefixo usa o país do cliente", () => {
    expect(normalizarVat("516977458", "PT")).toBe("PT516977458");
  });
  it("recusa o que não tem formato de VAT", () => {
    expect(normalizarVat("1", "PT")).toBeNull();
    expect(normalizarVat("abc", "PT")).toBeNull();
  });
  it("adivinha VAT quando começa com o código do país", () => {
    expect(adivinharDocType("PT516977458", "BR")).toBe("vat");
  });
});
