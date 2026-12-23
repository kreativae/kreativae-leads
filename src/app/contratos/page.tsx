"use client";

import { Dialog, SheetFooter } from "@/components/ui/overlay";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, FileSignature, Loader2, Plus, Search, Settings2, X } from "lucide-react";
import { formatarMoeda, numeroOrcamento } from "@/lib/quotes";
import { numeroContrato } from "@/lib/contracts";
import { CONTRACT_STATUS_UI } from "@/lib/contracts-ui";

interface Row {
  id: string;
  number: number;
  title: string;
  status: string;
  currency: string;
  valueCents: number;
  viewedAt: string | null;
  clientId: string;
  clientName: string;
}
interface ClienteOpt {
  id: string;
  name: string;
}
interface OrcamentoOpt {
  id: string;
  number: number;
  code?: string | null;
  title: string;
  totalOneTimeCents: number;
  currency: string;
}

const FILTROS = [
  ["", "Todos"],
  ["draft", "Rascunhos"],
  ["sent", "Enviados"],
  ["accepted", "Aceitos"],
  ["signed", "Assinados"],
  ["cancelled", "Cancelados"],
] as const;

const inputCls =
  "h-10 w-full rounded-[10px] border border-white/[0.14] bg-panel px-3 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50";

/** Escolher cliente (e, se tiver, o orçamento aprovado) e criar o rascunho. */
function NovoContrato({ inicial, onFechar }: { inicial: { cliente?: string; orcamento?: string }; onFechar: () => void }) {
  const router = useRouter();
  const [clientes, setClientes] = useState<ClienteOpt[]>([]);
  const [clientId, setClientId] = useState(inicial.cliente ?? "");
  const [orcamentos, setOrcamentos] = useState<OrcamentoOpt[]>([]);
  const [quoteId, setQuoteId] = useState(inicial.orcamento ?? "");
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Propostas aprovadas de todos os clientes: as que ainda não viraram contrato aparecem primeiro.
  const [aprovados, setAprovados] = useState<(OrcamentoOpt & { clientId: string; clientName: string; contratado?: boolean })[]>([]);

  useEffect(() => {
    fetch("/api/quotes?status=approved", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { quotes?: (OrcamentoOpt & { clientId: string; clientName: string })[] }) => setAprovados(d.quotes ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    fetch("/api/clients?status=active", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { clients?: ClienteOpt[] }) => setClientes(d.clients ?? []));
  }, []);
  useEffect(() => {
    if (!clientId) return;
    let vivo = true;
    fetch(`/api/quotes?clientId=${clientId}&status=approved`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { quotes?: OrcamentoOpt[] }) => {
        if (!vivo) return;
        const lista = d.quotes ?? [];
        setOrcamentos(lista);
        setQuoteId((atual) => (lista.some((q) => q.id === atual) ? atual : (lista[0]?.id ?? "")));
      });
    return () => {
      vivo = false;
    };
  }, [clientId]);

  async function criar() {
    setCriando(true);
    setErro(null);
    const res = await fetch("/api/contracts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, quoteId: quoteId || null }),
    });
    const d = (await res.json()) as { ok: boolean; error?: string; contract?: { id: string } };
    if (!d.ok || !d.contract) {
      setErro(d.error ?? "Não foi possível criar.");
      setCriando(false);
      return;
    }
    router.push(`/contratos/${d.contract.id}`);
  }

  const prontos = aprovados.filter((q) => !q.contratado);
  const escolhido = clientes.find((c) => c.id === clientId);

  return (
    <Dialog
      open
      onClose={onFechar}
      onSubmit={() => clientId && !criando && criar()}
      title="Novo contrato"
      subtitle="Sai do seu modelo, já com os dados do cliente e o valor da proposta."
      width={600}
      footer={
        <SheetFooter
          hint={
            <Link href="/contratos/modelo" className="font-semibold text-volt hover:underline">
              Editar o modelo
            </Link>
          }
        >
          <button type="button" onClick={onFechar} className="kr-btn kr-btn-sec">
            Cancelar
          </button>
          <button type="button" onClick={criar} disabled={!clientId || criando} className="kr-btn kr-btn-pri">
            {criando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Criar e abrir no editor
            <span className="font-mono text-[10.5px] opacity-60">⌘↵</span>
          </button>
        </SheetFooter>
      }
    >
      <div className="space-y-3 px-5 py-5 md:px-6">
        {prontos.length > 0 && (
          <>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-zinc-500">Prontos para contrato</div>
            {prontos.slice(0, 4).map((q) => {
              const on = q.id === quoteId && q.clientId === clientId;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setClientId(q.clientId);
                    setQuoteId(q.id);
                  }}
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
                      {numeroOrcamento(q.number, q.code)} aprovado · {q.title}
                    </span>
                  </span>
                  <span className="shrink-0 font-display text-[17px] font-semibold tabular-nums text-white">{formatarMoeda(q.totalOneTimeCents, q.currency)}</span>
                </button>
              );
            })}
            <div className="pt-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-zinc-500">Ou outro cliente</div>
          </>
        )}
        <label className="block">
          <span className="text-[12.5px] font-semibold text-zinc-200">Cliente</span>
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} className={`${inputCls} mt-1.5`}>
            <option value="">Escolha…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {clientId && (
          <label className="block">
            <span className="text-[12.5px] font-semibold text-zinc-200">Proposta aprovada</span>
            <select value={quoteId} onChange={(e) => setQuoteId(e.target.value)} className={`${inputCls} mt-1.5`}>
              <option value="">Nenhuma (preencher o valor à mão)</option>
              {orcamentos.map((q) => (
                <option key={q.id} value={q.id}>
                  {numeroOrcamento(q.number, q.code)} · {q.title} · {formatarMoeda(q.totalOneTimeCents, q.currency)}
                </option>
              ))}
            </select>
          </label>
        )}
        {escolhido && (
          <p className="text-[12.5px] leading-relaxed text-zinc-500">
            Razão social, documento e endereço vêm do cadastro de <b className="text-zinc-200">{escolhido.name}</b>; o que faltar você
            completa no editor.
          </p>
        )}
        {erro && <p className="text-[12.5px] text-rose-300">{erro}</p>}
      </div>
    </Dialog>
  );
}

