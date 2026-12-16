/* Kreativ.ae - Digital Agency — Emissão de faturas a partir de um orçamento. */
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import type { QuoteDocData } from "@/components/quote-document";
import { calcularTotais, type Billing, type DiscountType } from "@/lib/quotes";
import { carregarOrcamento } from "@/lib/quotes-db";
import { getSetting } from "@/lib/settings-db";
import { lerEmissor } from "@/lib/emissor";

export const INVOICE_STATUSES = ["issued", "paid", "cancelled"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Documento congelado na emissão: o mesmo formato do orçamento, com o emissor da época. */
export type InvoiceSnapshot = QuoteDocData;

export function codigoFatura(prefixo: string, numero: number): string {
  const p = prefixo.trim();
  return p ? `${p}${numero}` : `FT-${String(numero).padStart(4, "0")}`;
}

export class ErroFatura extends Error {}

/**
 * Emite a fatura do orçamento. Número = maior já usado + 1, ou o "próximo nº"
 * de Ajustes se for maior (para continuar a numeração que você já usava).
 * Corrida entre duas emissões: o índice único derruba uma e ela tenta de novo.
 */
export async function emitirFatura(opts: {
  quoteId: string;
  issuedOn: string;
  dueOn: string | null;
  userId: string | null;
}) {
  const o = await carregarOrcamento({ id: opts.quoteId });
  if (!o || !o.client) throw new ErroFatura("Orçamento não encontrado.");
  if (o.items.length === 0) throw new ErroFatura("O orçamento não tem itens.");
  const emissor = lerEmissor(await getSetting("issuer_profile"));
  const { quote: q, client: c } = o;

  const t = calcularTotais(
    o.items.map((i) => ({ ...i, billing: i.billing as Billing })),
    { type: q.discountType as DiscountType, value: q.discountValue },
    q.vatRate,
  );
  const total = t.totalOneTimeCents + t.totalMonthlyCents + t.totalYearlyCents;

  const snapshot: InvoiceSnapshot = {
    number: q.number,
    title: q.title,
    status: "issued",
    currency: q.currency,
    validUntil: null,
    discountType: q.discountType,
    discountValue: q.discountValue,
    vatRate: q.vatRate,
    intro: null,
    paymentTerms: q.paymentTerms,
    deliveryTerms: null,
    notes: q.notes,
    createdAt: opts.issuedOn,
    sentAt: null,
    decidedAt: null,
    decisionName: null,
    items: o.items.map((i) => ({
      description: i.description,
      details: i.details,
      quantity: i.quantity,
      unitPriceCents: i.unitPriceCents,
      billing: i.billing,
      included: i.included,
    })),
    client: {
      name: c.name,
      legalName: c.legalName,
      document: c.document,
      docType: c.docType,
      email: c.email,
      phone: c.phone,
      whatsapp: c.whatsapp,
      billingEmail: c.billingEmail,
      address: c.address,
      neighborhood: c.neighborhood,
      postcode: c.postcode,
      city: c.city,
      state: c.state,
      country: c.country,
    },
    contactName: q.contactName || o.contact?.name || null,
    contactPhone: q.contactPhone || o.contact?.phone || o.contact?.whatsapp || null,
    emissor,
  };

  const inicio = Number(emissor.proximaFatura) || 0;
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    try {
      const [{ prox }] = await db
        .select({ prox: sql<number>`coalesce(max(${invoices.number}), 0) + 1` })
        .from(invoices);
      const numero = Math.max(Number(prox), inicio);
      const [inv] = await db
        .insert(invoices)
        .values({
          number: numero,
          code: codigoFatura(emissor.prefixoFatura, numero),
          quoteId: q.id,
          clientId: c.id,
          currency: q.currency,
          totalCents: total,
          issuedOn: opts.issuedOn,
          dueOn: opts.dueOn,
          snapshot,
          createdBy: opts.userId,
        })
        .returning();
      return inv;
    } catch (err) {
      const msg = err instanceof Error ? `${err.message} ${String((err as { cause?: unknown }).cause ?? "")}` : "";
      if (!msg.includes("invoices_number_key")) throw err;
    }
  }
  throw new ErroFatura("Não foi possível numerar a fatura.");
}
