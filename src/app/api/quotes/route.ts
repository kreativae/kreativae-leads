import { NextResponse } from "next/server";
import { db } from "@/db";
import { clients, quotes } from "@/db/schema";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { lerOrcamento, QUOTE_STATUSES } from "@/lib/quotes";
import { criarOrcamento } from "@/lib/quotes-db";
import { registrarProdutos } from "@/lib/quote-products";

export const dynamic = "force-dynamic";

/** Lista com filtros: ?status=, ?clientId=, ?q= (título, cliente ou número). */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const sp = new URL(req.url).searchParams;

  const filtros: SQL[] = [];
  const status = sp.get("status");
  if (status && QUOTE_STATUSES.some((s) => s.key === status)) filtros.push(eq(quotes.status, status));
  const clientId = sp.get("clientId");
  if (clientId) filtros.push(eq(quotes.clientId, clientId));
  const q = (sp.get("q") ?? "").trim();
  if (q.length >= 2) {
    const n = Number(q.replace(/\D+/g, ""));
    filtros.push(
      or(
        ilike(quotes.title, `%${q}%`),
        ilike(clients.name, `%${q}%`),
        ilike(quotes.code, `%${q.replace(/^#/, "")}%`),
        ...(n > 0 ? [eq(quotes.number, n)] : []),
      )!,
    );
  }

  const rows = await db
    .select({
      id: quotes.id,
      number: quotes.number,
      code: quotes.code,
      title: quotes.title,
      status: quotes.status,
      currency: quotes.currency,
      validUntil: quotes.validUntil,
      totalOneTimeCents: quotes.totalOneTimeCents,
      totalMonthlyCents: quotes.totalMonthlyCents,
      totalYearlyCents: quotes.totalYearlyCents,
      sentAt: quotes.sentAt,
      viewedAt: quotes.viewedAt,
      decidedAt: quotes.decidedAt,
      createdAt: quotes.createdAt,
      updatedAt: quotes.updatedAt,
      clientId: quotes.clientId,
      clientName: clients.name,
    })
    .from(quotes)
    .innerJoin(clients, eq(clients.id, quotes.clientId))
    .where(filtros.length ? and(...filtros) : undefined)
    .orderBy(desc(quotes.number))
    .limit(500);

  // Resumo do funil pros cards do topo (independe do filtro de status).
  const resumo = await db
    .select({
      status: quotes.status,
      total: sql<number>`count(*)::int`,
      valor: sql<number>`coalesce(sum(${quotes.totalOneTimeCents}), 0)::bigint`,
      currency: quotes.currency,
    })
    .from(quotes)
    .groupBy(quotes.status, quotes.currency);

  return NextResponse.json({
    quotes: rows,
    summary: resumo.map((r) => ({ ...r, valor: Number(r.valor) })),
  });
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }
  const lido = lerOrcamento(body);
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });

  const [cliente] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.id, lido.campos.clientId))
    .limit(1);
  if (!cliente) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });

  const quote = await criarOrcamento(lido.campos, lido.itens, auth.user.id);
  await registrarProdutos(lido.itens);
  return NextResponse.json({ ok: true, quote });
}
