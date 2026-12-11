import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { contracts } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { mensagemContrato, numeroContrato, problemas } from "@/lib/contracts";
import { carregarContrato } from "@/lib/contracts-db";
import { primeiroNome } from "@/lib/quotes";
import { getResendConfig } from "@/lib/settings-db";
import { sendEmail } from "@/lib/email";
import { linkPublicoContrato } from "@/lib/public-url";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * { channel: "email", to? } | { channel: "whatsapp" } | { channel: "link" }
 * Mesmo esquema do orçamento. Não envia com campo faltando. Rascunho vira
 * "enviado"; os outros status mantêm.
 */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasContratos();
  const { id } = await ctx.params;
  let body: { channel?: unknown; to?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* sem corpo */
  }
  const o = await carregarContrato({ id });
  if (!o || !o.client) return NextResponse.json({ ok: false, error: "Contrato não encontrado." }, { status: 404 });
  const { contract: k, client: c, contact } = o;
  if (k.status === "cancelled")
    return NextResponse.json({ ok: false, error: "Contrato cancelado." }, { status: 409 });
  const pendencias = problemas(k.variables, k.body);
  if (pendencias.length)
    return NextResponse.json({ ok: false, error: pendencias[0], problemas: pendencias }, { status: 400 });
  const link = linkPublicoContrato(req, k.publicToken);
  const rotulo = numeroContrato(k.number);

  async function marcarEnviado() {
    if (k.status === "draft")
      await db
        .update(contracts)
        .set({ status: "sent", sentAt: new Date(), updatedAt: new Date() })
        .where(and(eq(contracts.id, id), eq(contracts.status, "draft")));
    else await db.update(contracts).set({ sentAt: new Date() }).where(and(eq(contracts.id, id), isNull(contracts.sentAt)));
  }

  if (body.channel === "link") {
    await marcarEnviado();
    return NextResponse.json({ ok: true, link });
  }

  if (body.channel === "whatsapp") {
    const numero = contact?.whatsapp ?? c.whatsapp;
    if (!numero)
      return NextResponse.json({ ok: false, error: "Cliente sem WhatsApp cadastrado (nem no contato principal)." }, { status: 400 });
    const message = mensagemContrato({ nome: primeiroNome(contact?.name ?? null), numero: k.number, link });
    await marcarEnviado();
    await logEvent({ source: "contracts", status: "ok", message: `${rotulo} aberto no WhatsApp para ${c.name}` });
    return NextResponse.json({ ok: true, message, link, waUrl: `https://wa.me/${numero}?text=${encodeURIComponent(message)}` });
  }

  if (body.channel === "email") {
    const to = (typeof body.to === "string" && body.to.trim()) || contact?.email || c.billingEmail || c.email;
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to))
      return NextResponse.json({ ok: false, error: "Informe um e-mail válido para o envio." }, { status: 400 });
    const resend = await getResendConfig();
    if (!resend)
      return NextResponse.json({ ok: false, error: "E-mail não configurado (Resend em Configurações)." }, { status: 400 });
    const nome = primeiroNome(contact?.name ?? null);
    const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a;line-height:1.55">
  <p>${nome ? `Olá, ${esc(nome)}!` : "Olá!"}</p>
  <p>Segue o contrato <strong>${esc(k.title)}</strong> (${rotulo}) para leitura e aceite.</p>
  <p style="margin:28px 0"><a href="${esc(link)}" style="background:#101206;color:#d1f64b;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Ler o contrato</a></p>
  <p>Pelo link dá pra ler tudo, baixar em PDF e dar o aceite.</p>
  <p style="color:#666;font-size:13px">Kreativ.ae</p>
</div>`;
    const r = await sendEmail({ apiKey: resend.apiKey, from: resend.from, to, subject: `Contrato ${rotulo} — ${k.title}`, html });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error ?? "Falha no envio." }, { status: 502 });
    await marcarEnviado();
    await logEvent({ source: "contracts", status: "ok", message: `${rotulo} enviado por e-mail para ${to}` });
    return NextResponse.json({ ok: true, to });
  }

  return NextResponse.json({ ok: false, error: "Canal inválido." }, { status: 400 });
}
