import { db } from "@/db";
import { appointments, clientContacts, clients, leads, quotes } from "@/db/schema";
import { and, asc, desc, eq, gt, lt, ne } from "drizzle-orm";
import type { CamposCompromisso } from "@/lib/agenda";

/** Campos da lista/semana, já com o nome de cliente, lead e orçamento. */
export const colunasLista = {
  id: appointments.id,
  title: appointments.title,
  kind: appointments.kind,
  status: appointments.status,
  startsAt: appointments.startsAt,
  endsAt: appointments.endsAt,
  location: appointments.location,
  meetingUrl: appointments.meetingUrl,
  notes: appointments.notes,
  remindedAt: appointments.remindedAt,
  clientId: appointments.clientId,
  leadId: appointments.leadId,
  quoteId: appointments.quoteId,
  clientName: clients.name,
  leadName: leads.companyName,
  quoteNumber: quotes.number,
  quoteTitle: quotes.title,
};

export function selecionarCompromissos() {
  return db
    .select(colunasLista)
    .from(appointments)
    .leftJoin(clients, eq(clients.id, appointments.clientId))
    .leftJoin(leads, eq(leads.id, appointments.leadId))
    .leftJoin(quotes, eq(quotes.id, appointments.quoteId));
}

/** Confere se os vínculos apontam pra registros que existem. */
export async function vinculosValidos(c: Partial<CamposCompromisso>): Promise<string | null> {
  const checar = async (id: string | null | undefined, tabela: typeof clients | typeof leads | typeof quotes, nome: string) => {
    if (!id) return null;
    const [r] = await db.select({ id: tabela.id }).from(tabela).where(eq(tabela.id, id)).limit(1);
    return r ? null : `${nome} não encontrado.`;
  };
  return (
    (await checar(c.clientId, clients, "Cliente")) ??
    (await checar(c.leadId, leads, "Lead")) ??
    (await checar(c.quoteId, quotes, "Orçamento"))
  );
}

/** Outros compromissos agendados no mesmo intervalo (aviso, não bloqueia). */
export async function buscarConflitos(inicio: Date, fim: Date, ignorarId?: string) {
  return db
    .select({ id: appointments.id, title: appointments.title, startsAt: appointments.startsAt, endsAt: appointments.endsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.status, "scheduled"),
        lt(appointments.startsAt, fim),
        gt(appointments.endsAt, inicio),
        ...(ignorarId ? [ne(appointments.id, ignorarId)] : []),
      ),
    )
    .orderBy(asc(appointments.startsAt))
    .limit(5);
}

/**
 * Para quem mandar a confirmação: contato principal do cliente, depois o
 * próprio cliente, depois o lead. Devolve número, nome e país (fuso).
 */
export async function destinoLembrete(a: { clientId: string | null; leadId: string | null }) {
  if (a.clientId) {
    const [c] = await db.select().from(clients).where(eq(clients.id, a.clientId)).limit(1);
    if (c) {
      const [p] = await db
        .select()
        .from(clientContacts)
        .where(eq(clientContacts.clientId, c.id))
        .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.createdAt))
        .limit(1);
      const numero = p?.whatsapp ?? c.whatsapp;
      if (numero) return { numero, nome: p?.name ?? null, country: c.country };
    }
  }
  if (a.leadId) {
    const [l] = await db.select().from(leads).where(eq(leads.id, a.leadId)).limit(1);
    if (l?.whatsapp) return { numero: l.whatsapp, nome: l.ownerName, country: l.country };
  }
  return null;
}
