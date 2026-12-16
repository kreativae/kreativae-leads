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
 * Cria em produção as tabelas de clientes (migração 0013_clientes) se ela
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

/** Tabelas de orçamentos (migração 0014_orcamentos) — mesmo esquema de cima. */
let prontoOrcamentos: Promise<void> | null = null;

/** Kreativ.ae - Digital Agency — Coluna do número personalizado/aleatório (migração 0018). */
async function garantirCodigoOrcamento(): Promise<void> {
  await db.execute(sql`alter table "quotes" add column if not exists "code" text`);
  await db.execute(sql`create unique index if not exists "quotes_code_key" on "quotes" ("code")`);
  // IVA e itens inclusos (migração 0019).
  await db.execute(sql`alter table "quotes" add column if not exists "vat_rate" integer default 0 not null`);
  await db.execute(sql`alter table "quote_items" add column if not exists "included" boolean default false not null`);
  // Contato do Destinatário (migração 0020).
  await db.execute(sql`alter table "quotes" add column if not exists "contact_name" text`);
  await db.execute(sql`alter table "quotes" add column if not exists "contact_phone" text`);
}

export function garantirTabelasOrcamentos(): Promise<void> {
  prontoOrcamentos ??= (async () => {
    await garantirTabelasClientes();
    const { rows } = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_name in ('quotes', 'quote_items')
    `);
    if (rows.length === 2) {
      await garantirCodigoOrcamento();
      return;
    }
    await db.execute(sql`
      create table if not exists "quotes" (
        "id" uuid primary key default gen_random_uuid() not null,
        "number" integer not null,
        "client_id" uuid not null references "clients"("id") on delete restrict,
        "title" text not null,
        "status" text default 'draft' not null,
        "currency" text default 'BRL' not null,
        "valid_until" date,
        "discount_type" text default 'none' not null,
        "discount_value" integer default 0 not null,
        "intro" text,
        "payment_terms" text,
        "delivery_terms" text,
        "notes" text,
        "total_one_time_cents" integer default 0 not null,
        "total_monthly_cents" integer default 0 not null,
        "total_yearly_cents" integer default 0 not null,
        "public_token" text not null,
        "sent_at" timestamp with time zone,
        "viewed_at" timestamp with time zone,
        "decided_at" timestamp with time zone,
        "decision_name" text,
        "decision_note" text,
        "created_by" uuid references "users"("id") on delete set null,
        "created_at" timestamp with time zone default now() not null,
        "updated_at" timestamp with time zone default now() not null
      )
    `);
    await db.execute(sql`create unique index if not exists "quotes_number_key" on "quotes" ("number")`);
    await db.execute(
      sql`create unique index if not exists "quotes_public_token_key" on "quotes" ("public_token")`,
    );
    await db.execute(sql`
      create table if not exists "quote_items" (
        "id" uuid primary key default gen_random_uuid() not null,
        "quote_id" uuid not null references "quotes"("id") on delete cascade,
        "position" integer default 0 not null,
        "description" text not null,
        "details" text,
        "quantity" double precision default 1 not null,
        "unit_price_cents" integer default 0 not null,
        "billing" text default 'one_time' not null
      )
    `);
    await garantirCodigoOrcamento();
  })().catch((err) => {
    prontoOrcamentos = null;
    throw err;
  });
  return prontoOrcamentos;
}

/** Tabela da agenda (migração 0015_agenda) — mesmo esquema de cima. */
let prontoAgenda: Promise<void> | null = null;

export function garantirTabelaAgenda(): Promise<void> {
  prontoAgenda ??= (async () => {
    await garantirTabelasOrcamentos();
    await db.execute(sql`
      create table if not exists "appointments" (
        "id" uuid primary key default gen_random_uuid() not null,
        "title" text not null,
        "kind" text default 'meeting' not null,
        "status" text default 'scheduled' not null,
        "starts_at" timestamp with time zone not null,
        "ends_at" timestamp with time zone not null,
        "location" text,
        "meeting_url" text,
        "notes" text,
        "client_id" uuid references "clients"("id") on delete set null,
        "lead_id" uuid references "leads"("id") on delete set null,
        "quote_id" uuid references "quotes"("id") on delete set null,
        "reminded_at" timestamp with time zone,
        "created_by" uuid references "users"("id") on delete set null,
        "created_at" timestamp with time zone default now() not null,
        "updated_at" timestamp with time zone default now() not null
      )
    `);
    await db.execute(
      sql`create index if not exists "appointments_starts_at_idx" on "appointments" ("starts_at")`,
    );
  })().catch((err) => {
    prontoAgenda = null;
    throw err;
  });
  return prontoAgenda;
}

/** Tabelas de contratos (migração 0016_contratos) — mesmo esquema de cima. */
let prontoContratos: Promise<void> | null = null;

export function garantirTabelasContratos(): Promise<void> {
  prontoContratos ??= (async () => {
    await garantirTabelasOrcamentos();
    await db.execute(sql`
      create table if not exists "contract_templates" (
        "id" uuid primary key default gen_random_uuid() not null,
        "name" text not null,
        "body" text not null,
        "created_at" timestamp with time zone default now() not null,
        "updated_at" timestamp with time zone default now() not null
      )
    `);
    await db.execute(sql`
      create table if not exists "contracts" (
        "id" uuid primary key default gen_random_uuid() not null,
        "number" integer not null,
        "client_id" uuid not null references "clients"("id") on delete restrict,
        "quote_id" uuid references "quotes"("id") on delete set null,
        "template_id" uuid references "contract_templates"("id") on delete set null,
        "title" text not null,
        "status" text default 'draft' not null,
        "currency" text default 'BRL' not null,
        "body" text not null,
        "variables" jsonb default '{}'::jsonb not null,
        "public_token" text not null,
        "sent_at" timestamp with time zone,
        "viewed_at" timestamp with time zone,
        "accepted_at" timestamp with time zone,
        "accepted_name" text,
        "accepted_document" text,
        "accepted_ip" text,
        "accepted_user_agent" text,
        "accepted_text" text,
        "accepted_hash" text,
        "signed_at" timestamp with time zone,
        "signed_file_url" text,
        "signed_note" text,
        "created_by" uuid references "users"("id") on delete set null,
        "created_at" timestamp with time zone default now() not null,
        "updated_at" timestamp with time zone default now() not null
      )
    `);
    await db.execute(sql`create unique index if not exists "contracts_number_key" on "contracts" ("number")`);
    await db.execute(
      sql`create unique index if not exists "contracts_public_token_key" on "contracts" ("public_token")`,
    );
    await db.execute(sql`create index if not exists "contracts_client_id_idx" on "contracts" ("client_id")`);
  })().catch((err) => {
    prontoContratos = null;
    throw err;
  });
  return prontoContratos;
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

let prontoFaturas: Promise<void> | null = null;

/** Kreativ.ae - Digital Agency — Tabela de faturas (ver migração 0017_faturas). */
export function garantirTabelasFaturas(): Promise<void> {
  prontoFaturas ??= (async () => {
    await garantirTabelasOrcamentos();
    await db.execute(sql`
      create table if not exists "invoices" (
        "id" uuid primary key default gen_random_uuid() not null,
        "number" integer not null,
        "code" text not null,
        "quote_id" uuid references "quotes"("id") on delete set null,
        "client_id" uuid not null references "clients"("id") on delete restrict,
        "status" text default 'issued' not null,
        "currency" text default 'BRL' not null,
        "total_cents" integer default 0 not null,
        "issued_on" date not null,
        "due_on" date,
        "snapshot" jsonb not null,
        "paid_at" timestamp with time zone,
        "cancelled_at" timestamp with time zone,
        "created_by" uuid references "users"("id") on delete set null,
        "created_at" timestamp with time zone default now() not null,
        "updated_at" timestamp with time zone default now() not null
      )
    `);
    await db.execute(sql`create unique index if not exists "invoices_number_key" on "invoices" ("number")`);
    await db.execute(sql`alter table "invoices" add column if not exists "archived_at" timestamp with time zone`);
  })().catch((err) => {
    prontoFaturas = null;
    throw err;
  });
  return prontoFaturas;
}
