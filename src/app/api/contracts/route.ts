import { NextResponse } from "next/server";
import { and, asc, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { clientContacts, clients, contracts, quotes } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { CONTRACT_STATUSES, hojeIso, numeroContrato, variaveisIniciais } from "@/lib/contracts";
import { criarContrato, modeloPadrao } from "@/lib/contracts-db";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

/** Lista: ?status=, ?clientId=, ?quoteId=, ?q= (título, cliente ou número). */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const sp = new URL(req.url).searchParams;
  const filtros: SQL[] = [];
  const status = sp.get("status");
  if (status && (CONTRACT_STATUSES as readonly string[]).includes(status)) filtros.push(eq(contracts.status, status));
  const clientId = sp.get("clientId");
  if (clientId) filtros.push(eq(contracts.clientId, clientId));
  const quoteId = sp.get("quoteId");
  if (quoteId) filtros.push(eq(contracts.quoteId, quoteId));
  const q = (sp.get("q") ?? "").trim();
  if (q.length >= 2) {
    const n = Number(q.replace(/\D+/g, ""));
    filtros.push(
      or(ilike(contracts.title, `%${q}%`), ilike(clients.name, `%${q}%`), ...(n > 0 ? [eq(contracts.number, n)] : []))!,
    );
  }
  const rows = await db
    .select({
      id: contracts.id,
      number: contracts.number,
      title: contracts.title,
      status: contracts.status,
      currency: contracts.currency,
      variables: contracts.variables,
      sentAt: contracts.sentAt,
      viewedAt: contracts.viewedAt,
      acceptedAt: contracts.acceptedAt,
      signedAt: contracts.signedAt,
      createdAt: contracts.createdAt,
      clientId: contracts.clientId,
      clientName: clients.name,
      quoteId: contracts.quoteId,
    })
    .from(contracts)
    .innerJoin(clients, eq(clients.id, contracts.clientId))
    .where(filtros.length ? and(...filtros) : undefined)
    .orderBy(desc(contracts.number))
    .limit(500);
  return NextResponse.json({
    ok: true,
    contracts: rows.map(({ variables, ...r }) => ({
      ...r,
      valueCents: Number((variables as Record<string, string>).valor_total) || 0,
    })),
  });
}

/**
 * { clientId, quoteId? } — cria o rascunho a partir do modelo, já com os
 * dados do cadastro do cliente e, se vier de um orçamento, o valor dele.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  let body: { clientId?: unknown; quoteId?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }

  let orcamento: typeof quotes.$inferSelect | null = null;
  if (typeof body.quoteId === "string" && body.quoteId) {
    [orcamento] = await db.select().from(quotes).where(eq(quotes.id, body.quoteId)).limit(1);
    if (!orcamento) return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  }
  const clientId = orcamento?.clientId ?? (typeof body.clientId === "string" ? body.clientId : "");
  if (!clientId) return NextResponse.json({ ok: false, error: "Escolha o cliente." }, { status: 400 });
  const [cliente] = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!cliente) return NextResponse.json({ ok: false, error: "Cliente não encontrado." }, { status: 404 });
  const [contato] = await db
    .select()
    .from(clientContacts)
    .where(eq(clientContacts.clientId, clientId))
    .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.createdAt))
    .limit(1);

  const modelo = await modeloPadrao();
  const c = await criarContrato({
    clientId,
    quoteId: orcamento?.id ?? null,
    templateId: modelo.id,
    title: orcamento?.title ?? `${modelo.name} — ${cliente.name}`,
    currency: orcamento?.currency ?? (cliente.country === "PT" ? "EUR" : "BRL"),
    body: modelo.body,
    variables: variaveisIniciais({
      cliente,
      representante: contato?.name ?? null,
      valorCentavos: orcamento && orcamento.totalOneTimeCents > 0 ? orcamento.totalOneTimeCents : null,
      hoje: hojeIso(),
    }),
    createdBy: auth.user.id,
  });
  await logEvent({ source: "contracts", status: "ok", message: `${numeroContrato(c.number)} criado para ${cliente.name}` });
  return NextResponse.json({ ok: true, contract: c });
}
