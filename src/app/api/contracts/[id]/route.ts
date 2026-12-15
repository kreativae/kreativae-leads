import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { contracts } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { CAMPOS, lerVariaveis, numeroContrato, problemas } from "@/lib/contracts";
import { carregarContrato } from "@/lib/contracts-db";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const c = await carregarContrato({ id: (await ctx.params).id });
  if (!c) return NextResponse.json({ ok: false, error: "Contrato não encontrado." }, { status: 404 });
  return NextResponse.json({
    ok: true,
    ...c,
    campos: CAMPOS,
    problemas: problemas(c.contract.variables, c.contract.body),
  });
}

/** { title?, variables?, body?, currency? } — só enquanto o cliente não aceitou. */
export async function PUT(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const { id } = await ctx.params;
  let body: { title?: unknown; variables?: unknown; body?: unknown; currency?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const [atual] = await db.select().from(contracts).where(eq(contracts.id, id)).limit(1);
  if (!atual) return NextResponse.json({ ok: false, error: "Contrato não encontrado." }, { status: 404 });

  const set: Partial<typeof contracts.$inferInsert> = { updatedAt: new Date() };
  if (typeof body.title === "string") {
    const t = body.title.trim().slice(0, 200);
    if (!t) return NextResponse.json({ ok: false, error: "Dê um título ao contrato." }, { status: 400 });
    set.title = t;
  }
  if (body.currency !== undefined) {
    if (body.currency !== "BRL" && body.currency !== "EUR")
      return NextResponse.json({ ok: false, error: "Moeda inválida (use BRL ou EUR)." }, { status: 400 });
    set.currency = body.currency;
  }
  if (body.variables !== undefined) set.variables = { ...atual.variables, ...lerVariaveis(body.variables) };
  if (typeof body.body === "string") {
    const texto = body.body.replace(/\r\n/g, "\n").slice(0, 200_000);
    if (texto.trim().length < 50) return NextResponse.json({ ok: false, error: "O texto ficou vazio." }, { status: 400 });
    set.body = texto;
  }

  // Condição no próprio UPDATE: se o cliente aceitar no meio, não sobrescreve.
  const [c] = await db
    .update(contracts)
    .set(set)
    .where(and(eq(contracts.id, id), inArray(contracts.status, ["draft", "sent"])))
    .returning();
  if (!c)
    return NextResponse.json(
      { ok: false, error: "Este contrato já foi aceito, assinado ou cancelado e não pode mais ser editado." },
      { status: 409 },
    );
  return NextResponse.json({ ok: true, contract: c, problemas: problemas(c.variables, c.body) });
}

/** Só rascunho some; depois de enviado, cancela (fica no histórico). */
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const { id } = await ctx.params;
  const [c] = await db
    .delete(contracts)
    .where(and(eq(contracts.id, id), eq(contracts.status, "draft")))
    .returning({ number: contracts.number });
  if (!c)
    return NextResponse.json(
      { ok: false, error: "Só rascunho pode ser excluído. Depois de enviado, use Cancelar." },
      { status: 409 },
    );
  await logEvent({ source: "contracts", status: "ok", message: `${numeroContrato(c.number)} excluído (rascunho)` });
  return NextResponse.json({ ok: true });
}
