import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { normalizarSslMode } from "./connection-string";

/*
 * A conexão nasce no primeiro uso, não no import: o `next build` importa as
 * rotas pra coletar dados das páginas, e exigir DATABASE_URL ali fazia o
 * build de preview da Vercel (sem banco configurado) falhar inteiro. Em
 * runtime continua obrigatório — a primeira consulta sem a variável dá o
 * mesmo erro de antes.
 */

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

let instancia: NodePgDatabase | null = null;
let poolLocal: Pool | null = null;

export function getPool(): Pool {
  const existente = poolLocal ?? globalForDb.__arenaNextJsPostgresqlPool;
  if (existente) return (poolLocal = existente);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  poolLocal = new Pool({ connectionString: normalizarSslMode(databaseUrl) });
  // Em dev o hot reload reimporta o módulo; reaproveita o pool.
  if (process.env.NODE_ENV !== "production") globalForDb.__arenaNextJsPostgresqlPool = poolLocal;
  return poolLocal;
}

function getDb(): NodePgDatabase {
  instancia ??= drizzle(getPool());
  return instancia;
}

export const db = new Proxy({} as NodePgDatabase, {
  get(_alvo, prop) {
    const real = getDb();
    const valor = Reflect.get(real, prop, real);
    return typeof valor === "function" ? valor.bind(real) : valor;
  },
});
