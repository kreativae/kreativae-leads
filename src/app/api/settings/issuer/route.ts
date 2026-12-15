/* Kreativ.ae - Digital Agency — Dados de faturação de quem emite (Ajustes). */
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/settings-db";
import { lerEmissor } from "@/lib/emissor";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  return NextResponse.json({ ok: true, emissor: lerEmissor(await getSetting("issuer_profile")) });
}

export async function PUT(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }
  // lerEmissor só guarda os campos conhecidos, como texto e com limite de tamanho.
  const e = lerEmissor(JSON.stringify(body));
  const iban = e.iban.replace(/\s+/g, "").toUpperCase();
  if (iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) {
    return NextResponse.json({ ok: false, error: "IBAN inválido: confira as letras do país e os números." }, { status: 400 });
  }
  const prefixo = e.prefixoFatura.trim();
  if (prefixo && !/^[A-Za-z0-9 ./-]{1,12}$/.test(prefixo))
    return NextResponse.json({ ok: false, error: "Prefixo da fatura: use só letras, números, espaço, ponto, barra ou hífen." }, { status: 400 });
  const limpo = { ...e, iban, bic: e.bic.trim().toUpperCase(), assinatura: e.assinatura.trim(), prefixoFatura: prefixo };
  await setSetting("issuer_profile", JSON.stringify(limpo));
  return NextResponse.json({ ok: true, emissor: limpo });
}
