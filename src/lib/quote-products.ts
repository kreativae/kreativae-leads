/* Kreativ.ae - Digital Agency — Produtos prontos dos orçamentos: começa com os
   itens do modelo da empresa e aprende com cada orçamento salvo. */
import { db } from "@/db";
import { quoteProducts } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import type { ItemEntrada } from "@/lib/quotes";

/** Itens do modelo de orçamento da empresa (o primeiro com valor, os demais inclusos). */
export const PRODUTOS_INICIAIS: { description: string; details: string; included: boolean }[] = [
  { description: "SITE INSTITUCIONAL + ECOMMERCE", details: "Divulgue os seus principais serviços e produtos online", included: false },
  { description: "PLATAFORMA DE BLOG", details: "Comunique-se com seu público utilizando um blog responsivo", included: true },
  { description: "VIDEO TUTORIAL", details: "Vídeo com passo a passo de como fazer ajustes no seu próprio site", included: true },
  { description: "PLUGINS E FERRAMENTAS PRO", details: "Todas as ferramentas e plugins utilizados no projeto serão PRO", included: true },
  { description: "FRONT-END / BACK-END", details: "Entregamos a codificação e gestão completa do site", included: true },
  { description: "PROTEÇÃO SSL", details: "Protocolo de segurança para o site, plataforma e emails enviados", included: true },
  { description: "MANUTENÇÃO RECORRENTE", details: "Mantemos o seu site atualizado e com backups mensais", included: true },
];

/** Mesma descrição (sem diferença de maiúsculas e espaços) = mesmo produto. */
export function chaveProduto(descricao: string): string {
  return descricao.trim().replace(/\s+/g, " ").toLowerCase();
}

let pronto: Promise<void> | null = null;
export function garantirProdutos(): Promise<void> {
  pronto ??= (async () => {
    const { rows } = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from information_schema.tables where table_name = 'quote_products'`,
    );
    if (Number(rows[0]?.n) > 0) return;
    await db.execute(sql`
      create table if not exists "quote_products" (
        "id" uuid primary key default gen_random_uuid() not null,
        "key" text not null,
        "description" text not null,
        "details" text,
        "unit_price_cents" integer default 0 not null,
        "billing" text default 'one_time' not null,
        "included" boolean default false not null,
        "uses" integer default 0 not null,
        "last_used_at" timestamp with time zone default now() not null,
        "created_at" timestamp with time zone default now() not null
      )
    `);
    await db.execute(sql`create unique index if not exists "quote_products_key_key" on "quote_products" ("key")`);
    // Tabela nova: já começa com os itens do modelo.
    await db
      .insert(quoteProducts)
      .values(PRODUTOS_INICIAIS.map((p) => ({ ...p, key: chaveProduto(p.description) })))
      .onConflictDoNothing();
  })().catch((err) => {
    pronto = null;
    throw err;
  });
  return pronto;
}

export async function listarProdutos() {
  await garantirProdutos();
  return db
    .select()
    .from(quoteProducts)
    .orderBy(desc(quoteProducts.lastUsedAt), desc(quoteProducts.uses))
    .limit(60);
}

/** Guarda (ou atualiza) cada item do orçamento como produto pronto. Nunca derruba o salvamento. */
export async function registrarProdutos(itens: ItemEntrada[]): Promise<void> {
  try {
    await garantirProdutos();
    const vistos = new Set<string>();
    for (const it of itens) {
      const key = chaveProduto(it.description);
      if (!key || vistos.has(key)) continue;
      vistos.add(key);
      await db
        .insert(quoteProducts)
        .values({
          key,
          description: it.description.trim(),
          details: it.details,
          unitPriceCents: it.included ? 0 : it.unitPriceCents,
          billing: it.billing,
          included: it.included,
          uses: 1,
        })
        .onConflictDoUpdate({
          target: quoteProducts.key,
          set: {
            description: it.description.trim(),
            details: it.details,
            unitPriceCents: it.included ? 0 : it.unitPriceCents,
            billing: it.billing,
            included: it.included,
            uses: sql`${quoteProducts.uses} + 1`,
            lastUsedAt: new Date(),
          },
        });
    }
  } catch (err) {
    console.error("[produtos] não foi possível guardar os produtos do orçamento", err);
  }
}

export async function removerProduto(id: string): Promise<boolean> {
  await garantirProdutos();
  const r = await db.delete(quoteProducts).where(eq(quoteProducts.id, id)).returning({ id: quoteProducts.id });
  return r.length > 0;
}
