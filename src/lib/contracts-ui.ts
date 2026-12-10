/** Rótulos e cores dos status de contrato nas telas internas. */
export const CONTRACT_STATUS_UI: Record<string, { label: string; cls: string }> = {
  draft: { label: "Rascunho", cls: "border-white/10 text-zinc-400" },
  sent: { label: "Enviado", cls: "border-sky-400/30 bg-sky-400/[0.07] text-sky-300" },
  accepted: { label: "Aceito pelo link", cls: "border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-300" },
  signed: { label: "Assinado", cls: "border-volt/40 bg-volt/[0.08] text-volt" },
  cancelled: { label: "Cancelado", cls: "border-red-400/30 bg-red-400/[0.07] text-red-300" },
};
