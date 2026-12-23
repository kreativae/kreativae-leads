/* Kreativ.ae - Digital Agency — Trilha de auditoria em folha, para o PDF. */
import { CONTRACT_STATUS_LABEL, CONTRATADA, numeroContrato, trilha, type ContractStatus, type DadosTrilha } from "@/lib/contracts";

export function horarioTrilha(em: string | Date, fuso: string, soData = false): string {
  return new Date(em).toLocaleString("pt-BR", {
    timeZone: fuso,
    dateStyle: "short",
    ...(soData ? {} : { timeStyle: "medium" }),
  });
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[185px_minmax(0,1fr)] gap-3 border-b border-black/[0.08] py-2">
      <span className="text-[#6b707a]">{rotulo}</span>
      <span className="break-words font-semibold">{children}</span>
    </div>
  );
}

export function TrilhaDocumento({
  k,
  geradoEm,
}: {
  k: DadosTrilha & {
    id: string;
    number: number;
    title: string;
    acceptedHash: string | null;
    variables: Record<string, string>;
  };
  geradoEm: string;
}) {
  const brasilia = (d: string | Date, so?: boolean) => horarioTrilha(d, "America/Sao_Paulo", so);
  return (
    <article className="doc-folha w-[642px] bg-white font-[family-name:var(--font-encode)] text-[12.5px] leading-[1.55] text-[#1a1c22]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a8f98]">{numeroContrato(k.number)}</p>
      <h1 className="mt-1 text-[22px] font-bold leading-tight">Trilha de auditoria</h1>
      <div className="mt-6 border-t border-black/[0.08]">
        <Dado rotulo="Contrato">{k.title}</Dado>
        <Dado rotulo="Contratante">{k.variables.contratante_nome || "não informado"}</Dado>
        <Dado rotulo="Contratada">{CONTRATADA}</Dado>
        <Dado rotulo="Situação">{CONTRACT_STATUS_LABEL[k.status as ContractStatus] ?? k.status}</Dado>
        <Dado rotulo="Identificador">{k.id}</Dado>
      </div>
      <h2 className="doc-evitar-quebra-depois mb-2 mt-8 text-[14px] font-bold">Registros</h2>
      {trilha(k).map((e) => (
        <div key={e.titulo} className="doc-evitar-quebra grid grid-cols-[185px_minmax(0,1fr)] gap-3 border-t border-black/[0.08] py-3">
          <div className="tabular-nums text-[#4a4e57]">
            <p>{brasilia(e.em, e.soData)}</p>
            {!e.soData && <p className="text-[11px] text-[#6b707a]">Lisboa: {horarioTrilha(e.em, "Europe/Lisbon")}</p>}
          </div>
          <div className="min-w-0">
            <p className="font-bold">{e.titulo}</p>
            {e.detalhes.map((d) => (
              <p key={d} className="break-words text-[#4a4e57]">
                {d}
              </p>
            ))}
          </div>
        </div>
      ))}
      <div className="doc-evitar-quebra mt-6 rounded-lg bg-[#f4f5f0] p-4">
        <p className="font-bold">Código de verificação do texto aceito (SHA-256)</p>
        <p className="mt-1 break-all font-mono text-[11px]">
          {k.acceptedHash ?? "Ainda não existe: é gerado quando o cliente dá o aceite."}
        </p>
      </div>
      <p className="mt-6 text-[11px] text-[#6b707a]">
        Horários de Brasília, salvo indicação. Emitido em {brasilia(geradoEm)}.
      </p>
    </article>
  );
}
