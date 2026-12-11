import { NextResponse } from "next/server";
import {
  SETTING_KEYS,
  getSetting,
  maskSecret,
  setSetting,
  listWaAccounts,
  type SettingKey,
} from "@/lib/settings-db";
import { getAutomationSettings, getIgConfig, getResendConfig } from "@/lib/settings-db";
import { lerCustoPlaces } from "@/lib/places-cost";
import { lerCustoAnthropic } from "@/lib/anthropic-cost";
import { lerCustoSerper } from "@/lib/serper-cost";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SECRET_KEYS: SettingKey[] = [
  "google_places_key",
  "serper_api_key",
  "evolution_api_key",
  "ig_access_token",
  "resend_api_key",
  "anthropic_api_key",
  "anthropic_admin_api_key",
  "vercel_api_token",
];

const ENV_HINT: Partial<Record<SettingKey, string>> = {
  google_places_key: "GOOGLE_PLACES_API_KEY",
  serper_api_key: "SERPER_API_KEY",
  wa_verify_token: "WA_VERIFY_TOKEN",
  evolution_url: "EVOLUTION_URL",
  evolution_api_key: "EVOLUTION_API_KEY",
  ig_access_token: "IG_ACCESS_TOKEN",
  ig_user_id: "IG_USER_ID",
  resend_api_key: "RESEND_API_KEY",
  resend_from_email: "RESEND_FROM_EMAIL",
  anthropic_api_key: "ANTHROPIC_API_KEY",
  anthropic_admin_api_key: "ANTHROPIC_ADMIN_API_KEY",
  vercel_api_token: "VERCEL_API_TOKEN",
};

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const out: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) {
    const raw = await getSetting(key);
    const envKey = ENV_HINT[key];
    const envVal = envKey ? process.env[envKey] : undefined;
    const effective = (raw && raw.trim()) || (envVal && envVal.trim()) || null;
    out[key] = SECRET_KEYS.includes(key)
      ? { set: !!effective, masked: maskSecret(effective), fromEnv: !raw && !!envVal }
      : { value: raw ?? "", fromEnv: !raw && !!envVal };
  }
  const contasWa = await listWaAccounts();
  out.wa_configured = contasWa.some((c) => !!c.instanceName);
  out.wa_connected = contasWa.some((c) => c.connectionState === "open");
  out.ig_configured = !!(await getIgConfig());
  out.resend_configured = !!(await getResendConfig());
  out.places_cost = await lerCustoPlaces();
  out.anthropic_cost = await lerCustoAnthropic();
  out.serper_cost = await lerCustoSerper();
  // Valores efetivos (com os padrões já resolvidos) pra UI mostrar o texto
  // real do template mesmo antes de qualquer edição salva.
  out.automation_defaults = await getAutomationSettings();
  return NextResponse.json(out);
}

export async function PUT(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  for (const [key, raw] of Object.entries(body)) {
    if (!SETTING_KEYS.includes(key as SettingKey)) continue;
    if (typeof raw !== "string") continue;
    const v = raw.trim();
    // Empty or masked values keep the stored secret; explicit token deletes it.
    if (v === "__DELETE__") await setSetting(key as SettingKey, null);
    else if (v && !v.startsWith("••••")) await setSetting(key as SettingKey, v);
    else if (!SECRET_KEYS.includes(key as SettingKey))
      await setSetting(key as SettingKey, null);
  }
  return NextResponse.json({ ok: true });
}
