/**
 * Na pg 8, sslmode=prefer|require|verify-ca já se comportam como
 * verify-full (conexão criptografada e certificado conferido), mas cada
 * conexão loga um "SECURITY WARNING" avisando que na pg 9 eles vão adotar a
 * semântica do libpq, mais fraca. Escrever verify-full explícito mantém o
 * comportamento de hoje, tira o aviso e já deixa pronto para a pg 9.
 *
 * Não mexe em URL sem sslmode, em disable/no-verify/verify-full, nem quando
 * uselibpqcompat estiver ligado (aí a semântica libpq foi pedida de propósito).
 */
const ALIASES = new Set(["prefer", "require", "verify-ca"]);

export function normalizarSslMode(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return connectionString; // formato que não é URL: deixa a pg decidir
  }
  const modo = url.searchParams.get("sslmode");
  if (!modo || !ALIASES.has(modo)) return connectionString;
  if (url.searchParams.get("uselibpqcompat") === "true") return connectionString;
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}
