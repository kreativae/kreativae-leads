import { NextResponse } from "next/server";
import { db } from "@/db";
import { clientContacts, clients, leads } from "@/db/schema";
import { asc, desc, eq, sql } from "drizzle-orm";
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
  // Orçamentos seguram o cliente (FK restrict): o histórico comercial não some junto.
  const temOrcamento = await db
    .execute<{ n: number }>(
      sql`select 1 as n from information_schema.tables where table_name = 'quotes' and exists (select 1 from "quotes" where "client_id" = ${id})`,
    )
    .catch(() => ({ rows: [] }));
  if (temOrcamento.rows.length)
    return NextResponse.json(
      { ok: false, error: "Este cliente tem orçamentos. Exclua-os ou marque o cliente como inativo." },
      { status: 409 },
    );
  const temContrato = await db
    .execute<{ n: number }>(
      sql`select 1 as n from information_schema.tables where table_name = 'contracts' and exists (select 1 from "contracts" where "client_id" = ${id})`,
    )
    .catch(() => ({ rows: [] }));
  if (temContrato.rows.length)
    return NextResponse.json(
      { ok: false, error: "Este cliente tem contratos. Marque o cliente como inativo em vez de excluir." },
      { status: 409 },
    );
  const [removido] = await db.delete(clients).where(eq(clients.id, id)).returning({ id: clients.id });
  if (!removido) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
