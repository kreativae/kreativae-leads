import { NextResponse } from "next/server";
import { getEnvioWa, getWaAccount, updateWaAccount } from "@/lib/settings-db";
import {
  checkWaInstance,
  connectWaInstance,
  logoutWaInstance,
  setWaWebhook,
} from "@/lib/whatsapp";
import { urlWebhookWhatsapp } from "@/lib/wa-webhook-url";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function contaEEnvio(id: string) {
  const conta = await getWaAccount(id);
  if (!conta) return { error: "Conta não encontrada.", status: 404 } as const;
  const envio = await getEnvioWa(conta);
  if ("error" in envio) return { error: envio.error, status: 400 } as const;
  return { conta, envio } as const;
}

/**
 * Estado da conexão; se o celular não estiver conectado, já devolve o QR
 * code pra ler no WhatsApp (Aparelhos conectados → Conectar aparelho).
 */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const r = await contaEEnvio(id);
  if ("error" in r) return NextResponse.json({ ok: false, error: r.error }, { status: r.status });

  const st = await checkWaInstance(r.envio);
  if (!st.ok) return NextResponse.json({ ok: false, error: st.error }, { status: 502 });

  if (st.state !== r.conta.connectionState || (st.phone && !r.conta.displayPhone))
    await updateWaAccount(id, {
      connectionState: st.state,
      ...(st.phone && !r.conta.displayPhone ? { displayPhone: `+${st.phone}` } : {}),
    });

  if (st.state === "open")
    return NextResponse.json({ ok: true, state: st.state, phone: st.phone, profileName: st.profileName });

  const qr = await connectWaInstance(r.envio);
  if (!qr.ok) return NextResponse.json({ ok: false, error: qr.error }, { status: 502 });
  return NextResponse.json({
    ok: true,
    state: qr.state === "unknown" ? st.state : qr.state,
    qrBase64: qr.qrBase64,
    pairingCode: qr.pairingCode,
  });
}

/** { action: "logout" } desconecta o celular; { action: "webhook" } reaponta o webhook pra cá. */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const r = await contaEEnvio(id);
  if ("error" in r) return NextResponse.json({ ok: false, error: r.error }, { status: r.status });

  let body: { action?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* sem corpo */
  }

  if (body.action === "logout") {
    const out = await logoutWaInstance(r.envio);
    if (!out.ok) return NextResponse.json({ ok: false, error: out.error }, { status: 502 });
    await updateWaAccount(id, { connectionState: "close" });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "webhook") {
    const out = await setWaWebhook({ ...r.envio, webhookUrl: await urlWebhookWhatsapp(req) });
    return NextResponse.json(out, { status: out.ok ? 200 : 502 });
  }
  return NextResponse.json({ ok: false, error: "Ação inválida." }, { status: 400 });
}
