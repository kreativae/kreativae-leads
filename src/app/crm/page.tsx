"use client";

import { useConfirm, useToast } from "@/components/ui/overlay";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import {
  ArrowUpRight,
  Contact,
  Eye,
  EyeOff,
  Flame,
  ChevronDown,
  Loader2,
  MessageCircle,
  Phone,
  Pin,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { LEAD_STATUSES } from "@/lib/constants";
import { formatPhone } from "@/lib/phone";
import { LeadDrawer, type ClientLead } from "@/components/lead-drawer";

interface Group {
  key: string;
  segment: string;
  city: string | null;
  country: string;
  total: number;
  lastAt: string | null;
  /** Quantas rodadas de "Buscar mais" esta pesquisa acumulou. */
  rounds: number;
}

/** "26/08" — data curta, so para situar quando aquilo foi pesquisado. */
function diaCurto(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
}

interface Column {
  status: string;
  total: number;
  leads: ClientLead[];
}

const CORES: Record<string, string> = {
  new: "border-zinc-500/30 text-zinc-300",
  scheduled: "border-violet-300/40 text-violet-300",
  contacted: "border-sky-400/40 text-sky-300",
  negotiating: "border-amber-300/40 text-amber-300",
  won: "border-emerald-400/40 text-emerald-300",
  lost: "border-rose-400/30 text-rose-300",
};

function rotulo(status: string): string {
  return LEAD_STATUSES.find((s) => s.key === status)?.label ?? status;
}

/** Preferencia de "ocultar/mostrar novos" fixada por este navegador — so quando o usuario pina. */
const NOVOS_PIN_KEY = "crm_incluir_novos_fixado";

function lerNovosFixado(): boolean | null {
  try {
    const v = localStorage.getItem(NOVOS_PIN_KEY);
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
}

export default function CrmPage() {
  const confirmar = useConfirm();
  const avisar = useToast();
  const [columns, setColumns] = useState<Column[] | null>(null);
  const [newTotal, setNewTotal] = useState(0);
  const [groups, setGroups] = useState<Group[]>([]);
  // "" = todas. O valor e a chave da pesquisa devolvida pelo servidor.
  const [escopo, setEscopo] = useState("");
  // Comeca igual nos dois lados (server/client) de proposito: ler
  // localStorage no useState inicial quebra a hidratacao (o servidor nunca
  // tem acesso a ele) e o React, ao se recuperar, recria a pagina inteira —
  // incluindo a classe de tema aplicada por fora do React antes dele entrar
  // em acao. A leitura de verdade fica no efeito abaixo, so depois de montar.
  const [incluirNovos, setIncluirNovos] = useState(false);
  const [novosFixado, setNovosFixado] = useState(false);

  useEffect(() => {
    const fixado = lerNovosFixado();
    if (fixado !== null) {
      setIncluirNovos(fixado);
      setNovosFixado(true);
    }
  }, []);
  // "termo" e o que esta sendo digitado; "busca" e o que ja foi ao servidor.
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [loading, setLoading] = useState(true);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<string | null>(null);
  // Abre o lead sem sair do quadro.
  const [selecionado, setSelecionado] = useState<ClientLead | null>(null);

  // Nao liga o spinner aqui: setState sincrono dentro de efeito dispara
  // renderizacao em cascata. Quem liga e o clique em Atualizar.
  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ novos: incluirNovos ? "1" : "0" });
      if (escopo) qs.set("pesquisa", escopo);
      if (busca) qs.set("q", busca);
      const res = await fetch(`/api/leads/board?${qs}`, { cache: "no-store" });
      const data = (await res.json()) as {
        columns: Column[];
        newTotal: number;
        groups: Group[];
      };
      setColumns(data.columns ?? []);
      setNewTotal(data.newTotal ?? 0);
      if (data.groups) setGroups(data.groups);
    } finally {
      setLoading(false);
    }
  }, [incluirNovos, escopo, busca]);

  useEffect(() => {
    load();
  }, [load]);

  function definirIncluirNovos(v: boolean) {
    setIncluirNovos(v);
    if (novosFixado) {
      try {
        localStorage.setItem(NOVOS_PIN_KEY, v ? "1" : "0");
      } catch {
        /* localStorage indisponivel — so nao persiste, sem quebrar nada */
      }
    }
  }

  function alternarFixarNovos() {
    const fixar = !novosFixado;
    setNovosFixado(fixar);
    try {
      if (fixar) localStorage.setItem(NOVOS_PIN_KEY, incluirNovos ? "1" : "0");
      else localStorage.removeItem(NOVOS_PIN_KEY);
    } catch {
      /* localStorage indisponivel — so nao persiste, sem quebrar nada */
    }
  }

  // Espera a digitacao parar: uma consulta por tecla castigaria o banco.
  // Menos de 2 letras casaria com quase tudo, entao vale como "sem busca".
  useEffect(() => {
    const limpo = termo.trim();
    const id = setTimeout(() => setBusca(limpo.length >= 2 ? limpo : ""), 300);
    return () => clearTimeout(id);
  }, [termo]);

  /** Move otimista: o cartao pula de coluna antes da resposta do servidor. */
  async function mover(id: string, para: string) {
    setColumns((cols) => {
      if (!cols) return cols;
      let card: ClientLead | undefined;
      const semCard = cols.map((c) => {
        const achou = c.leads.find((l) => l.id === id);
        if (achou) card = achou;
        return achou
          ? {
              ...c,
              leads: c.leads.filter((l) => l.id !== id),
              total: c.total - 1,
            }
          : c;
      });
      if (!card) return cols;
      const movido = { ...card, status: para };
      return semCard.map((c) =>
        c.status === para
          ? { ...c, leads: [movido, ...c.leads], total: c.total + 1 }
          : c,
      );
    });
    try {
      await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: para }),
      });
    } catch {
      load(); // falhou: volta ao que o servidor tem
    }
  }

  /** Troca o lead nas colunas e no drawer, sem recarregar o quadro. */
  function aplicar(atualizado: ClientLead) {
    setColumns((cols) =>
      cols
        ? cols.map((c) => ({
            ...c,
            leads: c.leads.map((l) =>
              l.id === atualizado.id ? atualizado : l,
            ),
          }))
        : cols,
    );
    setSelecionado((s) => (s && s.id === atualizado.id ? atualizado : s));
  }

  async function atualizarLead(
    id: string,
    patch: { status?: string; notes?: string },
  ) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as { ok: boolean; lead?: ClientLead };
    if (data.ok && data.lead) {
      // Mudar o status pelo drawer tem de mover o cartao de coluna tambem.
      if (patch.status) {
        setSelecionado(data.lead);
        await load();
      } else {
        aplicar(data.lead);
      }
    }
  }

  async function removerLead(id: string) {
    if (
      !(await confirmar({
        title: "Excluir este lead?",
        body: "Apaga o lead, a conversa e as anotações ligadas a ele. Não dá para desfazer.",
        confirmLabel: "Excluir lead",
      }))
    )
      return;
    const res = await fetch(`/api/leads/${id}`, { method: "DELETE" });
    const json = (await res.json().catch(() => null)) as {
      ok: boolean;
      error?: string;
    } | null;
    if (!res.ok || !json?.ok) {
      avisar({ tone: "erro", message: json?.error ?? "Não foi possível excluir o lead." });
      return;
    }
    setSelecionado(null);
    await load();
  }

  // No quadro, "proximo" e o cartao seguinte da MESMA coluna: pular para
  // outra coluna faria o status mudar sob os pes do usuario.
  const colunaAtual = selecionado
    ? (columns?.find((c) => c.leads.some((l) => l.id === selecionado.id)) ??
      null)
    : null;
  const posicao = colunaAtual
    ? colunaAtual.leads.findIndex((l) => l.id === selecionado?.id)
    : -1;

  const encontrados = columns
    ? columns.reduce((soma, c) => soma + c.total, 0)
    : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.02em] text-white md:text-[38px]">
            Funil comercial
          </h1>
          <p className="mt-2 text-[14.5px] text-zinc-400">
            Arraste os cartões entre as colunas para mudar o status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <select
              value={escopo}
              onChange={(e) => setEscopo(e.target.value)}
              disabled={!!busca}
              aria-label="Filtrar por pesquisa"
              className={`w-full appearance-none rounded-full border bg-ink py-2.5 pl-4 pr-9 text-[12.5px] font-semibold outline-none transition-colors focus:border-volt/50 disabled:opacity-40 ${
                escopo
                  ? "border-volt/50 text-volt"
                  : "border-white/[0.09] text-zinc-400"
              }`}
            >
              <option value="">Todas as pesquisas</option>
              {groups.map((g) => (
                <option key={g.key} value={g.key}>
                  {diaCurto(g.lastAt)} · {g.segment} · {g.city}
                  {g.country === "PT" ? " (PT)" : ""} — {g.total} leads
                  {g.rounds > 1 ? ` · ${g.rounds} rodadas` : ""}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-600" />
          </div>
          {escopo && (
            <Link
              href={`/leads?segmento=${encodeURIComponent(
                escopo.split("|")[0],
              )}&cidade=${encodeURIComponent(escopo.split("|")[1] ?? "")}`}
              title="Abre esta mesma pesquisa na lista de Leads"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 transition-colors hover:border-volt/40 hover:text-volt"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              Abrir em Leads
            </Link>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setTermo("")}
              placeholder="Nome, e-mail, telefone, site"
              aria-label="Buscar lead"
              className={`w-[220px] rounded-full border bg-ink py-2.5 pl-9 pr-9 text-[12.5px] font-medium text-zinc-100 outline-none transition-colors placeholder:font-normal placeholder:text-zinc-600 focus:border-volt/50 ${
                busca ? "border-volt/50" : "border-white/[0.09]"
              }`}
            />
            {termo && (
              <button
                type="button"
                onClick={() => setTermo("")}
                aria-label="Limpar busca"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition-colors hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => definirIncluirNovos(!incluirNovos)}
            disabled={!!busca}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-[12.5px] font-semibold transition-colors disabled:opacity-40 ${
              incluirNovos
                ? "border-volt/50 bg-volt/10 text-volt"
                : "border-white/[0.09] text-zinc-400 hover:text-zinc-100"
            }`}
          >
            {incluirNovos ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            {incluirNovos ? "Ocultar novos" : `Mostrar novos (${newTotal})`}
          </button>
          <button
            type="button"
            onClick={alternarFixarNovos}
            title={
              novosFixado
                ? "Fixado — essa escolha volta a aparecer sempre que abrir o CRM"
                : "Fixar essa escolha pras próximas vezes"
            }
            aria-pressed={novosFixado}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              novosFixado
                ? "border-volt/50 bg-volt/10 text-volt"
                : "border-white/[0.09] text-zinc-500 hover:text-zinc-200"
            }`}
          >
            <Pin
              className="h-3.5 w-3.5"
              fill={novosFixado ? "currentColor" : "none"}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              load();
            }}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 transition-colors hover:border-volt/40 hover:text-volt"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Atualizar
          </button>
        </div>
      </div>

      <div className="flex h-[calc(100vh-15rem)] min-h-[480px] flex-col gap-3">
        {busca && columns && (
          <div className="flex flex-none flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-volt/25 bg-volt/[0.06] px-4 py-3 text-[13px]">
            <Search className="h-3.5 w-3.5 flex-none text-volt" />
            <span className="font-semibold text-volt">
              {encontrados === 0
                ? "Nenhum lead encontrado"
                : `${encontrados} ${encontrados === 1 ? "lead" : "leads"}`}{" "}
              para “{busca}”
            </span>
            <span className="text-zinc-400">
              A busca varre todos os leads, incluindo os novos, e ignora o
              filtro de pesquisa.
            </span>
            <button
              type="button"
              onClick={() => setTermo("")}
              className="font-semibold text-zinc-300 underline underline-offset-2 transition-colors hover:text-volt"
            >
              limpar
            </button>
          </div>
        )}

        {columns === null ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-volt" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto pb-1">
            {columns.map((col) => (
              <div
                key={col.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  setAlvo(col.status);
                }}
                onDragLeave={() =>
                  setAlvo((a) => (a === col.status ? null : a))
                }
                onDrop={(e) => {
                  e.preventDefault();
                  setAlvo(null);
                  if (arrastando) mover(arrastando, col.status);
                  setArrastando(null);
                }}
                className={`flex w-[280px] shrink-0 flex-col rounded-2xl border bg-white/[0.02] transition-colors ${
                  alvo === col.status
                    ? "border-volt/50 bg-volt/[0.04]"
                    : "border-white/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                      CORES[col.status] ?? "border-white/10 text-zinc-300"
                    }`}
                  >
                    {rotulo(col.status)}
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums text-zinc-500">
                    {col.total}
                  </span>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                  {col.leads.length === 0 ? (
                    <p className="px-1 py-6 text-center text-[12px] text-zinc-600">
                      Solte um cartão aqui
                    </p>
                  ) : (
                    col.leads.map((l) => (
                      <div
                        key={l.id}
                        draggable
                        onDragStart={() => setArrastando(l.id)}
                        onDragEnd={() => setArrastando(null)}
                        className={`cursor-grab rounded-xl border border-white/[0.07] bg-ink/60 p-3 transition-opacity active:cursor-grabbing ${
                          arrastando === l.id ? "opacity-40" : ""
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => setSelecionado(l)}
                            className="min-w-0 flex-1 truncate text-left text-[13px] font-bold text-zinc-100 transition-colors hover:text-volt"
                          >
                            {l.companyName}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelecionado(l)}
                            title="Abrir o lead"
                            className="shrink-0 text-zinc-600 transition-colors hover:text-volt"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-1 truncate text-[11.5px] text-zinc-500">
                          {l.segment}
                          {l.city ? ` · ${l.city}` : ""}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-zinc-400">
                            <Contact className="h-2.5 w-2.5" />
                            {l.contactScore}
                          </span>
                          {l.opportunity === "no_website" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/25 px-2 py-0.5 text-[10.5px] font-semibold text-rose-300">
                              <Flame className="h-2.5 w-2.5" />
                              Sem site
                            </span>
                          )}
                          {l.whatsapp ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                              <MessageCircle className="h-2.5 w-2.5" />
                              WhatsApp
                            </span>
                          ) : l.phone ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-[10.5px] text-zinc-500">
                              <Phone className="h-2.5 w-2.5" />
                              {formatPhone(l.phone, l.country)}
                            </span>
                          ) : null}
                        </div>

                        {/* No celular nao ha arrastar: o seletor faz o mesmo. */}
                        <select
                          value={l.status}
                          onChange={(e) => mover(l.id, e.target.value)}
                          aria-label="Mudar status"
                          className="mt-2.5 w-full rounded-lg border border-white/[0.09] bg-ink px-2 py-1.5 text-[11.5px] font-medium text-zinc-300 outline-none focus:border-volt/50 sm:hidden"
                        >
                          {LEAD_STATUSES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                  {col.total > col.leads.length && (
                    <p className="px-1 pt-1 text-center text-[11px] text-zinc-600">
                      +{col.total - col.leads.length} não exibidos
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {selecionado && (
          <LeadDrawer
            key={selecionado.id}
            lead={selecionado}
            onClose={() => setSelecionado(null)}
            onUpdate={atualizarLead}
            onPatched={aplicar}
            onDelete={removerLead}
            onPrev={
              colunaAtual && posicao > 0
                ? () => setSelecionado(colunaAtual.leads[posicao - 1])
                : undefined
            }
            onNext={
              colunaAtual &&
              posicao >= 0 &&
              posicao < colunaAtual.leads.length - 1
                ? () => setSelecionado(colunaAtual.leads[posicao + 1])
                : undefined
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}
