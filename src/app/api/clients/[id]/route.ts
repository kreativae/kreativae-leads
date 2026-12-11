import { NextResponse } from "next/server";
import { db } from "@/db";
import { clientContacts, clients, leads } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasClientes } from "@/lib/garantir-colunas";
import { lerCamposCliente } from "@/lib/clients";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasClientes();
  const { id } = await ctx.params;
  const [cliente] = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
  if (!cliente) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });

  const contatos = await db
    .select()
    .from(clientContacts)
    .where(eq(clientContacts.clientId, id))
    .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.createdAt));

  const lead = cliente.leadId
    ? ((
        await db
          .select({ id: leads.id, companyName: leads.companyName, status: leads.status })
          .from(leads)
          .where(eq(leads.id, cliente.leadId))
          .limit(1)
      )[0] ?? null)
    : null;

  return NextResponse.json({ ok: true, client: cliente, contacts: contatos, lead });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasClientes();
  const { id } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }
  const [atual] = await db
    .select({ country: clients.country })
    .from(clients)
    .where(eq(clients.id, id))
    .limit(1);
  if (!atual) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });

  const lido = lerCamposCliente(body, { parcial: true, countryAtual: atual.country });
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });
  const [cliente] = await db
    .update(clients)
    .set({ ...lido.campos, updatedAt: new Date() })
    .where(eq(clients.id, id))
    .returning();
  return NextResponse.json({ ok: true, client: cliente });
}

/** Apaga o cliente e os contatos. O lead de origem continua no radar. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasClientes();
  const { id } = await ctx.params;
  const [removido] = await db.delete(clients).where(eq(clients.id, id)).returning({ id: clients.id });
  if (!removido) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
