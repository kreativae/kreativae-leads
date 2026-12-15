import { NextResponse } from "next/server";
import { db } from "@/db";
import { quotes } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { numeroOrcamento, vencido } from "@/lib/quotes";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

/**
 * Rota pública (sem login): o cliente aprova ou recusa pelo link. Só vale
 * enquanto o orçamento está enviado e dentro da validade; quem decide deixa
 * o nome registrado.
 */
export async function POST(req: Request, ctx: Ctx) {
  const espera = rateLimit(`quote-decision:${clientIp(req)}`, 10, 600);
  if (espera)
    return NextResponse.json({ ok: false, error: "Muitas tentativas. Tente de novo em alguns minutos." }, { status: 429 });

  await garantirTabelasOrcamentos();
  const { token } = await ctx.params;
  let body: { action?: unknown; name?: unknown; note?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const action = body.action === "approve" ? "approved" : body.action === "reject" ? "rejected" : null;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 1000) : null;
  if (!action) return NextResponse.json({ ok: false, error: "Ação inválida." }, { status: 400 });
  if (name.length < 2) return NextResponse.json({ ok: false, error: "Informe seu nome." }, { status: 400 });

  const [q] = await db.select().from(quotes).where(eq(quotes.publicToken, token)).limit(1);
  if (!q || q.status === "draft")
    return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  if (q.status === "approved" || q.status === "rejected")
    return NextResponse.json({ ok: false, error: "Este orçamento já foi respondido." }, { status: 409 });
  if (action === "approved" && vencido(q.validUntil))
    return NextResponse.json(
      { ok: false, error: "A validade deste orçamento já passou — fale com a gente para atualizar." },
      { status: 409 },
    );

  const [atualizado] = await db
    .update(quotes)
    .set({ status: action, decidedAt: new Date(), decisionName: name, decisionNote: note, updatedAt: new Date() })
    // Condição no próprio UPDATE: dois cliques simultâneos não decidem duas vezes.
    .where(and(eq(quotes.id, q.id), inArray(quotes.status, ["sent"])))
    .returning({ status: quotes.status });
  if (!atualizado)
    return NextResponse.json({ ok: false, error: "Este orçamento já foi respondido." }, { status: 409 });

  await logEvent({
    source: "quotes",
    status: "ok",
    message: `${numeroOrcamento(q.number, q.code)} ${action === "approved" ? "APROVADO" : "recusado"} pelo cliente (${name})`,
    detail: note,
  });
  return NextResponse.json({ ok: true, status: action });
}