function ContratosConteudo() {
  const sp = useSearchParams();
  const router = useRouter();
  const clientId = sp.get("cliente");
  const [lista, setLista] = useState<Row[] | null>(null);
  const [filtro, setFiltro] = useState("");
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState<{ cliente?: string; orcamento?: string } | null>(null);
  const deepLink = useRef(false);

  // ?novo=1&cliente=&orcamento= (vindo do orçamento aprovado ou do cliente).
  useEffect(() => {
    if (deepLink.current || sp.get("novo") !== "1") return;
    deepLink.current = true;
    setNovo({ cliente: sp.get("cliente") ?? undefined, orcamento: sp.get("orcamento") ?? undefined });
    router.replace(clientId ? `/contratos?cliente=${clientId}` : "/contratos");
  }, [sp, router, clientId]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (filtro) qs.set("status", filtro);
    if (busca) qs.set("q", busca);
    if (clientId) qs.set("clientId", clientId);
    const res = await fetch(`/api/contracts?${qs}`, { cache: "no-store" });
    const data = (await res.json()) as { contracts?: Row[] };
    setLista(data.contracts ?? []);
  }, [filtro, busca, clientId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const limpo = termo.trim();
    const id = setTimeout(() => setBusca(limpo.length >= 2 ? limpo : ""), 300);
    return () => clearTimeout(id);
  }, [termo]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.02em] text-white md:text-[38px]">Contratos</h1>
          <p className="mt-2 text-[14.5px] text-zinc-400">
            Gerados do modelo com os dados do cliente. O cliente dá o aceite pelo link e o PDF vai para o gov.br.
          </p>
        </div>
        <div className="flex gap-2 self-start sm:self-auto">
          <Link
            href="/contratos/modelo"
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 hover:text-white"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Modelo
          </Link>
          <button
            type="button"
            onClick={() => setNovo({ cliente: clientId ?? undefined })}
            className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt transition-transform hover:scale-[1.03]"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo contrato
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Título, cliente ou número"
            aria-label="Buscar contrato"
            className="w-[240px] rounded-full border border-white/[0.09] bg-ink py-2.5 pl-9 pr-4 text-[12.5px] font-medium text-zinc-100 outline-none placeholder:font-normal placeholder:text-zinc-600 focus:border-volt/50"
          />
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
            href="/contratos"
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
          <FileSignature className="h-8 w-8 text-zinc-600" />
          <p className="max-w-sm text-[13.5px] text-zinc-500">
            {busca || filtro
              ? "Nenhum contrato com esse filtro."
              : "Nenhum contrato ainda. Crie a partir de um orçamento aprovado ou direto pelo cliente."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-panel">
          {lista.map((k) => {
            const st = CONTRACT_STATUS_UI[k.status] ?? CONTRACT_STATUS_UI.draft;
            return (
              <Link
                key={k.id}
                href={`/contratos/${k.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-white/[0.05] px-4 py-3.5 transition-colors last:border-0 hover:bg-white/[0.02]"
              >
                <span className="w-[74px] shrink-0 font-mono text-[12px] text-zinc-500">{numeroContrato(k.number)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-zinc-100">{k.title}</p>
                  <p className="truncate text-[12px] text-zinc-500">{k.clientName}</p>
                </div>
                <div className="flex items-center gap-2">
                  {k.viewedAt && k.status === "sent" && (
                    <span title="O cliente abriu o link" className="text-zinc-500">
                      <Eye className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
                </div>
                <p className="w-full text-right font-display text-[15px] font-bold tabular-nums text-white sm:w-36">
                  {k.valueCents > 0 ? formatarMoeda(k.valueCents, k.currency) : "—"}
                </p>
              </Link>
            );
          })}
        </div>
      )}

      {novo && <NovoContrato inicial={novo} onFechar={() => setNovo(null)} />}
    </div>
  );
}

export default function ContratosPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      }
    >
      <ContratosConteudo />
    </Suspense>
  );
}
