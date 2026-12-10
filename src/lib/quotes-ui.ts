/** Rótulos e cores de status compartilhados pelas telas internas. */
export const STATUS_UI: Record<string, { label: string; cls: string }> = {
  draft: { label: "Rascunho", cls: "border-white/10 text-zinc-400" },
  sent: { label: "Enviado", cls: "border-sky-400/30 bg-sky-400/[0.07] text-sky-300" },
  approved: { label: "Aprovado", cls: "border-volt/40 bg-volt/[0.08] text-volt" },
  rejected: { label: "Recusado", cls: "border-red-400/30 bg-red-400/[0.07] text-red-300" },
};
