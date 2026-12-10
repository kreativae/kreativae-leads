import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { contracts } from "@/db/schema";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { numeroContrato, preencher, problemas } from "@/lib/contracts";
import { hashTexto } from "@/lib/contracts-db";
import { cpfValido } from "@/lib/clients";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

/**
 * Rota pública: o cliente dá o aceite pelo link com nome, CPF e o "li e
 * concordo". Grava o texto exato aceito, o hash dele, data, IP e navegador.
 */
export async function POST(req: Request, ctx: Ctx) {
  const ip = clientIp(req);
  const espera = rateLimit(`contract-accept:${ip}`, 10, 600);
  if (espera)
    return NextResponse.json({ ok: false, error: "Muitas tentativas. Tente de novo em alguns minutos." }, { status: 429 });
  await garantirTabelasContratos();
  const { token } = await ctx.params;
  let body: { name?: unknown; document?: unknown; agree?: unknown; hash?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  const doc = typeof body.document === "string" ? body.document.replace(/\D/g, "") : "";
  if (name.split(" ").length < 2) return NextResponse.json({ ok: false, error: "Informe seu nome completo." }, { status: 400 });
  if (!cpfValido(doc)) return NextResponse.json({ ok: false, error: "CPF inválido." }, { status: 400 });
  if (body.agree !== true)
    return NextResponse.json({ ok: false, error: "Marque que leu e concorda com o contrato." }, { status: 400 });

  const [k] = await db.select().from(contracts).where(eq(contracts.publicToken, token)).limit(1);
  if (!k || k.status === "draft")
    return NextResponse.json({ ok: false, error: "Contrato não encontrado." }, { status: 404 });
  if (k.status !== "sent")
    return NextResponse.json({ ok: false, error: "Este contrato não está mais aberto para aceite." }, { status: 409 });
  if (problemas(k.variables, k.body).length)
    return NextResponse.json({ ok: false, error: "Contrato incompleto — fale com a gente." }, { status: 409 });

  const texto = preencher(k.body, k.variables, k.currency);
  const hash = hashTexto(texto, k.variables);
  // A página manda o hash do texto que mostrou; se mudou no meio, recarrega.
  if (typeof body.hash === "string" && body.hash !== hash)
    return NextResponse.json(
      { ok: false, error: "O contrato foi atualizado enquanto você lia. Recarregue a página e confira de novo." },
      { status: 409 },
    );

  const [ok] = await db
    .update(contracts)
    .set({
      status: "accepted",
      acceptedAt: new Date(),
      acceptedName: name,
      acceptedDocument: doc,
      acceptedIp: ip,
      acceptedUserAgent: (req.headers.get("user-agent") ?? "").slice(0, 400),
      acceptedText: texto,
      acceptedHash: hash,
      updatedAt: new Date(),
    })
    .where(and(eq(contracts.id, k.id), eq(contracts.status, "sent"), eq(contracts.body, k.body)))
    .returning({ id: contracts.id });
  if (!ok)
    return NextResponse.json(
      { ok: false, error: "O contrato mudou ou já foi respondido. Recarregue a página." },
      { status: 409 },
    );

  await logEvent({ source: "contracts", status: "ok", message: `${numeroContrato(k.number)} ACEITO pelo link (${name})` });
  return NextResponse.json({ ok: true });
}
