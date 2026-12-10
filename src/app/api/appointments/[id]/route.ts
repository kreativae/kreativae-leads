import { NextResponse } from "next/server";
import { db } from "@/db";
import { appointments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelaAgenda } from "@/lib/garantir-colunas";
import { lerCompromisso } from "@/lib/agenda";
import { buscarConflitos, selecionarCompromissos, vinculosValidos } from "@/lib/agenda-db";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelaAgenda();
  const { id } = await ctx.params;
  const [a] = await selecionarCompromissos().where(eq(appointments.id, id)).limit(1);
  if (!a) return NextResponse.json({ ok: false, error: "Compromisso não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true, appointment: a });
}

/** Edição parcial: remarcar (arrastar), concluir, cancelar, mudar vínculos. */
export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelaAgenda();
  const { id } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }
  const [atual] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
  if (!atual) return NextResponse.json({ ok: false, error: "Compromisso não encontrado." }, { status: 404 });

  const lido = lerCompromisso(body, { parcial: true, atual });
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });
  const erroVinculo = await vinculosValidos(lido.campos);
  if (erroVinculo) return NextResponse.json({ ok: false, error: erroVinculo }, { status: 404 });

  const remarcou =
    (lido.campos.startsAt && lido.campos.startsAt.getTime() !== atual.startsAt.getTime()) ||
    (lido.campos.endsAt && lido.campos.endsAt.getTime() !== atual.endsAt.getTime());
  const [a] = await db
    .update(appointments)
    .set({
      ...lido.campos,
      // Remarcou: a confirmação mandada antes vale pro horário antigo.
      ...(remarcou ? { remindedAt: null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(appointments.id, id))
    .returning();
  const conflitos = a.status === "scheduled" ? await buscarConflitos(a.startsAt, a.endsAt, a.id) : [];
  return NextResponse.json({ ok: true, appointment: a, conflicts: conflitos });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelaAgenda();
  const { id } = await ctx.params;
  const [r] = await db.delete(appointments).where(eq(appointments.id, id)).returning({ id: appointments.id });
  if (!r) return NextResponse.json({ ok: false, error: "Compromisso não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
