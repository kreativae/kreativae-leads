import { NextResponse } from "next/server";
import { db } from "@/db";
import { clientContacts, clients, leads } from "@/db/schema";
import { and, asc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasClientes } from "@/lib/garantir-colunas";
import { clienteDoLead, lerCamposCliente } from "@/lib/clients";
import { digitsOnly } from "@/lib/phone";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

/** Lista com busca (?q=), filtro (?status=) ou o cliente de um lead (?leadId=). */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasClientes();
  const sp = new URL(req.url).searchParams;

  const filtros: SQL[] = [];
  const leadId = sp.get("leadId");
  if (leadId) filtros.push(eq(clients.leadId, leadId));
  const status = sp.get("status");
  if (status === "active" || status === "inactive") filtros.push(eq(clients.status, status));
  const q = (sp.get("q") ?? "").trim();
  if (q.length >= 2) {
    const like = `%${q}%`;
    const dig = digitsOnly(q);
    filtros.push(
      or(
        ilike(clients.name, like),
        ilike(clients.legalName, like),
        ilike(clients.email, like),
        ilike(clients.city, like),
        ilike(clients.segment, like),
        ...(dig.length >= 4
          ? [ilike(clients.document, `%${dig}%`), ilike(clients.whatsapp, `%${dig}%`), ilike(clients.phone, `%${dig}%`)]
          : []),
      )!,
    );
  }

  const rows = await db
    .select({
      client: clients,
      // Colunas qualificadas à mão: interpolado, o drizzle escreve só "id", que
      // dentro da subconsulta resolveria para client_contacts.id.
      contactCount: sql<number>`(select count(*)::int from "client_contacts" cc where cc."client_id" = "clients"."id")`,
    })
    .from(clients)
    .where(filtros.length ? and(...filtros) : undefined)
    .orderBy(asc(sql`lower(${clients.name})`))
    .limit(500);

  return NextResponse.json({
    clients: rows.map((r) => ({ ...r.client, contactCount: r.contactCount })),
  });
}

/**
 * Cria um cliente. Com { fromLeadId } copia os dados do lead, cria o
 * responsável dele como contato principal e marca o lead como ganho.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasClientes();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  if (typeof body.fromLeadId === "string" && body.fromLeadId) {
    const [lead] = await db.select().from(leads).where(eq(leads.id, body.fromLeadId)).limit(1);
    if (!lead) return NextResponse.json({ ok: false, error: "Lead não encontrado." }, { status: 404 });

    const [existente] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(eq(clients.leadId, lead.id))
      .limit(1);
    if (existente)
      return NextResponse.json(
        { ok: false, error: "Este lead já é cliente.", clientId: existente.id },
        { status: 409 },
      );

    const [cliente] = await db
      .insert(clients)
      .values({ ...clienteDoLead(lead), leadId: lead.id })
      .returning();
    if (lead.ownerName)
      await db.insert(clientContacts).values({
        clientId: cliente.id,
        name: lead.ownerName,
        role: "Responsável",
        email: lead.email,
        phone: lead.phone,
        whatsapp: lead.whatsapp,
        isPrimary: 1,
      });
    if (lead.status !== "won")
      await db.update(leads).set({ status: "won", updatedAt: new Date() }).where(eq(leads.id, lead.id));
    await logEvent({
      source: "clients",
      status: "ok",
      message: `Lead virou cliente: ${lead.companyName}`,
      leadId: lead.id,
    });
    return NextResponse.json({ ok: true, client: cliente });
  }

  const lido = lerCamposCliente(body, { parcial: false });
  if (!lido.ok) return NextResponse.json({ ok: false, error: lido.error }, { status: 400 });
  const [cliente] = await db
    .insert(clients)
    .values({ ...lido.campos, name: lido.campos.name! })
    .returning();
  return NextResponse.json({ ok: true, client: cliente });
}
