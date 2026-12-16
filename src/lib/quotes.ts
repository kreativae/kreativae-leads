/**
 * Regras de orçamento sem banco: totais, desconto, moeda e validação do que
 * chega do editor. Tudo em centavos inteiros.
 */

export const QUOTE_STATUSES = [
  { key: "draft", label: "Rascunho" },
  { key: "sent", label: "Enviado" },
  { key: "approved", label: "Aprovado" },
  { key: "rejected", label: "Recusado" },
] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number]["key"];

export const BILLINGS = [
  { key: "one_time", label: "Único", sufixo: "" },
  { key: "monthly", label: "Mensal", sufixo: "/mês" },
  { key: "yearly", label: "Anual", sufixo: "/ano" },
] as const;
export type Billing = (typeof BILLINGS)[number]["key"];

export type Currency = "BRL" | "EUR";
export type DiscountType = "none" | "percent" | "amount";

export interface ItemCalc {
  quantity: number;
  unitPriceCents: number;
  billing: Billing;
  /** Kreativ.ae - Digital Agency — Item que entra sem custo: sai "INCLUSO" no documento. */
  included?: boolean;
}

/** IVA normal em Portugal, em pontos-base (23% = 2300). */
export const IVA_PT = 2300;

export interface Totais {
  subtotalOneTimeCents: number;
  discountCents: number;
  /** Com IVA, quando houver. */
  totalOneTimeCents: number;
  totalMonthlyCents: number;
  totalYearlyCents: number;
  /** IVA em pontos-base (0 = sem IVA) e quanto ele soma em cada total. */
  vatRate: number;
  vatOneTimeCents: number;
  vatMonthlyCents: number;
  vatYearlyCents: number;
}

export function totalItem(i: ItemCalc): number {
  if (i.included) return 0;
  return Math.round(i.quantity * i.unitPriceCents);
}

const iva = (base: number, rate: number) => Math.round((base * rate) / 10_000);

/**
 * O desconto vale só sobre o valor único (o projeto); recorrências ficam
 * cheias — é o que se pratica com hospedagem/manutenção. Nunca passa do
 * subtotal.
 */
export function calcularTotais(
  itens: ItemCalc[],
  desconto: { type: DiscountType; value: number },
  vatRate = 0,
): Totais {
  const soma = (b: Billing) =>
    itens.filter((i) => i.billing === b).reduce((s, i) => s + totalItem(i), 0);
  const sub = soma("one_time");
  let desc = 0;
  if (desconto.type === "percent") desc = Math.round((sub * desconto.value) / 10_000);
  else if (desconto.type === "amount") desc = desconto.value;
  desc = Math.max(0, Math.min(desc, sub));
  const rate = Math.max(0, Math.min(vatRate || 0, 10_000));
  const base = sub - desc;
  const mes = soma("monthly");
  const ano = soma("yearly");
  const vOne = iva(base, rate);
  const vMes = iva(mes, rate);
  const vAno = iva(ano, rate);
  return {
    subtotalOneTimeCents: sub,
    discountCents: desc,
    totalOneTimeCents: base + vOne,
    totalMonthlyCents: mes + vMes,
    totalYearlyCents: ano + vAno,
    vatRate: rate,
    vatOneTimeCents: vOne,
    vatMonthlyCents: vMes,
    vatYearlyCents: vAno,
  };
}

export function formatarMoeda(cents: number, currency: Currency | string): string {
  const moeda = currency === "EUR" ? "EUR" : "BRL";
  return new Intl.NumberFormat(moeda === "EUR" ? "pt-PT" : "pt-BR", {
    style: "currency",
    currency: moeda,
  }).format(cents / 100);
}

