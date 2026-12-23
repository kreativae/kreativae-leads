import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clientContacts, clients, contracts, quotes } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { numeroContrato, variaveisDoCliente } from "@/lib/contracts";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Kreativ.ae - Digital Agency
 * { clientId } — traz os dados do cadastro para o contrato e liga o contrato a
 * esse cliente (é para ele que o link vai). Só em rascunho: depois de enviado,
 * o link já está com outra pessoa.
 */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const { id } = await ctx.params;
  let body: { clientId?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const clientId = typeof body.clientId === "string" ? body.clientId : "";
  const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (!uuid.test(clientId)) return NextResponse.json({ ok: false, error: "Escolha o cliente." }, { status: 400 });

  const [atual] = await db.select().from(contracts).where(eq(contracts.id, id)).limit(1);
  if (!atual) return NextResponse.json({ ok: false, error: "Contrato não encontrado." }, { status: 404 });
  const [cliente] = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!cliente) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });
  const [contato] = await db
    .select()
    .from(clientContacts)
    .where(eq(clientContacts.clientId, clientId))
    .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.createdAt))
    .limit(1);

  // Orçamento de outro cliente não fica preso a este contrato.
  let quoteId = atual.quoteId;
  if (quoteId) {
    const [q] = await db.select({ clientId: quotes.clientId }).from(quotes).where(eq(quotes.id, quoteId)).limit(1);
    if (q?.clientId !== clientId) quoteId = null;
  }

  const [c] = await db
    .update(contracts)
    .set({
      clientId,
      quoteId,
      variables: { ...atual.variables, ...variaveisDoCliente(cliente, contato?.name ?? null) },
      updatedAt: new Date(),
    })
    .where(and(eq(contracts.id, id), eq(contracts.status, "draft")))
    .returning({ number: contracts.number });
  if (!c)
    return NextResponse.json({ ok: false, error: "Só dá para trocar o cliente enquanto é rascunho." }, { status: 409 });
  await logEvent({ source: "contracts", status: "ok", message: `${numeroContrato(c.number)}: dados de ${cliente.name} importados` });
  return NextResponse.json({ ok: true, name: cliente.name, quoteRemoved: !!atual.quoteId && !quoteId });
}
