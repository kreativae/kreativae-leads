/* Kreativ.ae - Digital Agency — Produtos prontos para o editor de orçamento. */
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { listarProdutos } from "@/lib/quote-products";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  return NextResponse.json({ ok: true, products: await listarProdutos() });
}