/** "1.234,56" / "1234.56" / "R$ 1.234" → centavos. null se não for número. */
export function lerValorEmCentavos(v: string): number | null {
  let t = v.replace(/[^\d,.-]/g, "");
  if (!t) return null;
  const ultVirg = t.lastIndexOf(",");
  const ultPonto = t.lastIndexOf(".");
  if (ultVirg > ultPonto) t = t.replace(/\./g, "").replace(",", ".");
  else if (ultPonto > ultVirg && ultVirg >= 0) t = t.replace(/,/g, "");
  else if (ultPonto >= 0 && /\.\d{3}$/.test(t) && t.split(".").length > 1 && ultVirg < 0) {
    // "1.234" no padrão BR = mil e duzentos e trinta e quatro.
    t = t.replace(/\./g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export function numeroOrcamento(n: number, code?: string | null): string {
  if (code) return `#${code}`;
  return `ORC-${String(n).padStart(4, "0")}`;
}

export interface ItemEntrada {
  description: string;
  details: string | null;
  quantity: number;
  unitPriceCents: number;
  billing: Billing;
  included: boolean;
}

export interface CamposOrcamento {
  clientId: string;
  title: string;
  currency: Currency;
  validUntil: string | null;
  discountType: DiscountType;
  discountValue: number;
  /** IVA em pontos-base: 0 (sem) ou 2300 (23%, Portugal). */
  vatRate: number;
  /** Destinatário: contato e telefone (vazio = contato do cliente). */
  contactName: string | null;
  contactPhone: string | null;
  intro: string | null;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  notes: string | null;
}

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function textoOpcional(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

/** Valida o orçamento inteiro (cabeçalho + itens) como o editor manda. */
export function lerOrcamento(
  body: Record<string, unknown>,
): { ok: true; campos: CamposOrcamento; itens: ItemEntrada[] } | { ok: false; error: string } {
  if (typeof body.clientId !== "string" || !RE_UUID.test(body.clientId))
    return { ok: false, error: "Escolha o cliente." };
  const title = textoOpcional(body.title, 200);
  if (!title) return { ok: false, error: "Dê um título ao orçamento." };
  const currency = body.currency === "EUR" ? "EUR" : body.currency === "BRL" || body.currency === undefined ? "BRL" : null;
  if (!currency) return { ok: false, error: "Moeda inválida." };

  let validUntil: string | null = null;
  if (typeof body.validUntil === "string" && body.validUntil) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.validUntil) || Number.isNaN(Date.parse(body.validUntil)))
      return { ok: false, error: "Validade inválida." };
    validUntil = body.validUntil;
  }

  const discountType: DiscountType =
    body.discountType === "percent" || body.discountType === "amount" ? body.discountType : "none";
  let discountValue = 0;
  if (discountType !== "none") {
    const n = Number(body.discountValue);
    if (!Number.isInteger(n) || n < 0) return { ok: false, error: "Desconto inválido." };
    if (discountType === "percent" && n > 10_000) return { ok: false, error: "Desconto acima de 100%." };
    discountValue = n;
  }

  const vatRate = body.vatRate === undefined || body.vatRate === null ? 0 : Number(body.vatRate);
  if (!Number.isInteger(vatRate) || vatRate < 0 || vatRate > 10_000) return { ok: false, error: "IVA inválido." };

  if (!Array.isArray(body.items)) return { ok: false, error: "Itens ausentes." };
  if (body.items.length > 100) return { ok: false, error: "No máximo 100 itens." };
  const itens: ItemEntrada[] = [];
  for (const [idx, raw] of body.items.entries()) {
    const it = (raw ?? {}) as Record<string, unknown>;
    const description = textoOpcional(it.description, 300);
    const quantity = Number(it.quantity);
    const included = it.included === true;
    const unit = included ? 0 : Number(it.unitPriceCents);
    const vazio = !description && !unit;
    if (vazio) continue; // linha em branco no editor
    if (!description) return { ok: false, error: `Item ${idx + 1}: falta a descrição.` };
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000)
      return { ok: false, error: `Item ${idx + 1}: quantidade inválida.` };
    if (!Number.isInteger(unit) || unit < 0 || unit > 10_000_000_000)
      return { ok: false, error: `Item ${idx + 1}: valor inválido.` };
    const billing = BILLINGS.some((b) => b.key === it.billing) ? (it.billing as Billing) : "one_time";
    itens.push({
      description,
      details: textoOpcional(it.details, 2000),
      quantity,
      unitPriceCents: unit,
      billing,
      included,
    });
  }
  if (itens.length === 0) return { ok: false, error: "Adicione pelo menos um item." };

  return {
    ok: true,
    campos: {
      clientId: body.clientId,
      title,
      currency,
      validUntil,
      discountType,
      discountValue,
      vatRate,
      contactName: textoOpcional(body.contactName, 120),
      contactPhone: textoOpcional(body.contactPhone, 40),
      intro: textoOpcional(body.intro, 4000),
      paymentTerms: textoOpcional(body.paymentTerms, 4000),
      deliveryTerms: textoOpcional(body.deliveryTerms, 4000),
      notes: textoOpcional(body.notes, 4000),
    },
    itens,
  };
}

/** Validade já passou (comparando só a data, no fuso de quem vê). */
export function vencido(validUntil: string | null, hoje = new Date()): boolean {
  if (!validUntil) return false;
  const d = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  return validUntil < d;
}

/** Primeiro nome pra saudação, pulando títulos ("Dra. Ana Lima" → "Ana"). */
export function primeiroNome(nome: string | null): string | null {
  if (!nome) return null;
  const partes = nome.trim().split(/\s+/);
  const titulo = /^(dr|dra|sr|sra|srta|prof|profa|eng|arq)\.?$/i;
  const p = partes.find((x) => !titulo.test(x));
  return p ?? partes[0] ?? null;
}

/** Kreativ.ae - Digital Agency — Número digitado: letras, números, ponto, barra e hífen. */
export const RE_CODIGO_ORCAMENTO = /^[A-Za-z0-9][A-Za-z0-9./-]{0,19}$/;

/** Número aleatório no formato 0XXX (0001–0999) que ainda não esteja em uso. */
export function codigoAleatorio(usados: Set<string>, rnd: () => number = Math.random): string | null {
  const livres: string[] = [];
  for (let i = 1; i <= 999; i++) {
    const c = `0${String(i).padStart(3, "0")}`;
    if (!usados.has(c)) livres.push(c);
  }
  if (livres.length === 0) return null;
  return livres[Math.floor(rnd() * livres.length)];
}

/** Mensagem pronta pra mandar o link por WhatsApp. */
export function mensagemEnvio(opts: {
  nomeContato: string | null;
  titulo: string;
  numero: number;
  codigo?: string | null;
  link: string;
  country: string;
}): string {
  const nome = primeiroNome(opts.nomeContato);
  const ola = nome ? `Olá, ${nome}!` : "Olá!";
  const verbo = opts.country === "PT" ? "Segue a proposta" : "Segue o orçamento";
  return `${ola} ${verbo} *${opts.titulo}* (${numeroOrcamento(opts.numero, opts.codigo)}):\n${opts.link}\n\nPelo link dá pra ver os detalhes, baixar em PDF e aprovar. Qualquer dúvida, é só chamar.`;
}
