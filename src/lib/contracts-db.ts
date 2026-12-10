import { createHash } from "crypto";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientContacts, clients, contracts, contractTemplates, quotes } from "@/db/schema";
import { MODELO_SITE } from "@/lib/contract-template";
import { preencher, textoPuro, type Variaveis } from "@/lib/contracts";
import { novoTokenPublico } from "@/lib/quotes-db";

/** O modelo em uso (o primeiro). Na primeira vez, cria a partir do texto em código. */
export async function modeloPadrao() {
  const [m] = await db.select().from(contractTemplates).orderBy(asc(contractTemplates.createdAt)).limit(1);
  if (m) return m;
  const [novo] = await db
    .insert(contractTemplates)
    .values({ name: "Desenvolvimento de site", body: MODELO_SITE })
    .returning();
  return novo;
}

/** Cria com o próximo número livre (mesma estratégia dos orçamentos). */
export async function criarContrato(campos: {
  clientId: string;
  quoteId: string | null;
  templateId: string | null;
  title: string;
  currency: string;
  body: string;
  variables: Variaveis;
  createdBy: string | null;
}) {
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    try {
      return await db.transaction(async (tx) => {
        const [{ prox }] = await tx
          .select({ prox: sql<number>`coalesce(max(${contracts.number}), 0) + 1` })
          .from(contracts);
        const [c] = await tx
          .insert(contracts)
          .values({ ...campos, number: Number(prox), publicToken: novoTokenPublico() })
          .returning();
        return c;
      });
    } catch (err) {
      const msg = err instanceof Error ? `${err.message} ${String((err as { cause?: unknown }).cause ?? "")}` : "";
      if (!msg.includes("contracts_number_key")) throw err;
    }
  }
  throw new Error("Não foi possível numerar o contrato.");
}

/** Contrato com cliente, contato principal e o orçamento ligado (se houver). */
export async function carregarContrato(where: { id: string } | { token: string }) {
  const [c] = await db
    .select()
    .from(contracts)
    .where("id" in where ? eq(contracts.id, where.id) : eq(contracts.publicToken, where.token))
    .limit(1);
  if (!c) return null;
  const [[cliente], [contato], [orcamento]] = await Promise.all([
    db.select().from(clients).where(eq(clients.id, c.clientId)).limit(1),
    db
      .select()
      .from(clientContacts)
      .where(eq(clientContacts.clientId, c.clientId))
      .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.createdAt))
      .limit(1),
    c.quoteId
      ? db
          .select({ id: quotes.id, number: quotes.number, title: quotes.title, status: quotes.status })
          .from(quotes)
          .where(eq(quotes.id, c.quoteId))
          .limit(1)
      : Promise.resolve([]),
  ]);
  return { contract: c, client: cliente ?? null, contact: contato ?? null, quote: orcamento ?? null };
}

export type ContratoCompleto = NonNullable<Awaited<ReturnType<typeof carregarContrato>>>;

/** Texto preenchido do jeito que o cliente vê agora (ou o aceito, se já aceitou). */
export function textoDoContrato(c: { body: string; variables: Variaveis; currency: string; acceptedText: string | null }) {
  return c.acceptedText ?? preencher(c.body, c.variables, c.currency);
}

export function hashTexto(texto: string, vars: Variaveis): string {
  return createHash("sha256").update(textoPuro(texto, vars), "utf8").digest("hex");
}
