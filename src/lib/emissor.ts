/* Kreativ.ae - Digital Agency — Dados de quem emite orçamentos e contratos
   (você), guardados em Ajustes como um JSON só (chave "issuer_profile"). */

export interface Emissor {
  /** Nome completo ou razão social. */
  nome: string;
  /** Morada antiga, uma linha por linha do documento (usada só se os campos abaixo estiverem vazios). */
  morada: string;
  /** Kreativ.ae - Digital Agency — Endereço desmembrado, como o do cliente. */
  endereco: string;
  codigoPostal: string;
  cidade: string;
  estado: string;
  /** "BR", "PT" ou outro código de país. */
  pais: string;
  email: string;
  /** Kreativ.ae - Digital Agency — Rodapé do orçamento: quem responde por ele e telefone. */
  responsavel: string;
  telefone: string;
  /** CPF/CNPJ/NIF de quem emite (opcional). */
  documento: string;
  /** Dados bancários em euro: aparecem nos orçamentos em EUR. */
  iban: string;
  bic: string;
  /** Chave Pix: aparece nos orçamentos em BRL. */
  pix: string;
  /** Texto abaixo do logo nos documentos (vazio = padrão). */
  assinatura: string;
  /** Prefixo do número das faturas (ex.: "KR" → KR90). */
  prefixoFatura: string;
  /** Número a partir do qual as faturas continuam (vazio = segue a sequência). */
  proximaFatura: string;
  /** Novos orçamentos: "aleatoria" (0XXX, padrão) ou "sequencial" (ORC-0001). */
  numeracaoOrcamento: "aleatoria" | "sequencial";
}

export const ASSINATURA_PADRAO = "kreativ.ae · sites, marcas e presença digital";

export const EMISSOR_VAZIO: Emissor = {
  nome: "",
  morada: "",
  endereco: "",
  codigoPostal: "",
  cidade: "",
  estado: "",
  pais: "",
  email: "",
  responsavel: "",
  telefone: "",
  documento: "",
  iban: "",
  bic: "",
  pix: "",
  assinatura: "",
  prefixoFatura: "",
  proximaFatura: "",
  numeracaoOrcamento: "aleatoria",
};

export function lerEmissor(raw: string | null | undefined): Emissor {
  if (!raw) return { ...EMISSOR_VAZIO };
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const s = (k: keyof Emissor) => (typeof o[k] === "string" ? (o[k] as string).slice(0, 600) : "");
    return {
      nome: s("nome"),
      morada: s("morada"),
      endereco: s("endereco").slice(0, 200),
      codigoPostal: s("codigoPostal").slice(0, 20),
      cidade: s("cidade").slice(0, 80),
      estado: s("estado").slice(0, 80),
      pais: s("pais").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2),
      email: s("email"),
      responsavel: s("responsavel").slice(0, 120),
      telefone: s("telefone").slice(0, 40),
      documento: s("documento"),
      iban: s("iban"),
      bic: s("bic"),
      pix: s("pix"),
      assinatura: s("assinatura").slice(0, 120),
      prefixoFatura: s("prefixoFatura").slice(0, 12),
      proximaFatura: s("proximaFatura").replace(/\D/g, "").slice(0, 9),
      numeracaoOrcamento: o.numeracaoOrcamento === "sequencial" ? "sequencial" : "aleatoria",
    };
  } catch {
    return { ...EMISSOR_VAZIO };
  }
}

export function emissorPreenchido(e: Emissor): boolean {
  return !!(e.nome.trim() || e.morada.trim() || e.endereco?.trim() || e.email.trim());
}

/**
 * Kreativ.ae - Digital Agency — Linhas do Emitente na mesma ordem do Destinatário:
 * endereço, código postal e cidade, país, e-mail e documento. Dados antigos
 * (só a morada em texto livre) saem como foram escritos.
 */
export function linhasEmissor(e: Emissor): string[] {
  const t = (v: string | undefined) => (v ?? "").trim();
  const estruturado = t(e.endereco) || t(e.cidade) || t(e.codigoPostal);
  const pt = t(e.pais) === "PT";
  const endereco = estruturado
    ? [
        t(e.endereco),
        pt
          ? [t(e.codigoPostal), t(e.cidade)].filter(Boolean).join(" ")
          : [[t(e.cidade), t(e.estado)].filter(Boolean).join(" - "), t(e.codigoPostal)].filter(Boolean).join(" · "),
        nomePais(t(e.pais)),
      ]
    : t(e.morada).split("\n").map((l) => l.trim());
  return [...endereco, t(e.email), t(e.documento)].filter(Boolean);
}

/**
 * Morada antiga ("Rua, nº" / "Cidade - Estado - País") nos campos novos, para
 * não ter que digitar de novo. Só preenche o que estiver vazio.
 */
export function desmembrarMorada(e: Emissor): Emissor {
  if (e.endereco.trim() || e.cidade.trim() || !e.morada.trim()) return e;
  const [rua = "", resto = ""] = e.morada.split("\n").map((l) => l.trim()).filter(Boolean);
  const partes = resto.split(/\s+-\s+/).map((p) => p.trim()).filter(Boolean);
  const paisTxt = (partes.length >= 3 ? partes[2] : "").toLowerCase();
  const pais = paisTxt.startsWith("port") ? "PT" : paisTxt.startsWith("bra") ? "BR" : e.pais;
  return {
    ...e,
    endereco: rua,
    cidade: partes[0] ?? "",
    estado: partes[1] ?? "",
    pais: pais || "BR",
  };
}

/** IBAN em grupos de 4 (DE49 1001 1001 …), como se lê num documento. */
export function formatarIban(iban: string): string {
  return iban.replace(/\s+/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
}

const PAISES: Record<string, { pt: string; br: string }> = {
  BR: { pt: "Brasil", br: "Brasil" },
  PT: { pt: "Portugal", br: "Portugal" },
};
export function nomePais(code: string | null | undefined): string {
  if (!code) return "";
  return PAISES[code]?.br ?? code;
}
