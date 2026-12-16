/* Kreativ.ae - Digital Agency — Tira um produto da lista de prontos. */
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { removerProduto } from "@/lib/quote-products";

export const dynamic = "force-dynamic";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  if (!RE_UUID.test(id)) return NextResponse.json({ ok: false, error: "Produto inválido." }, { status: 400 });
  if (!(await removerProduto(id)))
    return NextResponse.json({ ok: false, error: "Produto não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
