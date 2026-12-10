import { describe, expect, it } from "vitest";
import { normalizarSslMode } from "./connection-string";

describe("normalizarSslMode", () => {
  it("troca os apelidos por verify-full, mantendo o resto", () => {
    // Sem usuário/senha no texto: scanners de segredo tratam qualquer
    // postgres://usuario:senha@host como credencial vazada.
    const u = "postgresql://ep-x-pooler.example.test/neondb?sslmode=require&channel_binding=require";
    const r = normalizarSslMode(u);
    expect(r).toContain("sslmode=verify-full");
    expect(r).toContain("channel_binding=require");
    expect(r).toContain("ep-x-pooler.example.test/neondb");
    expect(normalizarSslMode("postgres://h/db?sslmode=prefer")).toContain("sslmode=verify-full");
    expect(normalizarSslMode("postgres://h/db?sslmode=verify-ca")).toContain("sslmode=verify-full");
  });
  it("não mexe no que não precisa", () => {
    for (const u of [
      "postgres://postgres@localhost:54329/kreativ",
      "postgres://h/db?sslmode=disable",
      "postgres://h/db?sslmode=no-verify",
      "postgres://h/db?sslmode=verify-full",
      "postgres://h/db?sslmode=require&uselibpqcompat=true",
      "host=localhost dbname=x",
    ])
      expect(normalizarSslMode(u)).toBe(u);
  });
});
