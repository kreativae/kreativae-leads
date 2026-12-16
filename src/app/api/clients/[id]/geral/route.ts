/* Kreativ.ae - Digital Agency — Geral do cliente: orçamentos, faturas e
   contratos ligados a ele, com os totais por moeda. */
import { NextResponse } from "next/server";
import { db } from "@/db";
import { contracts, invoices, quotes } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasContratos, garantirTabelasFaturas } from "@/lib/garantir-colunas";

export const dynamic = "force-dynamic";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  if (!RE_UUID.test(id)) return NextResponse.json({ ok: false, error: "Cliente inválido." }, { status: 400 });
  await Promise.all([garantirTabelasContratos(), garantirTabelasFaturas()]);

  const [orcs, fats, ctrs] = await Promise.all([
    db
      .select({
        id: quotes.id,
        number: quotes.number,
        code: quotes.code,
        title: quotes.title,
        status: quotes.status,
        currency: quotes.currency,
        totalOneTimeCents: quotes.totalOneTimeCents,
        totalMonthlyCents: quotes.totalMonthlyCents,
        totalYearlyCents: quotes.totalYearlyCents,
        createdAt: quotes.createdAt,
      })
      .from(quotes)
      .where(eq(quotes.clientId, id))
      .orderBy(desc(quotes.createdAt)),
    db
      .select({
        id: invoices.id,
        code: invoices.code,
        quoteId: invoices.quoteId,
        status: invoices.status,
        currency: invoices.currency,
        totalCents: invoices.totalCents,
        issuedOn: invoices.issuedOn,
        dueOn: invoices.dueOn,
      })
      .from(invoices)
      .where(eq(invoices.clientId, id))
      .orderBy(desc(invoices.issuedOn), desc(invoices.number)),
    db
      .select({
        id: contracts.id,
        number: contracts.number,
        title: contracts.title,
        status: contracts.status,
        quoteId: contracts.quoteId,
        createdAt: contracts.createdAt,
      })
      .from(contracts)
      .where(eq(contracts.clientId, id))
      .orderBy(desc(contracts.createdAt)),
  ]);

  // Totais por moeda: aprovado (orçamentos), faturado, recebido e em aberto (faturas).
  const totais: Record<string, { aprovado: number; faturado: number; recebido: number; emAberto: number }> = {};
  const t = (m: string) => (totais[m] ??= { aprovado: 0, faturado: 0, recebido: 0, emAberto: 0 });
  for (const q of orcs) if (q.status === "approved") t(q.currency).aprovado += q.totalOneTimeCents;
  for (const f of fats) {
    if (f.status === "cancelled") continue;
    t(f.currency).faturado += f.totalCents;
    if (f.status === "paid") t(f.currency).recebido += f.totalCents;
    else t(f.currency).emAberto += f.totalCents;
  }

  return NextResponse.json({ ok: true, quotes: orcs, invoices: fats, contracts: ctrs, totais });
}
