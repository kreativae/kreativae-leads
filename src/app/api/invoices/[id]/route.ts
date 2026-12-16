/* Kreativ.ae - Digital Agency — Uma fatura: ler, mudar o estado (paga / anulada), arquivar e excluir. */
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasFaturas } from "@/lib/garantir-colunas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasFaturas();
  const { id } = await ctx.params;
  if (!RE_UUID.test(id)) return NextResponse.json({ ok: false, error: "Fatura não encontrada." }, { status: 404 });
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!inv) return NextResponse.json({ ok: false, error: "Fatura não encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true, invoice: inv });
}

/**
 * { status: "issued" | "paid" | "cancelled" }. A fatura em si não se edita:
 * para corrigir, anule e emita outra (o número da anulada fica registado).
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasFaturas();
  const { id } = await ctx.params;
  if (!RE_UUID.test(id)) return NextResponse.json({ ok: false, error: "Fatura não encontrada." }, { status: 404 });
  let body: { status?: unknown; archived?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const [atual] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!atual) return NextResponse.json({ ok: false, error: "Fatura não encontrada." }, { status: 404 });
  // { archived: true | false } — vale para qualquer estado, inclusive anulada.
  if (typeof body.archived === "boolean") {
    const [inv] = await db
      .update(invoices)
      .set({ archivedAt: body.archived ? new Date() : null, updatedAt: new Date() })
      .where(eq(invoices.id, id))
      .returning();
    return NextResponse.json({ ok: true, invoice: inv });
  }
  if (atual.status === "cancelled")
    return NextResponse.json({ ok: false, error: "Fatura anulada não muda mais de estado." }, { status: 409 });
  const agora = new Date();
  let set: Partial<typeof invoices.$inferInsert>;
  if (body.status === "paid") set = { status: "paid", paidAt: agora };
  else if (body.status === "issued") set = { status: "issued", paidAt: null };
  else if (body.status === "cancelled") set = { status: "cancelled", cancelledAt: agora };
  else return NextResponse.json({ ok: false, error: "Estado inválido." }, { status: 400 });
  const [inv] = await db
    .update(invoices)
    .set({ ...set, updatedAt: agora })
    .where(eq(invoices.id, id))
    .returning();
  return NextResponse.json({ ok: true, invoice: inv });
}

/** Exclui a fatura de vez. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasFaturas();
  const { id } = await ctx.params;
  if (!RE_UUID.test(id)) return NextResponse.json({ ok: false, error: "Fatura não encontrada." }, { status: 404 });
  const apagadas = await db.delete(invoices).where(eq(invoices.id, id)).returning({ id: invoices.id });
  if (!apagadas.length) return NextResponse.json({ ok: false, error: "Fatura não encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
