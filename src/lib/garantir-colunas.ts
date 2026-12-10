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
 * Cria em produção as tabelas de clientes (migração 0012_clientes) se ela
 * ainda não tiver rodado lá — quem toca clients/client_contacts chama isto.
 */
let prontoClientes: Promise<void> | null = null;

export function garantirTabelasClientes(): Promise<void> {
  prontoClientes ??= (async () => {
    const { rows } = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_name in ('clients', 'client_contacts')
    `);
    if (rows.length === 2) return;
    await db.execute(sql`
      create table if not exists "clients" (
        "id" uuid primary key default gen_random_uuid() not null,
        "lead_id" uuid references "leads"("id") on delete set null,
        "name" text not null,
        "legal_name" text,
        "doc_type" text,
        "document" text,
        "email" text,
        "billing_email" text,
        "phone" text,
        "whatsapp" text,
        "website" text,
        "instagram" text,
        "address" text,
        "neighborhood" text,
        "city" text,
        "state" text,
        "postcode" text,
        "country" text default 'BR' not null,
        "segment" text,
        "status" text default 'active' not null,
        "notes" text,
        "created_at" timestamp with time zone default now() not null,
        "updated_at" timestamp with time zone default now() not null
      )
    `);
    await db.execute(sql`
      create unique index if not exists "clients_lead_id_key" on "clients" ("lead_id")
    `);
    await db.execute(sql`
      create table if not exists "client_contacts" (
        "id" uuid primary key default gen_random_uuid() not null,
        "client_id" uuid not null references "clients"("id") on delete cascade,
        "name" text not null,
        "role" text,
        "email" text,
        "phone" text,
        "whatsapp" text,
        "is_primary" integer default 0 not null,
        "created_at" timestamp with time zone default now() not null
      )
    `);
  })().catch((err) => {
    prontoClientes = null;
    throw err;
  });
  return prontoClientes;
}
