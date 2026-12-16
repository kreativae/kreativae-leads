import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { carregarOrcamento, criarOrcamento } from "@/lib/quotes-db";
import type { Billing, Currency, DiscountType } from "@/lib/quotes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Nova versão em rascunho, com número novo e link novo. */
export async function POST(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const { id } = await ctx.params;
  const o = await carregarOrcamento({ id });
  if (!o) return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  const q = o.quote;
  const novo = await criarOrcamento(
    {
      clientId: q.clientId,
      title: q.title,
      currency: q.currency as Currency,
      validUntil: null,
      discountType: q.discountType as DiscountType,
      discountValue: q.discountValue,
      vatRate: q.vatRate,
      contactName: q.contactName,
      contactPhone: q.contactPhone,
      intro: q.intro,
      paymentTerms: q.paymentTerms,
      deliveryTerms: q.deliveryTerms,
      notes: q.notes,
    },
    o.items.map((i) => ({
      description: i.description,
      details: i.details,
      quantity: i.quantity,
      unitPriceCents: i.unitPriceCents,
      billing: i.billing as Billing,
      included: i.included,
    })),
    auth.user.id,
  );
  return NextResponse.json({ ok: true, quote: novo });
}
