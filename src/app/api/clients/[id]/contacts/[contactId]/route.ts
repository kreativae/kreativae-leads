import { NextResponse } from "next/server";
import { db } from "@/db";
import { clientContacts, clients } from "@/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasClientes } from "@/lib/garantir-colunas";
import { lerCamposContato } from "@/lib/clients";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; contactId: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasClientes();
  const { id, contactId } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }
  const [cliente] = await db
    .select({ country: clients.country })
    .from(clients)
    .where(eq(clients.id, id))
    .limit(1);
  if (!cliente) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });

  const lido = lerCamposContato(body, { parcial: true, country: cliente.country });
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });
  if (lido.campos.isPrimary)
    await db
      .update(clientContacts)
      .set({ isPrimary: 0 })
      .where(and(eq(clientContacts.clientId, id), ne(clientContacts.id, contactId)));
  const [contato] = await db
    .update(clientContacts)
    .set(lido.campos)
    .where(and(eq(clientContacts.id, contactId), eq(clientContacts.clientId, id)))
    .returning();
  if (!contato) return NextResponse.json({ ok: false, error: "Contato não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true, contact: contato });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasClientes();
  const { id, contactId } = await ctx.params;
  await db
    .delete(clientContacts)
    .where(and(eq(clientContacts.id, contactId), eq(clientContacts.clientId, id)));
  return NextResponse.json({ ok: true });
}
