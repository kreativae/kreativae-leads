import { NextResponse } from "next/server";
import {
  getWaAccount,
  updateWaAccount,
  deleteWaAccount,
  getEvolutionServer,
  type WaAccountInput,
} from "@/lib/settings-db";
import { setWaWebhook } from "@/lib/whatsapp";
import { urlWebhookWhatsapp } from "@/lib/wa-webhook-url";
import { requireUser } from "@/lib/auth";
import { nomeInstanciaValido, semSegredo } from "@/lib/wa-accounts-view";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;

  const atual = await getWaAccount(id);
  if (!atual)
    return NextResponse.json({ ok: false, error: "Conta não encontrada." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const patch: Partial<WaAccountInput> = {};
  if (typeof body.label === "string" && body.label.trim()) patch.label = body.label.trim();
  if (typeof body.instanceName === "string" && body.instanceName.trim()) {
    if (!nomeInstanciaValido(body.instanceName.trim()))
      return NextResponse.json(
        { ok: false, error: "Nome da instância: só letras, números, - e _ (2 a 64 caracteres)." },
        { status: 400 },
      );
    patch.instanceName = body.instanceName.trim();
  }
  // Token vazio ou mascarado (••••1234) mantém o salvo; null remove.
  if (body.instanceToken === null) patch.instanceToken = null;
  else if (
    typeof body.instanceToken === "string" &&
    body.instanceToken.trim() &&
    !body.instanceToken.startsWith("••••")
  )
    patch.instanceToken = body.instanceToken.trim();
  if (body.displayPhone === null || typeof body.displayPhone === "string")
    patch.displayPhone =
      typeof body.displayPhone === "string" && body.displayPhone.trim()
        ? body.displayPhone.trim()
        : null;

  // Trocou de instância: aponta o webhook da nova pra cá.
  const instancia = patch.instanceName ?? atual.instanceName;
  if (instancia && (patch.instanceName || patch.instanceToken !== undefined)) {
    const server = await getEvolutionServer();
    if (!server)
      return NextResponse.json(
        { ok: false, error: "Salve antes a URL e a API key da Evolution." },
        { status: 400 },
      );
    const token = patch.instanceToken !== undefined ? patch.instanceToken : atual.instanceToken;
    const r = await setWaWebhook({
      server: token ? { ...server, apiKey: token } : server,
      instance: instancia,
      webhookUrl: await urlWebhookWhatsapp(req),
    });
    if (!r.ok)
      return NextResponse.json(
        { ok: false, error: `Não consegui configurar o webhook da instância: ${r.error}` },
        { status: 502 },
      );
  }

  try {
    const conta = await updateWaAccount(id, patch);
    if (!conta)
      return NextResponse.json({ ok: false, error: "Conta não encontrada." }, { status: 404 });
    return NextResponse.json({ ok: true, account: semSegredo(conta) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const duplicada = msg.includes("wa_accounts_instance_name_key");
    return NextResponse.json(
      { ok: false, error: duplicada ? "Já existe uma conta com essa instância." : "Não foi possível salvar." },
      { status: duplicada ? 409 : 500 },
    );
  }
}

/** Remove só o cadastro daqui; a instância continua existindo na Evolution. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  await deleteWaAccount(id);
  return NextResponse.json({ ok: true });
}
