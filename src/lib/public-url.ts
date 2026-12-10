/** Origem pública deste app (atrás do proxy da Vercel, vem nos headers). */
export function origemPublica(req: Request): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

export function linkPublicoOrcamento(req: Request, token: string): string {
  return `${origemPublica(req)}/p/${token}`;
}

export function linkPublicoContrato(req: Request, token: string): string {
  return `${origemPublica(req)}/c/${token}`;
}
