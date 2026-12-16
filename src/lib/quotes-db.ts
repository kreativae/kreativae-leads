import { randomBytes } from "crypto";
import { db } from "@/db";
import { clientContacts, clients, quoteItems, quotes } from "@/db/schema";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getSetting } from "@/lib/settings-db";
import { lerEmissor } from "@/lib/emissor";
import { calcularTotais, codigoAleatorio, type CamposOrcamento, type ItemEntrada } from "@/lib/quotes";

export function novoTokenPublico(): string {
  return randomBytes(18).toString("base64url");
}

function totaisDe(campos: CamposOrcamento, itens: ItemEntrada[]) {
  const t = calcularTotais(itens, { type: campos.discountType, value: campos.discountValue }, campos.vatRate);
  return {
    totalOneTimeCents: t.totalOneTimeCents,
    totalMonthlyCents: t.totalMonthlyCents,
    totalYearlyCents: t.totalYearlyCents,
  };
}

/**
 * Cria o orçamento com o próximo número livre. O número é max+1 dentro da
 * transação; se dois forem criados ao mesmo tempo, o índice único derruba
 * um deles e ele tenta de novo com o número seguinte.
 */
export async function criarOrcamento(
  campos: CamposOrcamento,
  itens: ItemEntrada[],
  userId: string | null,
) {
  // Numeração escolhida em Ajustes → Dados de faturação (padrão: aleatória 0XXX).
  const aleatoria = lerEmissor(await getSetting("issuer_profile")).numeracaoOrcamento === "aleatoria";
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    try {
      return await db.transaction(async (tx) => {
        const [{ prox }] = await tx
          .select({ prox: sql<number>`coalesce(max(${quotes.number}), 0) + 1` })
          .from(quotes);
        let code: string | null = null;
        if (aleatoria) {
          const usados = await tx
            .select({ code: quotes.code })
            .from(quotes)
            .where(sql`${quotes.code} ~ '^0[0-9]{3}$'`);
          code = codigoAleatorio(new Set(usados.map((u) => u.code!)));
        }
        const [q] = await tx
          .insert(quotes)
          .values({
            ...campos,
            ...totaisDe(campos, itens),
            number: Number(prox),
            code,
            publicToken: novoTokenPublico(),
            createdBy: userId,
          })
          .returning();
        await tx
          .insert(quoteItems)
          .values(itens.map((it, position) => ({ ...it, position, quoteId: q.id })));
        return q;
      });
    } catch (err) {
      const msg = err instanceof Error ? `${err.message} ${String((err as { cause?: unknown }).cause ?? "")}` : "";
      if (!msg.includes("quotes_number_key") && !msg.includes("quotes_code_key")) throw err;
    }
  }
  throw new Error("Não foi possível numerar o orçamento.");
}

/** Substitui cabeçalho e itens de um orçamento existente. */
export async function salvarOrcamento(id: string, campos: CamposOrcamento, itens: ItemEntrada[]) {
  return db.transaction(async (tx) => {
    const [q] = await tx
      .update(quotes)
      .set({ ...campos, ...totaisDe(campos, itens), updatedAt: new Date() })
      .where(eq(quotes.id, id))
      .returning();
    if (!q) return null;
    await tx.delete(quoteItems).where(eq(quoteItems.quoteId, id));
    await tx.insert(quoteItems).values(itens.map((it, position) => ({ ...it, position, quoteId: id })));
    return q;
  });
}

/** Orçamento completo: itens, cliente e o contato principal dele. */
export async function carregarOrcamento(where: { id: string } | { token: string }) {
  const [q] = await db
    .select()
    .from(quotes)
    .where("id" in where ? eq(quotes.id, where.id) : eq(quotes.publicToken, where.token))
    .limit(1);
  if (!q) return null;
  const [itens, [cliente], [contato]] = await Promise.all([
    db.select().from(quoteItems).where(eq(quoteItems.quoteId, q.id)).orderBy(asc(quoteItems.position)),
    db.select().from(clients).where(eq(clients.id, q.clientId)).limit(1),
    db
      .select()
      .from(clientContacts)
      .where(eq(clientContacts.clientId, q.clientId))
      .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.createdAt))
      .limit(1),
  ]);
  return { quote: q, items: itens, client: cliente ?? null, contact: contato ?? null };
}

export type OrcamentoCompleto = NonNullable<Awaited<ReturnType<typeof carregarOrcamento>>>;
