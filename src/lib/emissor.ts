/* Kreativ.ae - Digital Agency — Dados de quem emite orçamentos e contratos
   (você), guardados em Ajustes como um JSON só (chave "issuer_profile"). */

export interface Emissor {
  /** Nome completo ou razão social. */
  nome: string;
  /** Morada, uma linha por linha do documento. */
  morada: string;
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
  return !!(e.nome.trim() || e.morada.trim() || e.email.trim());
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
