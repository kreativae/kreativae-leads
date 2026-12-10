import { NextResponse } from "next/server";
import { listWaAccounts, createWaAccount, getEvolutionServer } from "@/lib/settings-db";
import { nomeInstanciaValido, semSegredo } from "@/lib/wa-accounts-view";
import { createWaInstance, setWaWebhook } from "@/lib/whatsapp";
import { urlWebhookWhatsapp } from "@/lib/wa-webhook-url";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const contas = await listWaAccounts();
  return NextResponse.json({ accounts: contas.map(semSegredo) });
}

/**
 * Cadastra um número. `create: true` cria a instância na Evolution (já com o
 * webhook apontando pra cá); senão vincula uma instância que já existe lá e
 * reaponta o webhook dela.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const instanceName = typeof body.instanceName === "string" ? body.instanceName.trim() : "";
  let instanceToken =
    typeof body.instanceToken === "string" && body.instanceToken.trim()
      ? body.instanceToken.trim()
      : null;
  const displayPhone =
    typeof body.displayPhone === "string" && body.displayPhone.trim()
      ? body.displayPhone.trim()
      : null;
  const criar = body.create === true;

  if (!label)
    return NextResponse.json({ ok: false, error: "Dê um nome para a conta (ex.: Brasil)." }, { status: 400 });
  if (!nomeInstanciaValido(instanceName))
    return NextResponse.json(
      { ok: false, error: "Nome da instância: só letras, números, - e _ (2 a 64 caracteres)." },
      { status: 400 },
    );

  const server = await getEvolutionServer();
  if (!server)
    return NextResponse.json(
      { ok: false, error: "Salve antes a URL e a API key da Evolution." },
      { status: 400 },
    );

  const webhookUrl = await urlWebhookWhatsapp(req);
  if (criar) {
    const r = await createWaInstance({ server, instance: instanceName, webhookUrl });
    if (!r.ok)
      return NextResponse.json(
        { ok: false, error: `Evolution recusou criar a instância: ${r.error}` },
        { status: 502 },
      );
    instanceToken = instanceToken ?? r.instanceToken;
  } else {
    const r = await setWaWebhook({
      server: instanceToken ? { ...server, apiKey: instanceToken } : server,
      instance: instanceName,
      webhookUrl,
    });
    if (!r.ok)
      return NextResponse.json(
        { ok: false, error: `Não consegui configurar o webhook da instância: ${r.error}` },
        { status: 502 },
      );
  }

  try {
    const conta = await createWaAccount({ label, instanceName, instanceToken, displayPhone });
    return NextResponse.json({ ok: true, account: semSegredo(conta) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const duplicada = msg.includes("wa_accounts_instance_name_key");
    return NextResponse.json(
      {
        ok: false,
        error: duplicada ? "Já existe uma conta com essa instância." : "Não foi possível salvar a conta.",
      },
      { status: duplicada ? 409 : 500 },
    );
  }
}
