"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, List, Loader2, MapPin, Plus, Video } from "lucide-react";
import { AppointmentDrawer, type Appointment, type Rascunho } from "@/components/appointment-drawer";
import { KINDS, inicioDaSemana, organizarColunas, somarDias, type Kind } from "@/lib/agenda";

const HORA_PX = 52;
const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

const COR: Record<string, string> = {
  sky: "border-sky-400/50 bg-sky-400/[0.14] text-sky-100",
  violet: "border-violet-400/50 bg-violet-400/[0.14] text-violet-100",
  amber: "border-amber-400/50 bg-amber-400/[0.14] text-amber-100",
  volt: "border-volt/60 bg-volt/[0.14] text-zinc-100",
  zinc: "border-white/20 bg-white/[0.07] text-zinc-200",
};
const corDe = (kind: string) => COR[KINDS.find((k) => k.key === kind)?.cor ?? "zinc"];
const rotuloKind = (kind: string) => KINDS.find((k) => k.key === kind)?.label ?? kind;

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
// Kreativ.ae - Digital Agency — Horário de Brasília e de Lisboa lado a lado.
const FUSOS = [
  { rotulo: "BSB", zona: "America/Sao_Paulo" },
  { rotulo: "LIS", zona: "Europe/Lisbon" },
] as const;
const FMT_FUSO = Object.fromEntries(
  FUSOS.map((f) => [f.zona, new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: f.zona })]),
) as Record<string, Intl.DateTimeFormat>;
const horaEm = (d: Date, zona: string) => FMT_FUSO[zona].format(d);
/** "08:00 BSB · 11:00 LIS" */
const nosDoisFusos = (d: Date) => FUSOS.map((f) => `${horaEm(d, f.zona)} ${f.rotulo}`).join(" · ");
const COLUNAS = "grid-cols-[92px_repeat(7,minmax(0,1fr))]";
const mesmoDia = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

type Aberto = { tipo: "novo"; rascunho: Rascunho } | { tipo: "existente"; a: Appointment } | null;

