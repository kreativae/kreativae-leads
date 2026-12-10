import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { contractTemplates } from "@/db/schema";
import { requireOwner, requireUser } from "@/lib/auth";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { MODELO_SITE } from "@/lib/contract-template";
import { CAMPOS, camposUsados } from "@/lib/contracts";
import { modeloPadrao } from "@/lib/contracts-db";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

const CONHECIDOS = new Set([...CAMPOS.map((c) => c.key), "parcela_assinatura", "parcela_layout", "parcela_entrega"]);

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const m = await modeloPadrao();
  return NextResponse.json({ ok: true, template: m, campos: CAMPOS, original: m.body === MODELO_SITE });
}

/**
 * { name, body } salva o modelo; { reset: true } volta ao texto original.
 * Vale só para contratos criados depois — os existentes têm cópia própria.
 */
export async function PUT(req: Request) {
  const auth = await requireOwner();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  let body: { name?: unknown; body?: unknown; reset?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const m = await modeloPadrao();
  const texto = body.reset === true ? MODELO_SITE : typeof body.body === "string" ? body.body.replace(/\r\n/g, "\n") : m.body;
  if (texto.trim().length < 50) return NextResponse.json({ ok: false, error: "O texto ficou vazio." }, { status: 400 });
  if (texto.length > 200_000) return NextResponse.json({ ok: false, error: "Texto grande demais." }, { status: 400 });
  const desconhecidos = [...camposUsados(texto)].filter((k) => !CONHECIDOS.has(k));
  if (desconhecidos.length)
    return NextResponse.json(
      { ok: false, error: `Campo desconhecido: ${desconhecidos.map((k) => `{{${k}}}`).join(", ")}.` },
      { status: 400 },
    );
  const nome = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 120) : m.name;
  const [salvo] = await db
    .update(contractTemplates)
    .set({ name: nome, body: texto, updatedAt: new Date() })
    .where(eq(contractTemplates.id, m.id))
    .returning();
  await logEvent({ source: "contracts", status: "ok", message: body.reset === true ? "Modelo de contrato restaurado" : "Modelo de contrato alterado" });
  return NextResponse.json({ ok: true, template: salvo, original: salvo.body === MODELO_SITE });
}
