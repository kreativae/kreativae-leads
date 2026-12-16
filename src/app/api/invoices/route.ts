/* Kreativ.ae - Digital Agency — Lista e emissão de faturas. */
import { NextResponse } from "next/server";
import { and, desc, eq, ilike, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { clients, invoices } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasFaturas } from "@/lib/garantir-colunas";
import { ErroFatura, INVOICE_STATUSES, emitirFatura } from "@/lib/invoices-db";

export const dynamic = "force-dynamic";

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasFaturas();
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const q = url.searchParams.get("q")?.trim().slice(0, 80);
  const quoteId = url.searchParams.get("quoteId");
  const filtros: SQL[] = [];
  // Arquivadas só aparecem quando pedidas (?arquivadas=1).
  filtros.push(url.searchParams.get("arquivadas") === "1" ? isNotNull(invoices.archivedAt) : isNull(invoices.archivedAt));
  if (status && (INVOICE_STATUSES as readonly string[]).includes(status)) filtros.push(eq(invoices.status, status));
  if (quoteId && RE_UUID.test(quoteId)) filtros.push(eq(invoices.quoteId, quoteId));
  if (q) {
    const like = `%${q}%`;
    filtros.push(or(ilike(invoices.code, like), ilike(clients.name, like), ilike(clients.legalName, like))!);
  }
  const linhas = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      code: invoices.code,
      status: invoices.status,
      currency: invoices.currency,
      totalCents: invoices.totalCents,
      issuedOn: invoices.issuedOn,
      dueOn: invoices.dueOn,
      quoteId: invoices.quoteId,
      clientId: invoices.clientId,
      clientName: clients.name,
      archivedAt: invoices.archivedAt,
    })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(filtros.length ? and(...filtros) : undefined)
    .orderBy(desc(invoices.number))
    .limit(300);
  return NextResponse.json({ ok: true, invoices: linhas });
}

/** { quoteId, issuedOn, dueOn? } */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasFaturas();
  let body: { quoteId?: unknown; issuedOn?: unknown; dueOn?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  if (typeof body.quoteId !== "string" || !RE_UUID.test(body.quoteId))
    return NextResponse.json({ ok: false, error: "Escolha o orçamento." }, { status: 400 });
  if (typeof body.issuedOn !== "string" || !RE_DATA.test(body.issuedOn) || Number.isNaN(Date.parse(body.issuedOn)))
    return NextResponse.json({ ok: false, error: "Data de emissão inválida." }, { status: 400 });
  let dueOn: string | null = null;
  if (typeof body.dueOn === "string" && body.dueOn) {
    if (!RE_DATA.test(body.dueOn) || Number.isNaN(Date.parse(body.dueOn)))
      return NextResponse.json({ ok: false, error: "Vencimento inválido." }, { status: 400 });
    if (body.dueOn < body.issuedOn)
      return NextResponse.json({ ok: false, error: "O vencimento não pode ser antes da emissão." }, { status: 400 });
    dueOn = body.dueOn;
  }
  try {
    const inv = await emitirFatura({ quoteId: body.quoteId, issuedOn: body.issuedOn, dueOn, userId: auth.user.id });
    return NextResponse.json({ ok: true, invoice: inv });
  } catch (err) {
    if (err instanceof ErroFatura) return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
    throw err;
  }
}
