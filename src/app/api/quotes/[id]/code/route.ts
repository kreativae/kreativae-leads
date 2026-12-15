/* Kreativ.ae - Digital Agency — Trocar o número do orçamento: digitado, aleatório (0XXX) ou o sequencial. */
import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { quotes } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { RE_CODIGO_ORCAMENTO, codigoAleatorio } from "@/lib/quotes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** { code: "0472" | "KR-2026-01" } · { random: true } · { code: null } (volta ao ORC-0001). */
export async function PUT(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const { id } = await ctx.params;
  let body: { code?: unknown; random?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const [atual] = await db.select({ id: quotes.id }).from(quotes).where(eq(quotes.id, id)).limit(1);
  if (!atual) return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });

  let code: string | null;
  if (body.random === true) {
    const usados = await db
      .select({ code: quotes.code })
      .from(quotes)
      .where(and(sql`${quotes.code} ~ '^0[0-9]{3}$'`, ne(quotes.id, id)));
    code = codigoAleatorio(new Set(usados.map((u) => u.code!)));
    if (!code) return NextResponse.json({ ok: false, error: "Os 999 números 0XXX já estão em uso." }, { status: 409 });
  } else if (body.code === null || body.code === "") {
    code = null;
  } else if (typeof body.code === "string") {
    code = body.code.trim().replace(/^#/, "");
    if (!RE_CODIGO_ORCAMENTO.test(code))
      return NextResponse.json(
        { ok: false, error: "Use até 20 letras ou números (pode ter ponto, barra e hífen)." },
        { status: 400 },
      );
    const [outro] = await db
      .select({ id: quotes.id })
      .from(quotes)
      .where(and(sql`lower(${quotes.code}) = lower(${code})`, ne(quotes.id, id)))
      .limit(1);
    if (outro) return NextResponse.json({ ok: false, error: `O número #${code} já é de outro orçamento.` }, { status: 409 });
  } else {
    return NextResponse.json({ ok: false, error: "Número inválido." }, { status: 400 });
  }

  try {
    const [q] = await db
      .update(quotes)
      .set({ code, updatedAt: new Date() })
      .where(eq(quotes.id, id))
      .returning({ id: quotes.id, number: quotes.number, code: quotes.code });
    return NextResponse.json({ ok: true, quote: q });
  } catch (err) {
    const msg = err instanceof Error ? `${err.message} ${String((err as { cause?: unknown }).cause ?? "")}` : "";
    if (msg.includes("quotes_code_key"))
      return NextResponse.json({ ok: false, error: "Esse número acabou de ser usado. Tente outro." }, { status: 409 });
    throw err;
  }
}
