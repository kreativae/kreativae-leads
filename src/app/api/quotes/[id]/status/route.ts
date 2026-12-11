import { NextResponse } from "next/server";
import { db } from "@/db";
import { quotes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { QUOTE_STATUSES } from "@/lib/quotes";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Mudança manual de status (ex.: cliente aprovou por telefone). */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const { id } = await ctx.params;
  let body: { status?: unknown; note?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* sem corpo */
  }
  const status = QUOTE_STATUSES.find((s) => s.key === body.status)?.key;
  if (!status) return NextResponse.json({ ok: false, error: "Status inválido." }, { status: 400 });

  const decidido = status === "approved" || status === "rejected";
  const agora = new Date();
  const [q] = await db
    .update(quotes)
    .set({
      status,
      updatedAt: agora,
      ...(status === "sent" ? { sentAt: agora } : {}),
      ...(decidido
        ? {
            decidedAt: agora,
            decisionName: `${auth.user.name} (registrado manualmente)`,
            decisionNote: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 1000) : null,
          }
        : { decidedAt: null, decisionName: null, decisionNote: null }),
    })
    .where(eq(quotes.id, id))
    .returning();
  if (!q) return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  await logEvent({
    source: "quotes",
    status: "ok",
    message: `Orçamento ${q.number} marcado como ${QUOTE_STATUSES.find((s) => s.key === status)?.label} por ${auth.user.name}`,
  });
  return NextResponse.json({ ok: true, quote: q });
}
