"use client";

import { useConfirm } from "@/components/ui/overlay";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, RotateCcw, Save, X } from "lucide-react";
import { CAMPOS, PADROES, preencher, type CampoContrato } from "@/lib/contracts";
import { ContractDocument } from "@/components/contract-document";

/** Valores de exemplo só para a prévia do modelo. */
const EXEMPLO = {
  ...PADROES,
  contratante_nome: "EMPRESA EXEMPLO LTDA",
  contratante_qualificacao:
    "pessoa jurídica de direito privado, com sede na Rua Exemplo, 100, na cidade de Londrina (PR), CEP 86.000-000, inscrita no CNPJ/MF sob nº 00.000.000/0001-00",
  contratante_representante: "NOME DO REPRESENTANTE",
  dominio: "www.exemplo.com.br",
  valor_total: "520000",
  data_assinatura: new Date().toISOString().slice(0, 10),
};

const inputCls =
  "w-full rounded-xl border border-white/[0.09] bg-ink px-3 py-2.5 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50";

function exemploDoFiltro(c: CampoContrato): string {
  if (c.tipo === "inteiro") return `{{${c.key}|n}}`;
  if (c.tipo === "percentual") return `{{${c.key}|pct}}`;
  return `{{${c.key}}}`;
}

export default function ModeloContratoPage() {
  const confirmar = useConfirm();
  const [nome, setNome] = useState("");
  const [corpo, setCorpo] = useState<string | null>(null);
  const [original, setOriginal] = useState(true);
  const [sujo, setSujo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  useEffect(() => {
    fetch("/api/contract-template", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { template?: { name: string; body: string }; original?: boolean }) => {
        if (!d.template) return;
        setNome(d.template.name);
        setCorpo(d.template.body);
        setOriginal(!!d.original);
      });
  }, []);

  const previa = useMemo(() => (corpo == null ? "" : preencher(corpo, EXEMPLO)), [corpo]);

  async function salvar(reset = false) {
    if (reset && !(await confirmar({ title: "Voltar o modelo para o texto original?", body: "As suas alterações no modelo se perdem.", confirmLabel: "Restaurar original" }))) return;
    setOcupado(true);
    setAviso(null);
    const res = await fetch("/api/contract-template", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reset ? { reset: true } : { name: nome, body: corpo }),
    });
    const d = (await res.json()) as { ok: boolean; error?: string; template?: { name: string; body: string }; original?: boolean };
    setOcupado(false);
    if (!d.ok || !d.template) {
      setAviso({ tipo: "erro", texto: d.error ?? "Não foi possível salvar." });
      return;
    }
    setNome(d.template.name);
    setCorpo(d.template.body);
    setOriginal(!!d.original);
    setSujo(false);
    setAviso({ tipo: "ok", texto: "Modelo salvo. Vale para os próximos contratos." });
  }

  if (corpo == null)
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-volt" />
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/contratos" className="inline-flex items-center gap-1.5 text-[12.5px] text-zinc-500 hover:text-zinc-200">
            <ArrowLeft className="h-3.5 w-3.5" /> Contratos
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white">Modelo de contrato</h1>
          <p className="mt-1 text-[13.5px] text-zinc-400">
            Vale para os contratos criados daqui pra frente — os que já existem guardam a própria cópia.
          </p>
        </div>
        <div className="flex gap-2">
          {!original && (
            <button
              type="button"
              onClick={() => salvar(true)}
              disabled={ocupado}
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-400 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Texto original
            </button>
          )}
          <button
            type="button"
            onClick={() => salvar()}
            disabled={!sujo || ocupado}
            className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt disabled:opacity-40"
          >
            {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Salvar modelo
          </button>
        </div>
      </div>

      {aviso && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-2.5 text-[13px] ${
            aviso.tipo === "ok" ? "border-volt/30 text-volt" : "border-red-400/30 text-red-300"
          }`}
        >
          {aviso.texto}
          <button type="button" onClick={() => setAviso(null)} aria-label="Fechar aviso">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <input
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setSujo(true);
            }}
            aria-label="Nome do modelo"
            className={inputCls}
          />
          <textarea
            value={corpo}
            onChange={(e) => {
              setCorpo(e.target.value);
              setSujo(true);
            }}
            rows={30}
            spellCheck
            lang="pt-BR"
            className={`${inputCls} resize-y font-mono text-[12px] leading-relaxed`}
          />
          <details className="rounded-2xl border border-white/[0.07] bg-panel p-5 text-[12.5px] text-zinc-400">
            <summary className="cursor-pointer font-display text-[14px] font-bold text-white">Como escrever</summary>
            <ul className="mt-3 space-y-1">
              <li><code className="text-volt"># Título</code> linha centralizada em destaque</li>
              <li><code className="text-volt">## Seção</code> título de seção</li>
              <li><code className="text-volt">**negrito**</code> · <code className="text-volt">&gt; linha</code> alinhada à direita</li>
              <li>Linha em branco separa parágrafos · <code className="text-volt">[[assinaturas]]</code> bloco de assinaturas</li>
              <li><code className="text-volt">|n</code> número por extenso, <code className="text-volt">|nf</code> no feminino (“duas”), <code className="text-volt">|pct</code> “2% (dois por cento)”</li>
            </ul>
            <p className="mt-3 font-semibold text-zinc-300">Campos</p>
            <ul className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
              {CAMPOS.map((c) => (
                <li key={c.key}>
                  <code className="text-volt">{exemploDoFiltro(c)}</code> {c.label}
                </li>
              ))}
              <li>
                <code className="text-volt">{"{{parcela_assinatura}}"}</code>,{" "}
                <code className="text-volt">{"{{parcela_layout}}"}</code>,{" "}
                <code className="text-volt">{"{{parcela_entrega}}"}</code> valor de cada etapa
              </li>
            </ul>
          </details>
        </div>
        <div className="lg:sticky lg:top-4">
          <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Prévia com dados de exemplo</p>
          <div className="rounded-2xl bg-[#e9ebe4] p-2 sm:p-4 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto">
            <ContractDocument numero={0} texto={previa} vars={EXEMPLO} />
          </div>
        </div>
      </div>
    </div>
  );
}
