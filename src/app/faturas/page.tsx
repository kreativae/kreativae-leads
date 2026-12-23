"use client";
/* Kreativ.ae - Digital Agency — Faturas: lista e emissão a partir de um orçamento aprovado. */

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, ArchiveRestore, Loader2, Plus, ReceiptText, Search, Trash2, X } from "lucide-react";
import { Dialog, SheetFooter, useConfirm } from "@/components/ui/overlay";
import { formatarMoeda, numeroOrcamento } from "@/lib/quotes";

interface FaturaRow {
  id: string;
  code: string;
  status: string;
  currency: string;
  totalCents: number;
  issuedOn: string;
  dueOn: string | null;
  clientName: string;
  archivedAt: string | null;
}
interface QuoteOpt {
  id: string;
  number: number;
  code: string | null;
  title: string;
  currency: string;
  totalOneTimeCents: number;
  totalMonthlyCents: number;
  totalYearlyCents: number;
  clientName: string;
}

const ESTADO: Record<string, { label: string; cls: string }> = {
  issued: { label: "Em aberto", cls: "border-amber-400/30 text-amber-300" },
  paid: { label: "Paga", cls: "border-volt/40 text-volt" },
  cancelled: { label: "Anulada", cls: "border-white/15 text-zinc-500 line-through" },
};
const FILTROS = [
  ["", "Todas"],
  ["issued", "Em aberto"],
  ["paid", "Pagas"],
  ["cancelled", "Anuladas"],
  ["arquivadas", "Arquivadas"],
] as const;

const inputCls =
  "h-10 w-full rounded-[10px] border border-white/[0.14] bg-panel px-3 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50";

function hoje(): string {
  return new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD no fuso do navegador
}
function dataCurta(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}
function vencida(f: FaturaRow): boolean {
  return f.status === "issued" && !!f.dueOn && f.dueOn < hoje();
}

