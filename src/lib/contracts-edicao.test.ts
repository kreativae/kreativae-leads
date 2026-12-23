import { describe, expect, it } from "vitest";
import { MODELO_SITE } from "./contract-template";
import { blocos, juntarBlocos, PADROES, preencher, problemas, reaplicarCampos, separarBlocos, textoDoBloco, textoPuro, trilha, variaveisDoCliente } from "./contracts";

const vars = { ...PADROES, contratante_nome: "LOJA TESTE", dominio: "loja.test", valor_total: "150000", data_assinatura: "2026-12-23" };
const editar = (bruto: string, f: (t: string) => string) => reaplicarCampos(bruto, vars, "EUR", f(textoDoBloco(bruto, vars, "EUR")));

describe("edição do contrato montado", () => {
  it("separar e juntar não muda o contrato", () => {
    expect(preencher(juntarBlocos(separarBlocos(MODELO_SITE)), vars, "EUR").trim()).toBe(preencher(MODELO_SITE, vars, "EUR").trim());
  });
  it("sem mexer, todos os blocos voltam iguais", () => {
    for (const b of separarBlocos(MODELO_SITE)) expect(editar(b, (t) => t)).toBe(b);
  });
  it("o que se lê depois de editar é exatamente o que foi digitado", () => {
    for (const b of separarBlocos(MODELO_SITE).filter((x) => !x.startsWith("[["))) {
      for (const f of [(t: string) => t.replace("a", "XX"), (t: string) => `Novo ${t} fim`, (t: string) => t.replace(/\d/g, "7"), (t: string) => t.slice(3, -4)]) {
        const alvo = f(textoDoBloco(b, vars, "EUR")).trim();
        expect(textoDoBloco(reaplicarCampos(b, vars, "EUR", alvo), vars, "EUR")).toBe(alvo);
      }
    }
  });
  it("mantém o campo ligado quando só o texto em volta muda", () => {
    expect(editar("prazo de {{prazo_layout|n}} dias corridos.", (t) => t.replace("corridos", "úteis"))).toBe("prazo de {{prazo_layout|n}} dias úteis.");
    expect(editar("site {{dominio}} em {{plataforma}} já", (t) => t.replace("site", "loja").replace("já", "agora"))).toBe("loja {{dominio}} em {{plataforma}} agora");
  });
  it("valor alterado vira texto fixo", () => {
    expect(editar("até {{garantia}} dias", (t) => t.replace("90", "900"))).toBe("até 900 dias");
    expect(editar("até {{garantia}} dias", (t) => t.replace("90", "190"))).toBe("até 190 dias");
  });
  it("título e alinhamento continuam", () => {
    expect(editar("## DO OBJETO", () => "DO ESCOPO")).toBe("## DO ESCOPO");
    expect(editar("> **{{local_assinatura}}, {{data_assinatura}}.**", (t) => t.replace("Londrina, PR", "Lisboa"))).toBe("> **Lisboa, {{data_assinatura}}.**");
  });
  it("marca de campo solta impede o envio", () => {
    const b = reaplicarCampos("site {{dominio}}", { ...vars, dominio: "" }, "BRL", "site ⟦Dom");
    expect(problemas(vars, b).join()).toContain("Dom");
  });
});

describe("assinaturas", () => {
  it("contrato novo assina só a empresa e não exige a pessoa", () => {
    const texto = preencher("[[assinaturas]]", vars);
    expect(blocos(texto)).toEqual([{ tipo: "assinaturas", comPessoa: false }]);
    expect(textoPuro(texto, vars)).toBe("LOJA TESTE\nKREATIV.AE – CREATIVE DIGITAL AGENCY LTDA");
    expect(problemas({ ...vars, contratada_representante: "" }, "[[assinaturas]]")).toEqual([]);
  });
  it("texto aceito antes continua com a pessoa", () => {
    expect(blocos("[[assinaturas]]")).toEqual([{ tipo: "assinaturas", comPessoa: true }]);
  });
});

describe("importar cliente", () => {
  const c = { name: "Loja", legalName: "Loja Teste Lda", docType: "nif", document: "000000000", address: "Rua 1", neighborhood: null, city: "Lisboa", state: null, postcode: null, country: "PT", website: null };
  it("traz nome e qualificação; sem site, não apaga o domínio", () => {
    const v = variaveisDoCliente(c, null);
    expect(v.contratante_nome).toBe("LOJA TESTE LDA");
    expect(v.contratante_qualificacao).toContain("Lisboa");
    expect("dominio" in v).toBe(false);
  });
});

describe("trilha", () => {
  it("só traz o que aconteceu", () => {
    const base = { status: "sent", createdAt: "2026-12-01T10:00:00Z", sentAt: "2026-12-02T10:00:00Z", viewedAt: null, acceptedAt: null, acceptedName: null, acceptedDocument: null, acceptedIp: null, signedAt: null, signedNote: null };
    expect(trilha(base).map((e) => e.titulo)).toEqual(["Contrato criado", "Enviado para aceite"]);
    const a = trilha({ ...base, acceptedAt: "2026-12-03T10:00:00Z", acceptedName: "Pessoa Teste", acceptedDocument: "00000000000", acceptedIp: "127.0.0.1" });
    expect(a[2].detalhes).toEqual(["Nome: Pessoa Teste", "CPF: 000.000.000-00", "IP: 127.0.0.1"]);
  });
});
