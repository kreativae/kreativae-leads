import { NextResponse } from "next/server";
import { db } from "@/db";
import { clientContacts, clients } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasClientes } from "@/lib/garantir-colunas";
import { lerCamposContato } from "@/lib/clients";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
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
  const [cliente] = await db
    .select({ country: clients.country })
    .from(clients)
    .where(eq(clients.id, id))
    .limit(1);
  if (!cliente) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });

  const lido = lerCamposContato(body, { parcial: false, country: cliente.country });
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });

  // Só um contato principal por cliente.
  if (lido.campos.isPrimary)
    await db.update(clientContacts).set({ isPrimary: 0 }).where(eq(clientContacts.clientId, id));
  const [contato] = await db
    .insert(clientContacts)
    .values({ ...lido.campos, name: lido.campos.name!, clientId: id })
    .returning();
  return NextResponse.json({ ok: true, contact: contato });
}
