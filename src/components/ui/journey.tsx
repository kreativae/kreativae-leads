/* Kreativ.ae - Digital Agency — Trilho da jornada: Lead → Contato → Proposta → Contrato → Cliente. */

const ETAPAS = ["Lead", "Contato", "Proposta", "Contrato", "Cliente"] as const;

/** Etapa (0–4) a partir do status do lead; -1 = descartado. */
export function etapaDoStatus(status: string, temCliente = false): number {
  if (status === "lost") return -1;
  if (status === "won" || temCliente) return 4;
  if (status === "negotiating") return 2;
  if (status === "contacted") return 1;
  return 0;
}

export function JourneyTrail({ etapa, compacto = false }: { etapa: number; compacto?: boolean }) {
  if (etapa < 0) {
    return (
      <div className="rounded-[10px] border border-white/[0.08] px-3 py-2 text-[12.5px] text-zinc-500">
        Descartado — fora da jornada. Mude a etapa para voltar.
      </div>
    );
  }
  return (
    <div aria-label={`Etapa: ${ETAPAS[etapa]}`}>
      <div className="flex items-center">
        {ETAPAS.map((e, i) => (
          <div key={e} className={`flex items-center ${i < ETAPAS.length - 1 ? "flex-1" : ""}`}>
            {i < etapa ? (
              <span className="h-3 w-3 shrink-0 rounded-full bg-white" />
            ) : i === etapa ? (
              <span className="h-4 w-4 shrink-0 rounded-full bg-[#d1f64b] shadow-[0_0_0_4px_color-mix(in_oklab,#d1f64b_28%,transparent),inset_0_0_0_2px_#0f100c]" />
            ) : (
              <span className="h-3 w-3 shrink-0 rounded-full border-2 border-white/[0.16]" />
            )}
            {i < ETAPAS.length - 1 && <span className={`h-[2px] flex-1 ${i < etapa ? "bg-white" : "bg-white/[0.1]"}`} />}
          </div>
        ))}
      </div>
      {!compacto && (
        <div className="mt-1.5 flex justify-between text-[11px] text-zinc-500">
          {ETAPAS.map((e, i) => (
            <span key={e} className={i === etapa ? "font-semibold text-white" : ""}>
              {e}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
