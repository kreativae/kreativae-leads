import { NextResponse } from "next/server";
import { db } from "@/db";
import { appointments, leads } from "@/db/schema";
import { and, asc, eq, gte, lt, type SQL } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelaAgenda } from "@/lib/garantir-colunas";
import { lerCompromisso, type CamposCompromisso } from "@/lib/agenda";
import { buscarConflitos, selecionarCompromissos, vinculosValidos } from "@/lib/agenda-db";

export const dynamic = "force-dynamic";

const DIA = 24 * 60 * 60 * 1000;

/**
 * ?from=&to= (ISO) → intervalo da semana/mês (máx. 62 dias).
 * ?clientId= / ?leadId= / ?quoteId= → compromissos daquele registro.
 * ?upcoming=1 → próximos agendados a partir de agora.
 */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelaAgenda();
  const sp = new URL(req.url).searchParams;
  const filtros: SQL[] = [];

  const from = sp.get("from");
  const to = sp.get("to");
  if (from || to) {
    const a = new Date(from ?? "");
    const b = new Date(to ?? "");
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b <= a || b.getTime() - a.getTime() > 62 * DIA)
      return NextResponse.json({ ok: false, error: "Intervalo inválido." }, { status: 400 });
    // Tudo que encosta no intervalo (inclui o que começou antes e ainda dura).
    filtros.push(lt(appointments.startsAt, b), gte(appointments.endsAt, a));
  }
  for (const [p, col] of [
    ["clientId", appointments.clientId],
    ["leadId", appointments.leadId],
    ["quoteId", appointments.quoteId],
  ] as const) {
    const v = sp.get(p);
    if (v) filtros.push(eq(col, v));
  }
  if (sp.get("upcoming") === "1") {
    filtros.push(eq(appointments.status, "scheduled"), gte(appointments.endsAt, new Date()));
  }

  const rows = await selecionarCompromissos()
    .where(filtros.length ? and(...filtros) : undefined)
    .orderBy(asc(appointments.startsAt))
    .limit(500);
  return NextResponse.json({ ok: true, appointments: rows });
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelaAgenda();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }
  const lido = lerCompromisso(body);
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });
  const campos = lido.campos as CamposCompromisso;
  const erroVinculo = await vinculosValidos(campos);
  if (erroVinculo) return NextResponse.json({ ok: false, error: erroVinculo }, { status: 404 });

  const [a] = await db
    .insert(appointments)
    .values({ ...campos, createdBy: auth.user.id })
    .returning();

  // Lead novo com reunião marcada vira "Programado" no CRM.
  if (campos.leadId)
    await db
      .update(leads)
      .set({ status: "scheduled", updatedAt: new Date() })
      .where(and(eq(leads.id, campos.leadId), eq(leads.status, "new")));

  const conflitos = await buscarConflitos(a.startsAt, a.endsAt, a.id);
  return NextResponse.json({ ok: true, appointment: a, conflicts: conflitos });
}
