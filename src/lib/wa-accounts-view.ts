import { maskSecret, type WaAccount } from "@/lib/settings-db";

/** Conta como vai pro navegador: o token da instância só mascarado. */
export function semSegredo(a: WaAccount) {
  return {
    id: a.id,
    label: a.label,
    instanceName: a.instanceName,
    displayPhone: a.displayPhone,
    connectionState: a.connectionState,
    instanceTokenMasked: maskSecret(a.instanceToken),
  };
}

/** Nome de instância aceito pela Evolution: letras, números, - e _. */
export function nomeInstanciaValido(v: string): boolean {
  return /^[A-Za-z0-9_-]{2,64}$/.test(v);
}
