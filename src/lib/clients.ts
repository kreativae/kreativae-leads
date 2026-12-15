/**
 * Regras do cadastro de clientes que não dependem do banco — validação de
 * documento e normalização do que chega da tela. Testável sem servidor.
 */
import { digitsOnly, toWhatsappDigits } from "@/lib/phone";
import { normalizeWebsite } from "@/lib/osm";

export const DOC_TYPES = ["cnpj", "cpf", "nif", "vat", "other"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const CLIENT_STATUSES = [
  { key: "active", label: "Ativo" },
  { key: "inactive", label: "Inativo" },
] as const;

export function cpfValido(v: string): boolean {
  const d = digitsOnly(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export function cnpjValido(v: string): boolean {
  const d = digitsOnly(v);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

/** NIF português (9 dígitos, dígito de controle módulo 11). */
export function nifValido(v: string): boolean {
  const d = digitsOnly(v);
  if (d.length !== 9 || !/^[1-35-9]/.test(d)) return false;
  const soma = [...d.slice(0, 8)].reduce((s, c, i) => s + Number(c) * (9 - i), 0);
  const r = soma % 11;
  const dv = r < 2 ? 0 : 11 - r;
  return dv === Number(d[8]);
}

/**
 * Kreativ.ae - Digital Agency — Número de IVA europeu (VAT): duas letras do
 * país + 2 a 13 letras/números. Sem o prefixo, usa o país do cliente
 * (a Grécia usa EL). Devolve normalizado, ou null se não tiver esse formato.
 */
export function normalizarVat(v: string, country: string): string | null {
  let s = v.toUpperCase().replace(/[\s.\-]/g, "");
  if (/^[0-9]/.test(s) && /^[A-Z]{2}$/.test(country)) s = (country === "GR" ? "EL" : country) + s;
  return /^[A-Z]{2}[A-Z0-9+*]{2,13}$/.test(s) ? s : null;
}

/** Tipo provável pelo tamanho/país, pra preencher sozinho na tela. */
export function adivinharDocType(v: string, country: string): DocType | null {
  const d = digitsOnly(v);
  if (/^[A-Za-z]{2}\s?[0-9]/.test(v.trim())) return "vat";
  if (country === "PT" && d.length === 9) return "nif";
  if (d.length === 14) return "cnpj";
  if (d.length === 11) return "cpf";
  return null;
}

export function formatarDocumento(doc: string | null, tipo: string | null): string {
  if (!doc) return "";
  const d = digitsOnly(doc);
  if (tipo === "cnpj" && d.length === 14)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  if (tipo === "cpf" && d.length === 11)
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (tipo === "nif" && d.length === 9) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
  if (tipo === "vat") return doc.toUpperCase().replace(/\s+/g, "");
  return doc;
}

export interface ClientFields {
  name: string;
  legalName: string | null;
  docType: DocType | null;
  document: string | null;
  email: string | null;
  billingEmail: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  instagram: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string;
  segment: string | null;
  status: "active" | "inactive";
  notes: string | null;
}

const LIMITES: Partial<Record<keyof ClientFields, number>> = {
  name: 160,
  legalName: 200,
  email: 160,
  billingEmail: 160,
  phone: 40,
  address: 300,
  neighborhood: 120,
  city: 120,
  state: 60,
  postcode: 20,
  segment: 120,
  instagram: 80,
  notes: 8000,
};

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Valida e normaliza um corpo vindo da tela. `parcial` = PATCH (só os
 * campos presentes). Devolve o patch pronto pro banco ou a mensagem de erro.
 */
export function lerCamposCliente(
  body: Record<string, unknown>,
  opts: { parcial: boolean; countryAtual?: string },
): { ok: true; campos: Partial<ClientFields> } | { ok: false; error: string } {
  const out: Partial<ClientFields> = {};
  const tem = (k: string) => k in body && body[k] !== undefined;
  const texto = (k: keyof ClientFields): string | null | undefined => {
    if (!tem(k)) return undefined;
    const v = body[k];
    if (v === null) return null;
    if (typeof v !== "string") return undefined;
    const t = v.trim();
    return t ? t.slice(0, LIMITES[k] ?? 300) : null;
  };

  const nome = texto("name");
  if (!opts.parcial || nome !== undefined) {
    if (!nome) return { ok: false, error: "Informe o nome do cliente." };
    out.name = nome;
  }

  if (tem("country")) {
    if (body.country !== "BR" && body.country !== "PT")
      return { ok: false, error: "País inválido." };
    out.country = body.country;
  } else if (!opts.parcial) out.country = "BR";
  const country = out.country ?? opts.countryAtual ?? "BR";

  if (tem("status")) {
    if (body.status !== "active" && body.status !== "inactive")
      return { ok: false, error: "Status inválido." };
    out.status = body.status;
  }

  for (const k of [
    "legalName",
    "phone",
    "address",
    "neighborhood",
    "city",
    "state",
    "postcode",
    "segment",
    "notes",
  ] as const) {
    const v = texto(k);
    if (v !== undefined) out[k] = v;
  }

  for (const k of ["email", "billingEmail"] as const) {
    const v = texto(k);
    if (v === undefined) continue;
    if (v && !RE_EMAIL.test(v))
      return { ok: false, error: k === "email" ? "E-mail inválido." : "E-mail de cobrança inválido." };
    out[k] = v ? v.toLowerCase() : null;
  }

  const ig = texto("instagram");
  if (ig !== undefined)
    out.instagram = ig ? ig.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "") || null : null;

  const site = texto("website");
  if (site !== undefined) {
    const norm = site ? normalizeWebsite(site) : null;
    if (site && !norm) return { ok: false, error: "Site inválido." };
    out.website = norm;
  }

  const wa = texto("whatsapp");
  if (wa !== undefined) {
    const d = wa ? toWhatsappDigits(wa, country) : null;
    if (wa && !d) return { ok: false, error: "WhatsApp inválido." };
    out.whatsapp = d;
  }

  const doc = texto("document");
  const tipoBruto = tem("docType") ? body.docType : undefined;
  if (tipoBruto !== undefined && tipoBruto !== null && !DOC_TYPES.includes(tipoBruto as DocType))
    return { ok: false, error: "Tipo de documento inválido." };
  if (doc !== undefined || tipoBruto !== undefined) {
    if (!doc) {
      if (doc !== undefined) {
        out.document = null;
        out.docType = null;
      }
    } else {
      const tipo = (tipoBruto as DocType | null | undefined) ?? adivinharDocType(doc, country) ?? "other";
      if (tipo === "cpf" && !cpfValido(doc)) return { ok: false, error: "CPF inválido." };
      if (tipo === "cnpj" && !cnpjValido(doc)) return { ok: false, error: "CNPJ inválido." };
      if (tipo === "nif" && !nifValido(doc)) return { ok: false, error: "NIF inválido." };
      let vat: string | null = null;
      if (tipo === "vat") {
        vat = normalizarVat(doc, country);
        if (!vat) return { ok: false, error: "VAT inválido: use o código do país + o número (ex.: PT516977458)." };
      }
      out.docType = tipo;
      out.document = tipo === "other" ? doc : tipo === "vat" ? vat : digitsOnly(doc);
    }
  }

  return { ok: true, campos: out };
}

export interface ContactFields {
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  isPrimary: number;
}

export function lerCamposContato(
  body: Record<string, unknown>,
  opts: { parcial: boolean; country: string },
): { ok: true; campos: Partial<ContactFields> } | { ok: false; error: string } {
  const out: Partial<ContactFields> = {};
  const texto = (k: string, max: number): string | null | undefined => {
    if (!(k in body)) return undefined;
    const v = body[k];
    if (v === null) return null;
    if (typeof v !== "string") return undefined;
    const t = v.trim();
    return t ? t.slice(0, max) : null;
  };
  const nome = texto("name", 120);
  if (!opts.parcial || nome !== undefined) {
    if (!nome) return { ok: false, error: "Informe o nome do contato." };
    out.name = nome;
  }
  const role = texto("role", 80);
  if (role !== undefined) out.role = role;
  const phone = texto("phone", 40);
  if (phone !== undefined) out.phone = phone;
  const email = texto("email", 160);
  if (email !== undefined) {
    if (email && !RE_EMAIL.test(email)) return { ok: false, error: "E-mail do contato inválido." };
    out.email = email ? email.toLowerCase() : null;
  }
  const wa = texto("whatsapp", 40);
  if (wa !== undefined) {
    const d = wa ? toWhatsappDigits(wa, opts.country) : null;
    if (wa && !d) return { ok: false, error: "WhatsApp do contato inválido." };
    out.whatsapp = d;
  }
  if ("isPrimary" in body) out.isPrimary = body.isPrimary ? 1 : 0;
  return { ok: true, campos: out };
}

/** Campos do cliente pré-preenchidos a partir de um lead do radar. */
export function clienteDoLead(lead: {
  companyName: string;
  segment: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  instagram: string | null;
  igUsername: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string;
  notes: string | null;
}): Omit<ClientFields, "legalName" | "docType" | "document" | "billingEmail"> {
  return {
    name: lead.companyName,
    segment: lead.segment,
    email: lead.email,
    phone: lead.phone,
    whatsapp: lead.whatsapp,
    website: lead.website,
    instagram: lead.igUsername ?? (lead.instagram ? lead.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "") : null),
    address: lead.address,
    neighborhood: lead.neighborhood,
    city: lead.city,
    state: lead.state,
    postcode: lead.postcode,
    country: lead.country === "PT" ? "PT" : "BR",
    status: "active",
    notes: lead.notes,
  };
}
