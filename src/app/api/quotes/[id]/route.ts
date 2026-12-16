import { NextResponse } from "next/server";
import { db } from "@/db";
import { clients, quotes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { lerOrcamento } from "@/lib/quotes";
import { carregarOrcamento, salvarOrcamento } from "@/lib/quotes-db";
import { registrarProdutos } from "@/lib/quote-products";
import { linkPublicoOrcamento } from "@/lib/public-url";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const { id } = await ctx.params;
  const o = await carregarOrcamento({ id });
  if (!o) return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true, ...o, publicUrl: linkPublicoOrcamento(req, o.quote.publicToken) });
}

/**
 * Salva cabeçalho + itens. Aprovado/recusado fica travado: o cliente
 * decidiu em cima daquela versão — pra mudar, duplique.
 */
export async function PUT(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const { id } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }
  const [atual] = await db.select({ status: quotes.status }).from(quotes).where(eq(quotes.id, id)).limit(1);
  if (!atual) return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  if (atual.status === "approved" || atual.status === "rejected")
    return NextResponse.json(
      { ok: false, error: "Orçamento já decidido pelo cliente — duplique para fazer uma nova versão." },
      { status: 409 },
    );

  const lido = lerOrcamento(body);
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });
  const [cliente] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.id, lido.campos.clientId))
    .limit(1);
  if (!cliente) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });

  const quote = await salvarOrcamento(id, lido.campos, lido.itens);
  if (quote) await registrarProdutos(lido.itens);
  return NextResponse.json({ ok: true, quote });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const { id } = await ctx.params;
  const [r] = await db.delete(quotes).where(eq(quotes.id, id)).returning({ id: quotes.id });
  if (!r) return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
