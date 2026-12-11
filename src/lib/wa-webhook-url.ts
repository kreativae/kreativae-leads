import { randomBytes } from "crypto";
import { getEffectiveSetting, setSetting } from "@/lib/settings-db";

/** Origem pública deste app (atrás do proxy da Vercel, vem nos headers). */
export function origemPublica(req: Request): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

/**
 * URL que a Evolution chama a cada evento, com o token secreto na query —
 * é ele que autentica o webhook (a Evolution não assina o corpo). Gera e
 * salva um token na primeira vez.
 */
export async function urlWebhookWhatsapp(req: Request): Promise<string> {
  let token = await getEffectiveSetting("wa_verify_token", "WA_VERIFY_TOKEN");
  if (!token) {
    token = `kreativae-${randomBytes(18).toString("hex")}`;
    await setSetting("wa_verify_token", token);
  }
  return `${origemPublica(req)}/api/webhooks/whatsapp?token=${encodeURIComponent(token)}`;
}
