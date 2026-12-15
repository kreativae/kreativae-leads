import { NextResponse } from "next/server";
import { db } from "@/db";
import { quotes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { carregarOrcamento } from "@/lib/quotes-db";
import { formatarMoeda, mensagemEnvio, numeroOrcamento, primeiroNome } from "@/lib/quotes";
import { getResendConfig } from "@/lib/settings-db";
import { sendEmail } from "@/lib/email";
import { linkPublicoOrcamento } from "@/lib/public-url";
import { logEvent } from "@/lib/system-log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * { channel: "email", to? } manda o link por e-mail (Resend).
 * { channel: "whatsapp" } devolve a mensagem + link wa.me pra abrir no
 * WhatsApp e já marca como enviado.
 * Rascunho vira "enviado"; enviado/decidido mantém o status.
 */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  await garantirTabelasOrcamentos();
  const { id } = await ctx.params;
  let body: { channel?: unknown; to?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* sem corpo */
  }
  const o = await carregarOrcamento({ id });
  if (!o || !o.client)
    return NextResponse.json({ ok: false, error: "Orçamento não encontrado." }, { status: 404 });
  const { quote: q, client: c, contact } = o;
  const link = linkPublicoOrcamento(req, q.publicToken);

  async function marcarEnviado() {
    if (q.status === "draft")
      await db.update(quotes).set({ status: "sent", sentAt: new Date(), updatedAt: new Date() }).where(eq(quotes.id, id));
    else if (!q.sentAt) await db.update(quotes).set({ sentAt: new Date() }).where(eq(quotes.id, id));
  }

  if (body.channel === "whatsapp") {
    const numero = contact?.whatsapp ?? c.whatsapp;
    if (!numero)
      return NextResponse.json(
        { ok: false, error: "Cliente sem WhatsApp cadastrado (nem no contato principal)." },
        { status: 400 },
      );
    const message = mensagemEnvio({
      nomeContato: contact?.name ?? null,
      titulo: q.title,
      numero: q.number,
      codigo: q.code,
      link,
      country: c.country,
    });
    await marcarEnviado();
    await logEvent({ source: "quotes", status: "ok", message: `${numeroOrcamento(q.number, q.code)} aberto no WhatsApp para ${c.name}` });
    return NextResponse.json({
      ok: true,
      message,
      waUrl: `https://wa.me/${numero}?text=${encodeURIComponent(message)}`,
    });
  }

  if (body.channel === "email") {
    const to =
      (typeof body.to === "string" && body.to.trim()) || contact?.email || c.billingEmail || c.email;
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to))
      return NextResponse.json({ ok: false, error: "Informe um e-mail válido para o envio." }, { status: 400 });
    const resend = await getResendConfig();
    if (!resend)
      return NextResponse.json(
        { ok: false, error: "E-mail não configurado (Resend em Configurações)." },
        { status: 400 },
      );
    const nome = primeiroNome(contact?.name ?? null);
    const ola = nome ? `Olá, ${esc(nome)}!` : "Olá!";
    const total =
      q.totalOneTimeCents > 0 ? formatarMoeda(q.totalOneTimeCents, q.currency) : null;
    const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a;line-height:1.55">
  <p>${ola}</p>
  <p>Segue ${c.country === "PT" ? "a proposta" : "o orçamento"} <strong>${esc(q.title)}</strong> (${numeroOrcamento(q.number, q.code)})${total ? `, no valor de <strong>${esc(total)}</strong>` : ""}.</p>
  <p style="margin:28px 0"><a href="${esc(link)}" style="background:#101206;color:#d1f64b;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Ver ${c.country === "PT" ? "proposta" : "orçamento"}</a></p>
  <p>Pelo link dá pra ver todos os detalhes, baixar em PDF e aprovar.</p>
  <p style="color:#666;font-size:13px">Kreativ.ae</p>
</div>`;
    const r = await sendEmail({
      apiKey: resend.apiKey,
      from: resend.from,
      to,
      subject: `${c.country === "PT" ? "Proposta" : "Orçamento"} ${numeroOrcamento(q.number, q.code)} — ${q.title}`,
      html,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error ?? "Falha no envio." }, { status: 502 });
    await marcarEnviado();
    await logEvent({ source: "quotes", status: "ok", message: `${numeroOrcamento(q.number, q.code)} enviado por e-mail para ${to}` });
    return NextResponse.json({ ok: true, to });
  }

  return NextResponse.json({ ok: false, error: "Canal inválido." }, { status: 400 });
}
