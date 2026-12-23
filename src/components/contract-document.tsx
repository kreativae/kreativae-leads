import { blocos, CONTRATADA, numeroContrato, type Bloco, type Trecho, type Variaveis } from "@/lib/contracts";

/**
 * O contrato como folha: mesma na página pública, na pré-visualização e no
 * PDF (impressão do navegador). Cores fixas — é um documento.
 */
export interface AceiteDoc {
  nome: string;
  cpf: string;
  em: string | Date;
  ip: string | null;
  hash: string | null;
}

export function cpfMascarado(cpf: string): string {
  const d = cpf.replace(/\D/g, "");
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : "***";
}

export function dataHora(d: string | Date): string {
  return new Date(d).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Linha({ trechos }: { trechos: Trecho[] }) {
  return (
    <>
      {trechos.map((t, i) =>
        t.faltando ? (
          <mark key={i} className="rounded bg-[#ffe58a] px-1 font-semibold text-[#6b4b00]">
            {t.texto.slice(1, -1)}
          </mark>
        ) : t.negrito ? (
          <strong key={i}>{t.texto}</strong>
        ) : (
          <span key={i}>{t.texto}</span>
        ),
      )}
    </>
  );
}

function Assinatura({ empresa, pessoa, aceite }: { empresa: string; pessoa?: string; aceite?: AceiteDoc | null }) {
  return (
    <div className="doc-evitar-quebra text-center">
      <div className="flex h-16 items-end justify-center">
        {aceite && (
          <div className="mb-1 rounded-md border border-[#2f7d4f]/40 bg-[#effaf2] px-2.5 py-1 text-left text-[10.5px] leading-snug text-[#1f5a37]">
            <p className="font-bold">Aceite eletrônico</p>
            <p>
              {aceite.nome} · CPF {cpfMascarado(aceite.cpf)}
            </p>
            <p>
              {dataHora(aceite.em)}
              {aceite.ip ? ` · IP ${aceite.ip}` : ""}
            </p>
          </div>
        )}
      </div>
      <div className="border-t border-[#1a1c22] pt-1.5 text-[12px] font-bold uppercase leading-tight">{empresa}</div>
      {/* Só nos contratos aceitos quando a pessoa ainda assinava junto. */}
      {pessoa !== undefined && (
        <div className="mt-8 border-t border-[#1a1c22] pt-1.5 text-[12px] font-bold uppercase leading-tight">
          {pessoa || " "}
        </div>
      )}
    </div>
  );
}

/* Kreativ.ae - Digital Agency — Folha e bloco separados: o editor do contrato
   montado usa os mesmos, então editar e ler têm a mesma cara. */
export function FolhaContrato({ numero, children }: { numero: number; children: React.ReactNode }) {
  return (
    <article className="doc-folha doc-contrato mx-auto w-full max-w-[820px] rounded-2xl border border-black/[0.06] bg-white px-6 py-8 font-[family-name:var(--font-encode)] text-[13.5px] leading-[1.65] text-[#1a1c22] shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)] sm:px-14 sm:py-14">
      <p className="mb-6 text-right text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a8f98]">
        {numeroContrato(numero)}
      </p>
      {children}
    </article>
  );
}

export function BlocoContrato({ b, vars, aceite }: { b: Bloco; vars: Variaveis; aceite?: AceiteDoc | null }) {
  if (b.tipo === "titulo")
    return (
      <h1 className="mb-8 text-center text-[16px] font-bold leading-snug">
        {b.linhas.map((l, j) => (
          <span key={j} className="block">
            <Linha trechos={l} />
          </span>
        ))}
      </h1>
    );
  if (b.tipo === "secao")
    return (
      <h2 className="doc-evitar-quebra-depois mb-3 mt-7 text-center text-[13.5px] font-bold">
        {b.linhas.map((l, j) => (
          <span key={j} className="block">
            <Linha trechos={l} />
          </span>
        ))}
      </h2>
    );
  if (b.tipo === "assinaturas")
    return (
      <div className="mt-10 grid gap-10 sm:grid-cols-2">
        <Assinatura
          empresa={vars.contratante_nome ?? ""}
          pessoa={b.comPessoa ? (vars.contratante_representante ?? "") : undefined}
          aceite={aceite}
        />
        <Assinatura empresa={CONTRATADA} pessoa={b.comPessoa ? (vars.contratada_representante ?? "") : undefined} />
      </div>
    );
  return (
    <p className={`mb-4 ${b.direita ? "doc-evitar-quebra-depois text-right" : "text-justify"} [hyphens:auto]`} lang="pt-BR">
      {b.linhas.map((l, j) => (
        <span key={j} className="block">
          <Linha trechos={l} />
        </span>
      ))}
    </p>
  );
}

export function ContractDocument({
  numero,
  texto,
  vars,
  aceite,
}: {
  numero: number;
  /** Texto já preenchido (com a marcação). */
  texto: string;
  vars: Variaveis;
  aceite?: AceiteDoc | null;
}) {
  return (
    <FolhaContrato numero={numero}>
      {blocos(texto).map((b, i) => (
        <BlocoContrato key={i} b={b} vars={vars} aceite={aceite} />
      ))}
      {aceite?.hash && (
        <p className="mt-10 border-t border-black/[0.08] pt-3 text-[10.5px] leading-relaxed text-[#6b707a]">
          Aceito eletronicamente pelo link em {dataHora(aceite.em)}. Código de verificação do texto aceito
          (SHA-256): <span className="break-all font-mono">{aceite.hash}</span>
        </p>
      )}
    </FolhaContrato>
  );
}
