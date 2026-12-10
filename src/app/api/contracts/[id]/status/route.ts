import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { contracts } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { numeroContrato } from "@/lib/contracts";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * { action: "signed", signedAt?, signedFileUrl?, signedNote? } — assinado no
 *   gov.br (com ou sem aceite pelo link antes);
 * { action: "unsign" } — desfaz a marcação de assinado;
 * { action: "cancel" } — cancela (o link para de aceitar);
 * { action: "draft" } — enviado volta a rascunho (o link sai do ar).
 */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const { id } = await ctx.params;
  let body: { action?: unknown; signedAt?: unknown; signedFileUrl?: unknown; signedNote?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  const agora = new Date();
  let set: Partial<typeof contracts.$inferInsert>;
  let de: string[];

  if (body.action === "signed") {
    const url = typeof body.signedFileUrl === "string" ? body.signedFileUrl.trim() : "";
    if (url && !/^https:\/\//.test(url))
      return NextResponse.json({ ok: false, error: "Link do arquivo inválido." }, { status: 400 });
    const data =
      typeof body.signedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.signedAt)
        ? new Date(`${body.signedAt}T12:00:00-03:00`)
        : agora;
    set = {
      status: "signed",
      signedAt: data,
      signedFileUrl: url || null,
      signedNote: typeof body.signedNote === "string" ? body.signedNote.trim().slice(0, 1000) || null : null,
    };
    de = ["sent", "accepted", "signed"];
  } else if (body.action === "unsign") {
    // Volta para aceito se teve aceite pelo link; senão, para enviado.
    const [c] = await db.select({ acceptedAt: contracts.acceptedAt }).from(contracts).where(eq(contracts.id, id)).limit(1);
    set = { status: c?.acceptedAt ? "accepted" : "sent", signedAt: null, signedFileUrl: null, signedNote: null };
    de = ["signed"];
  } else if (body.action === "cancel") {
    set = { status: "cancelled" };
    de = ["draft", "sent", "accepted"];
  } else if (body.action === "draft") {
    set = { status: "draft" };
    de = ["sent"];
  } else {
    return NextResponse.json({ ok: false, error: "Ação inválida." }, { status: 400 });
  }

  const [c] = await db
    .update(contracts)
    .set({ ...set, updatedAt: agora })
    .where(and(eq(contracts.id, id), inArray(contracts.status, de)))
    .returning();
  if (!c) return NextResponse.json({ ok: false, error: "Não dá para fazer isso no status atual." }, { status: 409 });
  await logEvent({
    source: "contracts",
    status: "ok",
    message: `${numeroContrato(c.number)} → ${c.status}`,
  });
  return NextResponse.json({ ok: true, contract: c });
}