function NovaFatura({ quoteInicial, onFechar }: { quoteInicial: string; onFechar: () => void }) {
  const router = useRouter();
  const [quotes, setQuotes] = useState<QuoteOpt[] | null>(null);
  const [quoteId, setQuoteId] = useState(quoteInicial);
  const [emissao, setEmissao] = useState(hoje());
  const [vencimento, setVencimento] = useState("");
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/quotes?status=approved", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { quotes?: QuoteOpt[] }) => setQuotes(d.quotes ?? []))
      .catch(() => setQuotes([]));
  }, []);

  async function emitir() {
    if (!quoteId || criando) return;
    setCriando(true);
    setErro(null);
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quoteId, issuedOn: emissao, dueOn: vencimento || null }),
    });
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; invoice?: { id: string }; error?: string };
    if (!d.ok || !d.invoice) {
      setErro(d.error ?? "Não foi possível emitir a fatura.");
      setCriando(false);
      return;
    }
    router.push(`/fatura/${d.invoice.id}`);
  }

  return (
    <Dialog
      open
      onClose={onFechar}
      onSubmit={emitir}
      title="Nova fatura"
      subtitle="Sai do orçamento aprovado, com os seus dados de faturação e os do cliente."
      width={600}
      footer={
        <SheetFooter
          hint={
            <Link href="/configuracoes#cfg-dados-de-faturacao" className="font-semibold text-volt hover:underline">
              Dados de faturação
            </Link>
          }
        >
          <button type="button" onClick={onFechar} className="kr-btn kr-btn-sec">
            Cancelar
          </button>
          <button type="button" onClick={emitir} disabled={!quoteId || criando} className="kr-btn kr-btn-pri">
            {criando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Emitir fatura
            <span className="font-mono text-[10.5px] opacity-60">⌘↵</span>
          </button>
        </SheetFooter>
      }
    >
      <div className="space-y-3 px-5 py-5 md:px-6">
        <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-zinc-500">Orçamento aprovado</div>
        {quotes === null ? (
          <div className="h-24 animate-pulse rounded-xl bg-white/[0.03]" />
        ) : quotes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.12] px-4 py-6 text-center text-[13px] text-zinc-500">
            Nenhum orçamento aprovado ainda. A fatura sai de um orçamento aprovado.
          </p>
        ) : (
          <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            {quotes.map((q) => {
              const on = q.id === quoteId;
              const total = q.totalOneTimeCents + q.totalMonthlyCents + q.totalYearlyCents;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuoteId(q.id)}
                  className={`flex w-full items-center gap-3 rounded-xl bg-panel px-3.5 py-3 text-left ${
                    on ? "ring-[1.5px] ring-white" : "ring-1 ring-white/[0.09] hover:ring-white/20"
                  }`}
                >
                  <span
                    className={`h-[18px] w-[18px] shrink-0 rounded-full ${
                      on ? "bg-white shadow-[inset_0_0_0_5px_#d1f64b]" : "border-[1.5px] border-white/25"
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-white">{q.clientName}</span>
                    <span className="block truncate text-[12px] text-zinc-500">
                      {numeroOrcamento(q.number, q.code)} · {q.title}
                    </span>
                  </span>
                  <span className="shrink-0 font-display text-[17px] font-semibold tabular-nums text-white">{formatarMoeda(total, q.currency)}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="grid gap-3 pt-1 sm:grid-cols-2">
          <label className="block">
            <span className="text-[12.5px] font-semibold text-zinc-200">Data de emissão</span>
            <input type="date" value={emissao} onChange={(e) => setEmissao(e.target.value)} className={`${inputCls} mt-1.5`} />
          </label>
          <label className="block">
            <span className="text-[12.5px] font-semibold text-zinc-200">Vencimento (opcional)</span>
            <input type="date" value={vencimento} min={emissao} onChange={(e) => setVencimento(e.target.value)} className={`${inputCls} mt-1.5`} />
          </label>
        </div>
        {erro && <p className="text-[12.5px] text-rose-300">{erro}</p>}
      </div>
    </Dialog>
  );
}

function FaturasConteudo() {
  const sp = useSearchParams();
  const router = useRouter();
  const [lista, setLista] = useState<FaturaRow[] | null>(null);
  const [filtro, setFiltro] = useState("");
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const novo = sp.get("novo") === "1";

  const confirmar = useConfirm();
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (filtro === "arquivadas") qs.set("arquivadas", "1");
    else if (filtro) qs.set("status", filtro);
    if (busca) qs.set("q", busca);
    const res = await fetch(`/api/invoices?${qs}`, { cache: "no-store" });
    const d = (await res.json()) as { invoices?: FaturaRow[] };
    setLista(d.invoices ?? []);
  }, [filtro, busca]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const limpo = termo.trim();
    const t = setTimeout(() => setBusca(limpo.length >= 2 ? limpo : ""), 300);
    return () => clearTimeout(t);
  }, [termo]);

  // Kreativ.ae - Digital Agency — Arquivar / desarquivar e excluir direto da lista.
  async function arquivar(f: FaturaRow, arquivar: boolean) {
    setErroAcao(null);
    const res = await fetch(`/api/invoices/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: arquivar }),
    });
    if (!res.ok) setErroAcao("Não foi possível arquivar a fatura.");
    load();
  }
  async function excluir(f: FaturaRow) {
    const ok = await confirmar({
      title: `Excluir a fatura #${f.code}?`,
      body: "Ela some do sistema de vez e não dá para desfazer. Para só tirar da lista, use Arquivar.",
      confirmLabel: "Excluir fatura",
    });
    if (!ok) return;
    setErroAcao(null);
    const res = await fetch(`/api/invoices/${f.id}`, { method: "DELETE" });
    if (!res.ok) setErroAcao("Não foi possível excluir a fatura.");
    load();
  }

  // Em aberto, por moeda.
  const abertas = (lista ?? []).filter((f) => f.status === "issued");
  const porMoeda = Object.entries(
    abertas.reduce<Record<string, number>>((m, f) => ({ ...m, [f.currency]: (m[f.currency] ?? 0) + f.totalCents }), {}),
  ).map(([c, v]) => formatarMoeda(v, c));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.02em] text-white md:text-[38px]">Faturas</h1>
          <p className="mt-2 text-[14.5px] text-zinc-400">
            Emita a partir de um orçamento aprovado e baixe o Original e a Cópia em PDF.
          </p>
        </div>
        <Link
          href="/faturas?novo=1"
          className="inline-flex items-center gap-2 self-start rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt transition-transform hover:scale-[1.03] sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Nova fatura
        </Link>
      </div>

      {porMoeda.length > 0 && !filtro && !busca && (
        <p className="text-[13px] text-zinc-400">
          Em aberto: <span className="font-semibold text-white">{porMoeda.join(" + ")}</span> em {abertas.length}{" "}
          {abertas.length === 1 ? "fatura" : "faturas"}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Número ou cliente"
            aria-label="Buscar fatura"
            className="w-[240px] rounded-full border border-white/[0.09] bg-ink py-2.5 pl-9 pr-9 text-[12.5px] font-medium text-zinc-100 outline-none placeholder:font-normal placeholder:text-zinc-600 focus:border-volt/50"
          />
          {termo && (
            <button type="button" onClick={() => setTermo("")} aria-label="Limpar busca" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap rounded-full border border-white/[0.09] p-0.5 text-[12px] font-semibold">
          {FILTROS.map(([v, t]) => (
            <button
              key={v || "todas"}
              type="button"
              onClick={() => setFiltro(v)}
              className={`rounded-full px-3.5 py-2 transition-colors ${filtro === v ? "bg-volt text-onvolt" : "text-zinc-400 hover:text-zinc-100"}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {erroAcao && <p className="text-[12.5px] text-red-300">{erroAcao}</p>}

      {lista === null ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      ) : lista.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/[0.09] px-6 py-20 text-center">
          <ReceiptText className="h-8 w-8 text-zinc-600" />
          <p className="max-w-sm text-[13.5px] text-zinc-500">
            {filtro === "arquivadas" ? "Nenhuma fatura arquivada." : busca || filtro ? "Nenhuma fatura com esse filtro." : "Nenhuma fatura ainda. Emita a primeira a partir de um orçamento aprovado."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-panel">
          {lista.map((f) => {
            const st = ESTADO[f.status] ?? ESTADO.issued;
            return (
              <div
                key={f.id}
                className="group flex items-center border-b border-white/[0.05] transition-colors last:border-0 hover:bg-white/[0.02]"
              >
                <Link
                  href={`/fatura/${f.id}`}
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 py-3.5 pl-4"
                >
                  <span className="w-[74px] shrink-0 font-mono text-[12px] text-zinc-500">#{f.code}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-zinc-100">{f.clientName}</p>
                    <p className="truncate text-[12px] text-zinc-500">
                      Emitida {dataCurta(f.issuedOn)}
                      {f.dueOn && ` · vence ${dataCurta(f.dueOn)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {vencida(f) && (
                      <span className="rounded-full border border-red-400/30 px-2 py-0.5 text-[10.5px] font-semibold text-red-300">Vencida</span>
                    )}
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
                  </div>
                  <p className="w-full text-right font-display text-[15px] font-bold tabular-nums text-white sm:w-40">
                    {formatarMoeda(f.totalCents, f.currency)}
                  </p>
                </Link>
                <div className="flex shrink-0 items-center gap-0.5 px-2 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => arquivar(f, !f.archivedAt)}
                    title={f.archivedAt ? "Desarquivar" : "Arquivar"}
                    aria-label={`${f.archivedAt ? "Desarquivar" : "Arquivar"} fatura #${f.code}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100"
                  >
                    {f.archivedAt ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => excluir(f)}
                    title="Excluir"
                    aria-label={`Excluir fatura #${f.code}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-red-400/10 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {novo && <NovaFatura quoteInicial={sp.get("orcamento") ?? ""} onFechar={() => router.replace("/faturas")} />}
    </div>
  );
}

export default function FaturasPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      }
    >
      <FaturasConteudo />
    </Suspense>
  );
}
