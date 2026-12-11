import { NextResponse } from "next/server";
import { db } from "@/db";
import { appointments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelaAgenda } from "@/lib/garantir-colunas";
import { mensagemLembrete, horarioParaContato } from "@/lib/agenda";
import { destinoLembrete } from "@/lib/agenda-db";
import { primeiroNome } from "@/lib/quotes";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Monta a confirmação no fuso do contato e devolve o link wa.me pra abrir
 * no WhatsApp; marca como lembrado.
 */
export async function POST(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelaAgenda();
  const { id } = await ctx.params;
  const [a] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
  if (!a) return NextResponse.json({ ok: false, error: "Compromisso não encontrado." }, { status: 404 });
  if (a.status !== "scheduled")
    return NextResponse.json({ ok: false, error: "Só dá para confirmar compromisso agendado." }, { status: 409 });

  const destino = await destinoLembrete(a);
  if (!destino)
    return NextResponse.json(
      { ok: false, error: "Sem WhatsApp: vincule um cliente ou lead com número cadastrado." },
      { status: 400 },
    );
  const message = mensagemLembrete({
    nome: primeiroNome(destino.nome),
    kind: a.kind,
    title: a.title,
    startsAt: a.startsAt,
    country: destino.country,
    location: a.location,
    meetingUrl: a.meetingUrl,
  });
  await db.update(appointments).set({ remindedAt: new Date() }).where(eq(appointments.id, id));
  await logEvent({
    source: "agenda",
    status: "ok",
    message: `Confirmação de "${a.title}" (${horarioParaContato(a.startsAt, destino.country)}) aberta no WhatsApp`,
  });
  return NextResponse.json({
    ok: true,
    message,
    waUrl: `https://wa.me/${destino.numero}?text=${encodeURIComponent(message)}`,
  });
}
