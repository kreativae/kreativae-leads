"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, FileText, Loader2, Plus, Search, X } from "lucide-react";
import { formatarMoeda, numeroOrcamento, vencido } from "@/lib/quotes";
import { STATUS_UI } from "@/lib/quotes-ui";

interface QuoteRow {
  id: string;
  number: number;
  title: string;
  status: string;
  currency: string;
  validUntil: string | null;
  totalOneTimeCents: number;
  totalMonthlyCents: number;
  totalYearlyCents: number;
  viewedAt: string | null;
  updatedAt: string;
  clientId: string;
  clientName: string;
}
interface Resumo {
  status: string;
  total: number;
  valor: number;
  currency: string;
}

const FILTROS = [
  ["", "Todos"],
  ["draft", "Rascunhos"],
  ["sent", "Enviados"],
  ["approved", "Aprovados"],
  ["rejected", "Recusados"],
] as const;

function OrcamentosConteudo() {
  const sp = useSearchParams();
  const clientId = sp.get("cliente");
  const [lista, setLista] = useState<QuoteRow[] | null>(null);
  const [resumo, setResumo] = useState<Resumo[]>([]);
  const [filtro, setFiltro] = useState("");
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (filtro) qs.set("status", filtro);
    if (busca) qs.set("q", busca);
    if (clientId) qs.set("clientId", clientId);
    const res = await fetch(`/api/quotes?${qs}`, { cache: "no-store" });
    const data = (await res.json()) as { quotes?: QuoteRow[]; summary?: Resumo[] };
    setLista(data.quotes ?? []);
    setResumo(data.summary ?? []);
  }, [filtro, busca, clientId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const limpo = termo.trim();
    const id = setTimeout(() => setBusca(limpo.length >= 2 ? limpo : ""), 300);
    return () => clearTimeout(id);
  }, [termo]);

  // Cards do funil: soma por status, separada por moeda.
  function card(status: string) {
    const linhas = resumo.filter((r) => r.status === status);
    const qtd = linhas.reduce((s, r) => s + r.total, 0);
    const valores = linhas.filter((r) => r.valor > 0).map((r) => formatarMoeda(r.valor, r.currency));
    return { qtd, valores };
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
            <FileText className="h-3.5 w-3.5" />
            Orçamentos
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white md:text-4xl">Orçamentos</h1>
          <p className="mt-2 text-[14.5px] text-zinc-400">
            Monte, mande pelo WhatsApp ou e-mail e acompanhe quando o cliente abre e aprova.
          </p>
        </div>
        <Link
          href={clientId ? `/orcamentos/novo?cliente=${clientId}` : "/orcamentos/novo"}
          className="inline-flex items-center gap-2 self-start rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt transition-transform hover:scale-[1.03] sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo orçamento
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(["draft", "sent", "approved", "rejected"] as const).map((s) => {
          const c = card(s);
          return (
            <button
              key={s}
              type="button"
              onClick={() => setFiltro(filtro === s ? "" : s)}
              className={`rounded-2xl border bg-panel p-4 text-left transition-colors ${
                filtro === s ? "border-volt/50" : "border-white/[0.07] hover:border-white/15"
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                {STATUS_UI[s].label}
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-white">{c.qtd}</p>
              <p className="truncate text-[12px] text-zinc-500">{c.valores.join(" + ") || " "}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Título, cliente ou número"
            aria-label="Buscar orçamento"
            className="w-[240px] rounded-full border border-white/[0.09] bg-ink py-2.5 pl-9 pr-9 text-[12.5px] font-medium text-zinc-100 outline-none placeholder:font-normal placeholder:text-zinc-600 focus:border-volt/50"
          />
          {termo && (
            <button
              type="button"
              onClick={() => setTermo("")}
              aria-label="Limpar busca"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap rounded-full border border-white/[0.09] p-0.5 text-[12px] font-semibold">
          {FILTROS.map(([v, t]) => (
            <button
              key={v || "todos"}
              type="button"
              onClick={() => setFiltro(v)}
              className={`rounded-full px-3.5 py-2 transition-colors ${
                filtro === v ? "bg-volt text-onvolt" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        {clientId && (
          <Link
            href="/orcamentos"
            className="inline-flex items-center gap-1.5 rounded-full border border-volt/40 px-3 py-2 text-[12px] font-semibold text-volt"
          >
            Só deste cliente <X className="h-3 w-3" />
          </Link>
        )}
      </div>

      {lista === null ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      ) : lista.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/[0.09] px-6 py-20 text-center">
          <FileText className="h-8 w-8 text-zinc-600" />
          <p className="max-w-sm text-[13.5px] text-zinc-500">
            {busca || filtro ? "Nenhum orçamento com esse filtro." : "Nenhum orçamento ainda. Crie o primeiro."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-panel">
          {lista.map((q) => {
            const st = STATUS_UI[q.status] ?? STATUS_UI.draft;
            const exp = q.status === "sent" && vencido(q.validUntil);
            return (
              <Link
                key={q.id}
                href={`/orcamentos/${q.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-white/[0.05] px-4 py-3.5 transition-colors last:border-0 hover:bg-white/[0.02]"
              >
                <span className="w-[74px] shrink-0 font-mono text-[12px] text-zinc-500">
                  {numeroOrcamento(q.number)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-zinc-100">{q.title}</p>
                  <p className="truncate text-[12px] text-zinc-500">{q.clientName}</p>
                </div>
                <div className="flex items-center gap-2">
                  {q.viewedAt && q.status === "sent" && (
                    <span title="O cliente abriu o link" className="text-zinc-500">
                      <Eye className="h-3.5 w-3.5" />
                    </span>
                  )}
                  {exp && (
                    <span className="rounded-full border border-amber-400/30 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300">
                      Vencido
                    </span>
                  )}
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>
                    {st.label}
                  </span>
                </div>
                <div className="w-full text-right sm:w-40">
                  <p className="font-display text-[15px] font-bold tabular-nums text-white">
                    {q.totalOneTimeCents > 0
                      ? formatarMoeda(q.totalOneTimeCents, q.currency)
                      : q.totalMonthlyCents > 0
                        ? `${formatarMoeda(q.totalMonthlyCents, q.currency)}/mês`
                        : formatarMoeda(q.totalYearlyCents, q.currency)}
                  </p>
                  {q.totalOneTimeCents > 0 && q.totalMonthlyCents > 0 && (
                    <p className="text-[11.5px] tabular-nums text-zinc-500">
                      + {formatarMoeda(q.totalMonthlyCents, q.currency)}/mês
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function OrcamentosPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      }
    >
      <OrcamentosConteudo />
    </Suspense>
  );
}
