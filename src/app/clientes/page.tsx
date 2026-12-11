"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { Briefcase, Loader2, MapPin, MessageCircle, Plus, Search, Users, X } from "lucide-react";
import { ClientDrawer, type Client } from "@/components/client-drawer";
import { formatPhone } from "@/lib/phone";
import { formatarDocumento } from "@/lib/clients";

type Filtro = "active" | "inactive" | "";

function ClientesConteudo() {
  const sp = useSearchParams();
  const [lista, setLista] = useState<Client[] | null>(null);
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("active");
  // ?cliente=<id> abre a ficha direto (vindo do lead).
  const [aberto, setAberto] = useState<string | "novo" | null>(sp.get("cliente"));

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (busca) qs.set("q", busca);
    if (filtro) qs.set("status", filtro);
    const res = await fetch(`/api/clients?${qs}`, { cache: "no-store" });
    const data = (await res.json()) as { clients?: Client[] };
    setLista(data.clients ?? []);
  }, [busca, filtro]);

  useEffect(() => {
    load();
  }, [load]);

  // Espera a digitação parar antes de consultar.
  useEffect(() => {
    const limpo = termo.trim();
    const id = setTimeout(() => setBusca(limpo.length >= 2 ? limpo : ""), 300);
    return () => clearTimeout(id);
  }, [termo]);

  const fechar = useCallback(() => {
    setAberto(null);
    if (sp.get("cliente")) window.history.replaceState(null, "", "/clientes");
  }, [sp]);

  function aplicar(c: Client) {
    setLista((l) => {
      if (!l) return l;
      const existe = l.some((x) => x.id === c.id);
      return existe ? l.map((x) => (x.id === c.id ? { ...x, ...c } : x)) : [c, ...l];
    });
    if (aberto === "novo") setAberto(c.id);
  }

  // Telas largas: ficha fixa ao lado da lista, já aberta no primeiro cliente.
  const largo = useSyncExternalStore(
    (avisar) => {
      const mq = window.matchMedia("(min-width: 1280px)");
      mq.addEventListener("change", avisar);
      return () => mq.removeEventListener("change", avisar);
    },
    () => window.matchMedia("(min-width: 1280px)").matches,
    () => false,
  );
  const selecionado = aberto ?? (largo && lista && lista.length > 0 ? lista[0].id : null);
  const lado = largo && selecionado !== null && !!lista && lista.length > 0;

  const total = lista?.length ?? 0;
  const porCidade = useMemo(() => new Set((lista ?? []).map((c) => c.city).filter(Boolean)).size, [lista]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[30px] font-semibold leading-[1.05] tracking-[-0.035em] text-white md:text-[34px]">
            Carteira de clientes
          </h1>
          <p className="mt-2 text-[14.5px] text-zinc-400">
            {lista === null
              ? "Carregando…"
              : `${total} cliente${total === 1 ? "" : "s"}${porCidade > 1 ? ` em ${porCidade} cidades` : ""}. Leads ganhos viram cliente pelo botão no próprio lead.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setTermo("")}
              placeholder="Nome, documento, e-mail, cidade"
              aria-label="Buscar cliente"
              className={`w-[240px] rounded-full border bg-ink py-2.5 pl-9 pr-9 text-[12.5px] font-medium text-zinc-100 outline-none transition-colors placeholder:font-normal placeholder:text-zinc-600 focus:border-volt/50 ${
                busca ? "border-volt/50" : "border-white/[0.09]"
              }`}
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
          <div className="flex rounded-full border border-white/[0.09] p-0.5 text-[12px] font-semibold">
            {(
              [
                ["active", "Ativos"],
                ["inactive", "Inativos"],
                ["", "Todos"],
              ] as const
            ).map(([v, t]) => (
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
          <button
            type="button"
            onClick={() => setAberto("novo")}
            className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt transition-transform hover:scale-[1.03]"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo cliente
          </button>
        </div>
      </div>

      {lista === null ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      ) : lista.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/[0.09] px-6 py-20 text-center">
          <Users className="h-8 w-8 text-zinc-600" />
          <p className="max-w-sm text-[13.5px] text-zinc-500">
            {busca
              ? "Nenhum cliente bate com essa busca."
              : "Nenhum cliente aqui ainda. Abra um lead ganho e clique em “Virar cliente”, ou cadastre um do zero."}
          </p>
        </div>
      ) : (
        <div className={lado ? "grid grid-cols-[minmax(0,1fr)_460px] items-start gap-3" : ""}>
        <div className={`grid grid-cols-1 gap-3 md:grid-cols-2 ${lado ? "xl:grid-cols-1 2xl:grid-cols-2 min-[1900px]:grid-cols-3" : "xl:grid-cols-3 min-[1760px]:grid-cols-4"}`}>
          {lista.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setAberto(c.id)}
              aria-current={lado && selecionado === c.id ? "true" : undefined}
              className={`group card-hover rounded-2xl border bg-panel p-4 text-left hover:border-volt/30 ${
                lado && selecionado === c.id
                  ? "border-volt/40 shadow-[inset_2px_0_0_var(--color-volt)]"
                  : "border-white/[0.07]"
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-volt/25 bg-volt/[0.07] font-display font-bold text-volt">
                  {c.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-zinc-100 group-hover:text-white">
                    {c.name}
                    {c.status === "inactive" && (
                      <span className="ml-2 rounded-full border border-white/10 px-2 py-0.5 text-[10.5px] font-semibold text-zinc-500">
                        Inativo
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[12px] text-zinc-500">
                    {c.document
                      ? formatarDocumento(c.document, c.docType)
                      : (c.segment ?? c.legalName ?? " ")}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-1 text-[12px] text-zinc-400">
                {c.whatsapp && (
                  <p className="flex items-center gap-1.5 truncate">
                    <MessageCircle className="h-3 w-3 shrink-0 text-zinc-600" />
                    {formatPhone(c.whatsapp, c.country) ?? c.whatsapp}
                  </p>
                )}
                {(c.city || c.state) && (
                  <p className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3 w-3 shrink-0 text-zinc-600" />
                    {[c.city, c.state].filter(Boolean).join(" - ")}
                    {c.country === "PT" ? " · Portugal" : ""}
                  </p>
                )}
                {!!c.contactCount && (
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3 w-3 shrink-0 text-zinc-600" />
                    {c.contactCount} pessoa{c.contactCount === 1 ? "" : "s"} de contato
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
        {lado && (
          <AnimatePresence mode="wait">
            <ClientDrawer
              key={selecionado}
              inline
              clientId={selecionado === "novo" ? null : selecionado}
              onClose={fechar}
              onSaved={aplicar}
              onDeleted={(id) => {
                setLista((l) => (l ? l.filter((x) => x.id !== id) : l));
                fechar();
              }}
            />
          </AnimatePresence>
        )}
        </div>
      )}

      <AnimatePresence>
        {!lado && aberto !== null && (
          <ClientDrawer
            key={aberto}
            clientId={aberto === "novo" ? null : aberto}
            onClose={fechar}
            onSaved={aplicar}
            onDeleted={(id) => {
              setLista((l) => (l ? l.filter((x) => x.id !== id) : l));
              fechar();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default function ClientesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      }
    >
      <ClientesConteudo />
    </Suspense>
  );
}