function AgendaConteudo() {
  const sp = useSearchParams();
  const [semana, setSemana] = useState(() => inicioDaSemana(new Date()));
  const [modo, setModo] = useState<"semana" | "lista">("semana");
  const [itens, setItens] = useState<Appointment[] | null>(null);
  const [aberto, setAberto] = useState<Aberto>(null);
  const [agora, setAgora] = useState(() => new Date());
  const grade = useRef<HTMLDivElement>(null);

  // Celular começa na lista (a grade de 7 colunas não cabe).
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setModo("lista");
  }, []);

  // Atalhos vindos do cliente/lead/orçamento: /agenda?novo=1&cliente=…
  useEffect(() => {
    if (sp.get("novo") !== "1") return;
    setAberto({
      tipo: "novo",
      rascunho: {
        clientId: sp.get("cliente"),
        leadId: sp.get("lead"),
        leadName: sp.get("leadNome"),
        quoteId: sp.get("orcamento"),
        title: sp.get("titulo") ?? undefined,
        kind: (KINDS.some((k) => k.key === sp.get("tipo")) ? sp.get("tipo") : undefined) as Kind | undefined,
      },
    });
    window.history.replaceState(null, "", "/agenda");
  }, [sp]);

  const fimPeriodo = useMemo(() => somarDias(semana, modo === "semana" ? 7 : 35), [semana, modo]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ from: semana.toISOString(), to: fimPeriodo.toISOString() });
    const res = await fetch(`/api/appointments?${qs}`, { cache: "no-store" });
    const d = (await res.json()) as { appointments?: Appointment[] };
    setItens(d.appointments ?? []);
  }, [semana, fimPeriodo]);

  useEffect(() => {
    load();
  }, [load]);

  // ?c=<id> abre um compromisso direto (link da ficha do cliente).
  useEffect(() => {
    const id = sp.get("c");
    if (!id) return;
    fetch(`/api/appointments/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { ok: boolean; appointment?: Appointment }) => {
        if (d.ok && d.appointment) {
          setSemana(inicioDaSemana(new Date(d.appointment.startsAt)));
          setAberto({ tipo: "existente", a: d.appointment });
        }
      });
    window.history.replaceState(null, "", "/agenda");
  }, [sp]);

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Abre a grade rolada no começo do expediente (ou perto de agora).
  const carregado = itens !== null;
  useEffect(() => {
    if (modo !== "semana" || !carregado || !grade.current) return;
    const h = Math.max(0, Math.min(new Date().getHours() - 1, 8));
    grade.current.scrollTop = h * HORA_PX;
  }, [modo, carregado]);

  const dias = Array.from({ length: 7 }, (_, i) => somarDias(semana, i));
  const visiveis = (itens ?? []).filter((a) => a.status !== "cancelled" || modo === "lista");

  function novoEm(dia: Date, ev: React.MouseEvent<HTMLDivElement>) {
    const y = ev.clientY - ev.currentTarget.getBoundingClientRect().top;
    const minutos = Math.floor((y / HORA_PX) * 2) * 30; // encaixa de 30 em 30
    const ini = new Date(dia);
    ini.setMinutes(minutos);
    setAberto({ tipo: "novo", rascunho: { startsAt: ini, minutes: 60 } });
  }

  const titulo =
    modo === "semana"
      ? `${dias[0].toLocaleDateString("pt-BR", { day: "numeric", month: "short" })} – ${dias[6].toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })}`
      : `A partir de ${semana.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.02em] text-white md:text-[38px]">Agenda</h1>
          <p className="mt-2 text-[14.5px] text-zinc-400">{titulo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-white/[0.09] p-0.5">
            <button type="button" aria-label="Semana anterior" onClick={() => setSemana((s) => somarDias(s, -7))} className="rounded-full p-2 text-zinc-400 hover:text-white">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setSemana(inicioDaSemana(new Date()))} className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-zinc-300 hover:text-white">
              Hoje
            </button>
            <button type="button" aria-label="Próxima semana" onClick={() => setSemana((s) => somarDias(s, 7))} className="rounded-full p-2 text-zinc-400 hover:text-white">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="flex rounded-full border border-white/[0.09] p-0.5 text-[12px] font-semibold">
            {(
              [
                ["semana", "Semana", CalendarDays],
                ["lista", "Lista", List],
              ] as const
            ).map(([v, t, Icone]) => (
              <button
                key={v}
                type="button"
                onClick={() => setModo(v)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 transition-colors ${modo === v ? "bg-volt text-onvolt" : "text-zinc-400 hover:text-zinc-100"}`}
              >
                <Icone className="h-3.5 w-3.5" />
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setAberto({ tipo: "novo", rascunho: {} })}
            className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt transition-transform hover:scale-[1.03]"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo compromisso
          </button>
        </div>
      </div>

      {itens === null ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      ) : modo === "semana" ? (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-panel">
          {/* Kreativ.ae - Digital Agency — Mesmo espaço da barra de rolagem no topo e na grade: colunas alinhadas. */}
          <div className={`grid ${COLUNAS} overflow-y-hidden border-b border-[var(--agenda-borda)] [scrollbar-gutter:stable]`}>
            <div className="grid grid-cols-2 items-end pb-2.5 pr-2 text-right text-[9.5px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              {FUSOS.map((f) => (
                <span key={f.zona}>{f.rotulo}</span>
              ))}
            </div>
            {dias.map((d, i) => {
              const hoje = mesmoDia(d, agora);
              return (
                <div key={i} className="border-l border-[var(--agenda-borda)] px-2 py-2.5 text-center">
                  <p className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] ${hoje ? "text-volt" : "text-zinc-500"}`}>{DIAS[i]}</p>
                  <p className={`mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full font-display text-[16px] font-bold ${hoje ? "bg-volt text-onvolt" : "text-zinc-200"}`}>
                    {d.getDate()}
                  </p>
                </div>
              );
            })}
          </div>
          <div ref={grade} className="relative max-h-[calc(100vh-280px)] min-h-[420px] overflow-y-auto [scrollbar-gutter:stable]">
            <div className={`grid ${COLUNAS}`} style={{ height: 24 * HORA_PX }}>
              <div className="relative">
                {Array.from({ length: 24 }, (_, h) => {
                  if (h === 0) return null;
                  // Cada linha é uma hora do seu relógio; mostra a mesma hora em Brasília e em Lisboa.
                  const instante = new Date(dias[3]);
                  instante.setHours(h, 0, 0, 0);
                  return (
                    <span
                      key={h}
                      className="absolute inset-x-0 grid -translate-y-1/2 grid-cols-2 pr-2 text-right text-[10.5px] tabular-nums"
                      style={{ top: h * HORA_PX }}
                    >
                      {FUSOS.map((f, i) => (
                        <span key={f.zona} className={i === 0 ? "text-zinc-500" : "text-zinc-600"}>
                          {horaEm(instante, f.zona)}
                        </span>
                      ))}
                    </span>
                  );
                })}
              </div>
              {dias.map((dia, i) => {
                const fimDia = somarDias(dia, 1);
                const doDia = visiveis.filter((a) => new Date(a.startsAt) < fimDia && new Date(a.endsAt) > dia);
                const blocos = organizarColunas(doDia);
                const hoje = mesmoDia(dia, agora);
                return (
                  <div
                    key={i}
                    onClick={(e) => e.target === e.currentTarget && novoEm(dia, e)}
                    className={`agenda-coluna relative cursor-cell border-l ${hoje ? "bg-volt/[0.03]" : i > 4 ? "bg-white/[0.012]" : ""}`}
                    style={{
                      // Kreativ.ae - Digital Agency — Linha de cada hora (e mais fraca na meia hora), na cor do tema.
                      backgroundImage: `repeating-linear-gradient(to bottom, var(--agenda-hora) 0 1px, transparent 1px ${HORA_PX / 2}px, var(--agenda-meia) ${HORA_PX / 2}px calc(${HORA_PX / 2}px + 1px), transparent calc(${HORA_PX / 2}px + 1px) ${HORA_PX}px)`,
                    }}
                  >
                    {hoje && (
                      <div className="pointer-events-none absolute inset-x-0 z-10 h-[2px] bg-volt" style={{ top: ((agora.getHours() * 60 + agora.getMinutes()) / 60) * HORA_PX }}>
                        <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-volt" />
                      </div>
                    )}
                    {blocos.map((a) => {
                      const ini = new Date(a.startsAt);
                      const fim = new Date(a.endsAt);
                      const top = ini < dia ? 0 : ((ini.getHours() * 60 + ini.getMinutes()) / 60) * HORA_PX;
                      const fimMin = fim > fimDia ? 24 * 60 : fim.getHours() * 60 + fim.getMinutes();
                      const altura = Math.max(22, (fimMin / 60) * HORA_PX - top - 2);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setAberto({ tipo: "existente", a })}
                          title={`${nosDoisFusos(ini)} · ${a.title}`}
                          className={`absolute overflow-hidden rounded-[9px] border-l-[3px] px-2 py-1.5 text-left text-[11.5px] leading-tight transition-[filter,transform] hover:-translate-y-px hover:brightness-125 ${corDe(a.kind)} ${a.status === "done" ? "opacity-55" : ""}`}
                          style={{
                            top: top + 1,
                            height: altura,
                            left: `calc(${(a.col / a.cols) * 100}% + 2px)`,
                            width: `calc(${100 / a.cols}% - 4px)`,
                          }}
                        >
                          <p className={`truncate font-semibold ${a.status === "done" ? "line-through" : ""}`}>{a.title}</p>
                          {altura > 34 && (
                            <p className="truncate opacity-75">
                              {FUSOS.map((f) => horaEm(ini, f.zona)).join(" · ")}
                              {a.clientName || a.leadName ? ` · ${a.clientName ?? a.leadName}` : ""}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <PainelLateral itens={visiveis} agora={agora} abrir={(a) => setAberto({ tipo: "existente", a })} />
        </div>
      ) : (
        <Lista itens={visiveis} inicio={semana} agora={agora} abrir={(a) => setAberto({ tipo: "existente", a })} />
      )}

      <AnimatePresence>
        {aberto && (
          <AppointmentDrawer
            key={aberto.tipo === "novo" ? "novo" : aberto.a.id}
            appointment={aberto.tipo === "existente" ? aberto.a : null}
            rascunho={aberto.tipo === "novo" ? aberto.rascunho : undefined}
            onClose={() => setAberto(null)}
            onChanged={load}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ItemAgenda({ a, agora, abrir }: { a: Appointment; agora: Date; abrir: (a: Appointment) => void }) {
  const ini = new Date(a.startsAt);
  const fim = new Date(a.endsAt);
  return (
    <button
      type="button"
      onClick={() => abrir(a)}
      className="card-hover flex w-full gap-3 rounded-xl bg-raised p-3 text-left hover:bg-white/[0.06]"
    >
      <span className={`w-[3px] shrink-0 rounded-full border-l-[3px] ${corDe(a.kind)}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[11.5px] text-zinc-500">
          {mesmoDia(ini, agora) ? "" : `${ini.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" })} · `}
          {hhmm(ini)} – {hhmm(fim)}
        </span>
        <span className="block font-mono text-[10.5px] text-zinc-600">{nosDoisFusos(ini)}</span>
        <span className="mt-0.5 block truncate text-[13.5px] font-semibold text-white">{a.title}</span>
        <span className="block truncate text-[12px] text-zinc-500">
          {[a.clientName ?? a.leadName, rotuloKind(a.kind)].filter(Boolean).join(" · ")}
        </span>
      </span>
    </button>
  );
}
/** Coluna da direita
 (telas largas): o que tem hoje e os próximos compromissos. */
function PainelLateral({
  itens,
  agora,
  abrir,
}: {
  itens: Appointment[];
  agora: Date;
  abrir: (a: Appointment) => void;
}) {
  const ordenados = [...itens]
    .filter((a) => a.status !== "cancelled")
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const deHoje = ordenados.filter((a) => mesmoDia(new Date(a.startsAt), agora));
  const proximos = ordenados.filter((a) => new Date(a.startsAt) > agora && !mesmoDia(new Date(a.startsAt), agora)).slice(0, 4);
  const dia = agora.toLocaleDateString("pt-BR", { weekday: "long" });

  return (
    <aside className="hidden space-y-3 xl:block">
      <section className="rounded-2xl border border-white/[0.07] bg-panel p-5">
        <div className="flex items-center justify-between">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Hoje · {dia}</p>
          <span className="font-mono text-[11.5px] text-zinc-500">
            {deHoje.length} {deHoje.length === 1 ? "evento" : "eventos"}
          </span>
        </div>
        <div className="mt-3.5 space-y-2">
          {deHoje.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] px-3 py-6 text-center text-[12.5px] text-zinc-500">
              Dia livre.
            </p>
          ) : (
            deHoje.map((a) => <ItemAgenda key={a.id} a={a} agora={agora} abrir={abrir} />)
          )}
        </div>
      </section>
      {proximos.length > 0 && (
        <section className="rounded-2xl border border-white/[0.07] bg-panel p-5">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Próximos</p>
          <div className="mt-3.5 space-y-2">
            {proximos.map((a) => (
              <ItemAgenda key={a.id} a={a} agora={agora} abrir={abrir} />
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}

function Lista({
  itens,
  inicio,
  agora,
  abrir,
}: {
  itens: Appointment[];
  inicio: Date;
  agora: Date;
  abrir: (a: Appointment) => void;
}) {
  const grupos = new Map<string, Appointment[]>();
  for (const a of itens) {
    const d = new Date(a.startsAt);
    const chave = new Date(Math.max(d.getTime(), inicio.getTime())).toDateString();
    grupos.set(chave, [...(grupos.get(chave) ?? []), a]);
  }
  if (grupos.size === 0)
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/[0.09] px-6 py-20 text-center">
        <CalendarDays className="h-8 w-8 text-zinc-600" />
        <p className="max-w-sm text-[13.5px] text-zinc-500">Nada agendado nas próximas semanas.</p>
      </div>
    );
  return (
    <div className="space-y-5">
      {[...grupos.entries()].map(([chave, lista]) => {
        const d = new Date(chave);
        const hoje = mesmoDia(d, agora);
        return (
          <section key={chave}>
            <p className={`mb-2 text-[12px] font-semibold uppercase tracking-[0.16em] ${hoje ? "text-volt" : "text-zinc-500"}`}>
              {hoje ? "Hoje · " : ""}
              {d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
            </p>
            <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-panel">
              {lista.map((a) => {
                const ini = new Date(a.startsAt);
                const fim = new Date(a.endsAt);
                const passou = fim < agora;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => abrir(a)}
                    className={`flex w-full items-start gap-3 border-b border-white/[0.05] px-4 py-3 text-left transition-colors last:border-0 hover:bg-white/[0.02] ${passou || a.status !== "scheduled" ? "opacity-60" : ""}`}
                  >
                    <div className="w-[52px] shrink-0 pt-0.5 text-[12.5px] tabular-nums">
                      <p className="font-semibold text-zinc-200">{hhmm(ini)}</p>
                      <p className="text-zinc-600">{hhmm(fim)}</p>
                    </div>
                    <span className={`mt-1 h-8 w-1 shrink-0 rounded-full border-l-[3px] ${corDe(a.kind)}`} />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[14px] font-semibold text-zinc-100 ${a.status === "cancelled" || a.status === "done" ? "line-through" : ""}`}>
                        {a.title}
                      </p>
                      <p className="truncate text-[12px] text-zinc-500">
                        {rotuloKind(a.kind)}
                        {a.clientName || a.leadName ? ` · ${a.clientName ?? a.leadName}` : ""}
                        {a.status === "cancelled" ? " · cancelado" : a.status === "done" ? " · realizado" : ""}
                      </p>
                      <p className="truncate font-mono text-[11px] text-zinc-600">{nosDoisFusos(ini)}</p>
                      {(a.meetingUrl || a.location) && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-zinc-500">
                          {a.meetingUrl ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
                          {a.meetingUrl ? "Online" : a.location}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function AgendaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      }
    >
      <AgendaConteudo />
    </Suspense>
  );
}
