import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Cria em produção as colunas novas de "messages" (delivered_at, read_at)
 * se a migração 0011 ainda não tiver sido aplicada lá. Sem elas, qualquer
 * select/insert do drizzle em messages quebraria a tela de Conversas e o
 * webhook — então quem toca a tabela chama isto antes.
 *
 * Roda uma vez por instância (a promessa fica em memória) e só faz ALTER
 * quando falta coluna de verdade: checar antes evita pegar o lock exclusivo
 * da tabela à toa a cada cold start.
 */
let pronto: Promise<void> | null = null;

export function garantirColunasMensagens(): Promise<void> {
  pronto ??= (async () => {
    const { rows } = await db.execute<{ column_name: string }>(sql`
      select column_name from information_schema.columns
      where table_name = 'messages' and column_name in ('delivered_at', 'read_at')
    `);
    if (rows.length === 2) return;
    await db.execute(sql`
      alter table "messages"
        add column if not exists "delivered_at" timestamp with time zone,
        add column if not exists "read_at" timestamp with time zone
    `);
  })().catch((err) => {
    // Falhou (ex.: sem permissão de ALTER)? Deixa tentar de novo na próxima
    // chamada em vez de travar a instância num erro permanente.
    pronto = null;
    throw err;
  });
  return pronto;
}

/**
 * Mesmo esquema de cima para "wa_accounts" (migração 0012, troca da Meta
 * pela Evolution): cria as colunas da instância se faltarem e solta o NOT
 * NULL das colunas antigas da Meta, que o código não preenche mais. Não
 * apaga nada — a migração 0012 é quem remove as colunas antigas.
 */
let prontoWa: Promise<void> | null = null;

export function garantirColunasWaAccounts(): Promise<void> {
  prontoWa ??= (async () => {
    const { rows } = await db.execute<{ column_name: string }>(sql`
      select column_name from information_schema.columns
      where table_name = 'wa_accounts'
        and column_name in ('instance_name', 'instance_token', 'connection_state', 'phone_number_id', 'access_token')
    `);
    const tem = new Set(rows.map((r) => r.column_name));
    const novasOk = ["instance_name", "instance_token", "connection_state"].every((c) => tem.has(c));
    if (novasOk && !tem.has("phone_number_id") && !tem.has("access_token")) return;
    await db.execute(sql`
      alter table "wa_accounts"
        add column if not exists "instance_name" text,
        add column if not exists "instance_token" text,
        add column if not exists "connection_state" text
    `);
    await db.execute(sql`
      create unique index if not exists "wa_accounts_instance_name_key"
        on "wa_accounts" ("instance_name")
    `);
    if (tem.has("phone_number_id"))
      await db.execute(sql`alter table "wa_accounts" alter column "phone_number_id" drop not null`);
    if (tem.has("access_token"))
      await db.execute(sql`alter table "wa_accounts" alter column "access_token" drop not null`);
  })().catch((err) => {
    prontoWa = null;
    throw err;
  });
  return prontoWa;
}
