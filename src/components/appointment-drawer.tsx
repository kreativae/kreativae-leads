"use client";

import { Portal, useArmadilhaFoco } from "./ui/overlay";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Loader2,
  MessageCircle,
  Trash2,
  X,
} from "lucide-react";
import { KINDS, type Kind } from "@/lib/agenda";
import { numeroOrcamento } from "@/lib/quotes";

export interface Appointment {
  id: string;
  title: string;
  kind: string;
  status: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  meetingUrl: string | null;
  notes: string | null;
  remindedAt: string | null;
  clientId: string | null;
  leadId: string | null;
  quoteId: string | null;
  clientName: string | null;
  leadName: string | null;
  quoteNumber: number | null;
  quoteTitle: string | null;
}

/** Valores iniciais de um compromisso novo (clique na grade, atalho do cliente…). */
export interface Rascunho {
  startsAt?: Date;
  minutes?: number;
  title?: string;
  kind?: Kind;
  clientId?: string | null;
  leadId?: string | null;
  leadName?: string | null;
  quoteId?: string | null;
}

interface Conflito {
  id: string;
  title: string;
  startsAt: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const dataLocal = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const horaLocal = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function juntar(data: string, hora: string): Date | null {
  const d = new Date(`${data}T${hora}:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}
function proximaHoraCheia(): Date {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d;
}

const DURACOES = [15, 30, 45, 60, 90, 120];

const inputCls =
  "w-full rounded-xl border border-white/[0.09] bg-ink px-3 py-2.5 text-[13.5px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-volt/50";
const labelCls =
  "block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500";

export function AppointmentDrawer({
  appointment,
  rascunho,
  onClose,
  onChanged,
}: {
  appointment: Appointment | null;
  rascunho?: Rascunho;
  onClose: () => void;
  onChanged: () => void;
}) {
  const novo = !appointment;
  // Kreativ.ae - Digital Agency — Esc fecha, como nos outros painéis.
  const painel = useRef<HTMLElement>(null);
  useArmadilhaFoco(painel, true, onClose);
  const inicio0 = appointment
    ? new Date(appointment.startsAt)
    : (rascunho?.startsAt ?? proximaHoraCheia());
  const min0 = appointment
    ? Math.round(
        (new Date(appointment.endsAt).getTime() - inicio0.getTime()) / 60000,
      )
    : (rascunho?.minutes ?? 60);

  const [title, setTitle] = useState(
    appointment?.title ?? rascunho?.title ?? "",
  );
  const [kind, setKind] = useState<string>(
    appointment?.kind ?? rascunho?.kind ?? "meeting",
  );
  const [data, setData] = useState(dataLocal(inicio0));
  const [hora, setHora] = useState(horaLocal(inicio0));
  const [minutos, setMinutos] = useState(min0);
  const [location, setLocation] = useState(appointment?.location ?? "");
  const [meetingUrl, setMeetingUrl] = useState(appointment?.meetingUrl ?? "");
  const [notes, setNotes] = useState(appointment?.notes ?? "");
  const [clientId, setClientId] = useState(
    appointment?.clientId ?? rascunho?.clientId ?? "",
  );
  const [quoteId, setQuoteId] = useState(
    appointment?.quoteId ?? rascunho?.quoteId ?? "",
  );
  const leadId = appointment?.leadId ?? rascunho?.leadId ?? null;
  const leadName = appointment?.leadName ?? rascunho?.leadName ?? null;

  const [clientes, setClientes] = useState<{ id: string; name: string }[]>([]);
  const [orcamentos, setOrcamentos] = useState<
    { id: string; number: number; code?: string | null; title: string }[]
  >([]);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [conflitos, setConflitos] = useState<Conflito[]>([]);
  // Novo já gravado (ficou aberto só pra mostrar o conflito): não grava de novo.
  const [gravado, setGravado] = useState(false);

  useEffect(() => {
    fetch("/api/clients?status=active", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { clients?: { id: string; name: string }[] }) =>
        setClientes(d.clients ?? []),
      )
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!clientId) {
      setOrcamentos([]);
      return;
    }
    fetch(`/api/quotes?clientId=${clientId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { quotes?: { id: string; number: number; code?: string | null; title: string }[] }) =>
        setOrcamentos(d.quotes ?? []),
      )
      .catch(() => {});
  }, [clientId]);

  const inicio = juntar(data, hora);
  const fim = inicio ? new Date(inicio.getTime() + minutos * 60000) : null;
  // Se o cliente escolhido já tiver outro cliente, o orçamento antigo não vale.
  const quoteValido = orcamentos.some((q) => q.id === quoteId) ? quoteId : "";

  async function chamar(metodo: string, url: string, body?: unknown) {
    const res = await fetch(url, {
      method: metodo,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return (await res.json().catch(() => ({ ok: false }))) as {
      ok: boolean;
      error?: string;
      conflicts?: Conflito[];
      waUrl?: string;
    };
  }

  async function salvar() {
    if (!inicio || !fim) {
      setErro("Data ou hora inválida.");
      return;
    }
    setSalvando("salvar");
    setErro(null);
    try {
      const body = {
        title,
        kind,
        startsAt: inicio.toISOString(),
        endsAt: fim.toISOString(),
        location,
        meetingUrl,
        notes,
        clientId: clientId || null,
        quoteId: quoteValido || null,
        ...(novo ? { leadId } : {}),
      };
      const d = novo
        ? await chamar("POST", "/api/appointments", body)
        : await chamar("PATCH", `/api/appointments/${appointment.id}`, body);
      if (!d.ok) {
        setErro(d.error ?? "Não foi possível salvar.");
        return;
      }
      onChanged();
      if (novo) setGravado(true);
      if (d.conflicts?.length) setConflitos(d.conflicts);
      else onClose();
    } finally {
      setSalvando(null);
    }
  }

  async function status(s: "done" | "cancelled" | "scheduled") {
    if (!appointment) return;
    setSalvando(s);
    const d = await chamar("PATCH", `/api/appointments/${appointment.id}`, {
      status: s,
    });
    setSalvando(null);
    if (!d.ok) return setErro(d.error ?? "Falhou.");
    onChanged();
    onClose();
  }

  async function confirmarWhatsapp() {
    if (!appointment) return;
    setSalvando("wa");
    setErro(null);
    const aba = window.open("about:blank", "_blank");
    const d = await chamar(
      "POST",
      `/api/appointments/${appointment.id}/remind`,
    );
    setSalvando(null);
    if (!d.ok || !d.waUrl) {
      aba?.close();
      return setErro(d.error ?? "Falhou.");
    }
    if (aba) aba.location.href = d.waUrl;
    else window.location.href = d.waUrl;
    onChanged();
  }

  async function excluir() {
    if (!appointment || !confirm("Excluir este compromisso?")) return;
    setSalvando("del");
    const d = await chamar("DELETE", `/api/appointments/${appointment.id}`);
    setSalvando(null);
    if (!d.ok) return setErro(d.error ?? "Falhou.");
    onChanged();
    onClose();
  }

  const agendado = !appointment || appointment.status === "scheduled";

  const conteudo = (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-[var(--scrim)] backdrop-blur-[3px]"
      />
      <motion.aside
        ref={painel}
        data-kr-overlay
        aria-modal="true"
        tabIndex={-1}
        initial={{ x: 24, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 24, opacity: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="kr-sheet fixed z-[71] flex flex-col bg-sheet outline-none"
        role="dialog"
        aria-label={novo ? "Novo compromisso" : "Compromisso"}
      >
        <div className="flex items-start gap-4 border-b border-white/[0.07] p-5 md:p-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-volt/25 bg-volt/[0.07] text-volt">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
              {novo
                ? "Novo compromisso"
                : appointment.status === "done"
                  ? "Realizado"
                  : appointment.status === "cancelled"
                    ? "Cancelado"
                    : "Agendado"}
            </p>
            <h2 className="truncate font-display text-xl font-bold text-white">
              {title || "Sem título"}
            </h2>
            {appointment?.remindedAt && (
              <p className="text-[12px] text-zinc-500">
                Confirmação enviada{" "}
                {new Date(appointment.remindedAt).toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar (Esc)"
            title="Fechar (Esc)"
            className="text-zinc-500 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <fieldset
          disabled={gravado}
          className="flex-1 space-y-4 overflow-y-auto p-5 md:p-6"
        >
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => setKind(k.key)}
                className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  kind === k.key
                    ? "border-volt bg-volt text-onvolt"
                    : "border-white/[0.09] text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <label className="block">
            <span className={labelCls}>Título</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Briefing do site"
              autoFocus={novo}
              className={`${inputCls} mt-1.5`}
            />
          </label>

          <div className="grid grid-cols-[1fr_110px] gap-3 sm:grid-cols-[1fr_110px_130px]">
            <label>
              <span className={labelCls}>Data</span>
              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={`${inputCls} mt-1.5`}
              />
            </label>
            <label>
              <span className={labelCls}>Início</span>
              <input
                type="time"
                step={300}
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className={`${inputCls} mt-1.5`}
              />
            </label>
            <label className="col-span-2 sm:col-span-1">
              <span className={labelCls}>Duração</span>
              <select
                value={minutos}
                onChange={(e) => setMinutos(Number(e.target.value))}
                className={`${inputCls} mt-1.5`}
              >
                {[...new Set([...DURACOES, minutos])]
                  .sort((a, b) => a - b)
                  .map((m) => (
                    <option key={m} value={m}>
                      {m < 60
                        ? `${m} min`
                        : m % 60
                          ? `${Math.floor(m / 60)}h${pad(m % 60)}`
                          : `${m / 60}h`}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {fim && inicio && (
            <p className="-mt-2 text-[12px] text-zinc-500">
              Termina às {horaLocal(fim)}
              {dataLocal(fim) !== dataLocal(inicio)
                ? ` de ${fim.toLocaleDateString("pt-BR")}`
                : ""}
              .
            </p>
          )}
          {/* Kreativ.ae - Digital Agency — O mesmo horário em Brasília e em Lisboa. */}
          {fim && inicio && (
            <p className="-mt-2 font-mono text-[11.5px] text-zinc-500">
              {[
                ["Brasília", "America/Sao_Paulo"],
                ["Lisboa", "Europe/Lisbon"],
              ]
                .map(([nome, zona]) => {
                  const f = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zona });
                  return `${nome} ${f.format(inicio)}–${f.format(fim)}`;
                })
                .join(" · ")}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={labelCls}>Local</span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Endereço ou “escritório”"
                className={`${inputCls} mt-1.5`}
              />
            </label>
            <label>
              <span className={labelCls}>Link (Meet, Zoom…)</span>
              <input
                value={meetingUrl}
                onChange={(e) => setMeetingUrl(e.target.value)}
                placeholder="https://"
                className={`${inputCls} mt-1.5`}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={labelCls}>Cliente</span>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={`${inputCls} mt-1.5`}
              >
                <option value="">Nenhum</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={labelCls}>Orçamento</span>
              <select
                value={quoteValido}
                onChange={(e) => setQuoteId(e.target.value)}
                disabled={!clientId || orcamentos.length === 0}
                className={`${inputCls} mt-1.5 disabled:opacity-50`}
              >
                <option value="">
                  {clientId
                    ? orcamentos.length
                      ? "Nenhum"
                      : "Sem orçamentos"
                    : "Escolha o cliente"}
                </option>
                {orcamentos.map((q) => (
                  <option key={q.id} value={q.id}>
                    {numeroOrcamento(q.number, q.code)} · {q.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {leadId && (
            <p className="text-[12.5px] text-zinc-400">
              Lead:{" "}
              <Link
                href={`/leads?lead=${leadId}`}
                className="font-semibold text-zinc-200 hover:text-volt"
              >
                {leadName ?? "abrir"}
              </Link>
            </p>
          )}

          <label className="block">
            <span className={labelCls}>Anotações</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              placeholder="Pauta, o que levar, combinados…"
              className={`${inputCls} mt-1.5 resize-y`}
            />
          </label>

          {conflitos.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-3 text-[12.5px] text-amber-200"
            >
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" /> Salvo, mas bate com
                outro horário:
              </p>
              <ul className="mt-1 space-y-0.5">
                {conflitos.map((c) => (
                  <li key={c.id}>
                    {horaLocal(new Date(c.startsAt))} · {c.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {erro && <p className="text-[12.5px] text-rose-300">{erro}</p>}
        </fieldset>

        <div className="space-y-2 border-t border-white/[0.07] p-4 md:px-6">
          <div className="flex flex-wrap gap-2">
            {gravado ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt"
              >
                <Check className="h-3.5 w-3.5" />
                Fechar
              </button>
            ) : (
              <button
                type="button"
                onClick={salvar}
                disabled={!!salvando}
                className="inline-flex items-center gap-1.5 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt disabled:opacity-50"
              >
                {salvando === "salvar" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {novo ? "Agendar" : "Salvar"}
              </button>
            )}
            {appointment && agendado && (
              <button
                type="button"
                onClick={confirmarWhatsapp}
                disabled={!!salvando}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 hover:text-white"
              >
                {salvando === "wa" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MessageCircle className="h-3.5 w-3.5" />
                )}
                Confirmar no WhatsApp
              </button>
            )}
          </div>
          {appointment && (
            <div className="flex flex-wrap gap-2 text-[12px]">
              {agendado ? (
                <>
                  <button
                    type="button"
                    onClick={() => status("done")}
                    disabled={!!salvando}
                    className="rounded-full border border-volt/30 px-3 py-1.5 font-semibold text-volt"
                  >
                    Marcar realizado
                  </button>
                  <button
                    type="button"
                    onClick={() => status("cancelled")}
                    disabled={!!salvando}
                    className="rounded-full border border-white/[0.09] px-3 py-1.5 font-semibold text-zinc-400 hover:text-white"
                  >
                    Cancelar compromisso
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => status("scheduled")}
                  disabled={!!salvando}
                  className="rounded-full border border-white/[0.09] px-3 py-1.5 font-semibold text-zinc-400 hover:text-white"
                >
                  Voltar para agendado
                </button>
              )}
              <button
                type="button"
                onClick={excluir}
                disabled={!!salvando}
                className="ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold text-zinc-500 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" /> Excluir
              </button>
            </div>
          )}
        </div>
      </motion.aside>
    </>
  );
  return <Portal>{conteudo}</Portal>;
}
