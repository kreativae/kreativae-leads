/* Kreativ.ae - Digital Agency — Início "Hoje": a fila do que pede você agora,
   a agenda do dia e onde estão os leads. */
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, count, desc, eq, gt, gte, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";
import { ArrowRight, CalendarDays, FileSignature, Flame, MessageCircle, RotateCcw, Send } from "lucide-react";
import { db } from "@/db";
import { appointments, clients, contracts, conversations, leads, quotes } from "@/db/schema";
import { LEAD_STATUSES } from "@/lib/constants";
import { formatarMoeda, numeroOrcamento } from "@/lib/quotes";
import { timeAgo } from "@/lib/format";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const FUSO = "America/Sao_Paulo";
const DIA = 24 * 60 * 60 * 1000;

type ItemFila = {
  key: string;
  icon: typeof Flame;
  tom: "volt" | "ink" | "neutro";
  titulo: string;
  sub: string;
  acao: string;
  href: string;
};

const TIPO_COMPROMISSO: Record<string, string> = {
  meeting: "Reunião",
  call: "Ligação",
  visit: "Visita",
  delivery: "Entrega",
  task: "Tarefa",
};

/** Cores do trilho por etapa (claro e escuro usam tokens). */
const COR_ETAPA: Record<string, string> = {
  new: "bg-zinc-700",
  scheduled: "bg-zinc-500",
  contacted: "bg-zinc-300",
  negotiating: "bg-white",
  won: "bg-[#d1f64b]",
};

export default async function HojePage() {
  // O middleware (Edge) só confere se o cookie existe; a sessão é validada aqui.
  const me = await getSessionUser();
  if (!me) redirect("/login?next=/");

  const agora = new Date();
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
  const inicioDia = new Date(`${ymd}T00:00:00-03:00`);
  const fimDia = new Date(inicioDia.getTime() + DIA);
  const tresDias = new Date(agora.getTime() - 3 * DIA);

  const [
    statusGroups,
    prontosRows,
    propostasAbertasRows,
    aprovadasSemContrato,
    naoLidas,
    propostasParadas,
    followUps,
    quentes,
    agendaHoje,
  ] = await Promise.all([
    db.select({ status: leads.status, n: count() }).from(leads).groupBy(leads.status),
    db
      .select({ n: count() })
      .from(leads)
      .where(and(eq(leads.status, "new"), eq(leads.opportunity, "no_website"), isNotNull(leads.whatsapp))),
    db.select({ n: count() }).from(quotes).where(eq(quotes.status, "sent")),
    db
      .select({
        id: quotes.id,
        number: quotes.number,
        code: quotes.code,
        title: quotes.title,
        clientId: quotes.clientId,
        clientName: clients.name,
        total: quotes.totalOneTimeCents,
        currency: quotes.currency,
      })
      .from(quotes)
      .innerJoin(clients, eq(clients.id, quotes.clientId))
      .leftJoin(contracts, and(eq(contracts.quoteId, quotes.id), ne(contracts.status, "cancelled")))
      .where(and(eq(quotes.status, "approved"), isNull(contracts.id)))
      .orderBy(desc(quotes.updatedAt))
      .limit(3),
    db
      .select({
        id: conversations.id,
        nome: sql<string | null>`coalesce(${leads.companyName}, ${conversations.contactName})`,
        telefone: conversations.contactPhone,
        n: conversations.unreadCount,
        preview: conversations.lastMessagePreview,
      })
      .from(conversations)
      .leftJoin(leads, eq(leads.id, conversations.leadId))
      .where(gt(conversations.unreadCount, 0))
      .orderBy(desc(conversations.lastMessageAt))
      .limit(3),
    db
      .select({ id: quotes.id, number: quotes.number, code: quotes.code, clientName: clients.name, updatedAt: quotes.updatedAt })
      .from(quotes)
      .innerJoin(clients, eq(clients.id, quotes.clientId))
      .where(and(eq(quotes.status, "sent"), lt(quotes.updatedAt, tresDias)))
      .orderBy(asc(quotes.updatedAt))
      .limit(2),
    db
      .select({ id: leads.id, companyName: leads.companyName, updatedAt: leads.updatedAt })
      .from(leads)
      .where(and(eq(leads.status, "contacted"), lt(leads.updatedAt, tresDias)))
      .orderBy(asc(leads.updatedAt))
      .limit(3),
    db
      .select({ id: leads.id, companyName: leads.companyName, segment: leads.segment, city: leads.city })
      .from(leads)
      .where(and(eq(leads.status, "new"), eq(leads.opportunity, "no_website"), isNotNull(leads.whatsapp)))
      .orderBy(desc(leads.createdAt))
      .limit(3),
    db
      .select({
        id: appointments.id,
        title: appointments.title,
        kind: appointments.kind,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
      })
      .from(appointments)
      .where(and(eq(appointments.status, "scheduled"), gte(appointments.startsAt, inicioDia), lt(appointments.startsAt, fimDia)))
      .orderBy(asc(appointments.startsAt))
      .limit(8),
  ]);

  const porStatus = new Map(statusGroups.map((g) => [g.status, g.n]));
  const ativos = LEAD_STATUSES.filter((s) => s.key !== "lost");
  const noPipeline = ativos.reduce((t, s) => t + (porStatus.get(s.key) ?? 0), 0);
  const negociando = porStatus.get("negotiating") ?? 0;
  const fechados = porStatus.get("won") ?? 0;
  const prontos = prontosRows[0]?.n ?? 0;
  const propostasAbertas = propostasAbertasRows[0]?.n ?? 0;

  const fila: ItemFila[] = [
    ...aprovadasSemContrato.map((q) => ({
      key: "q" + q.id,
      icon: FileSignature,
      tom: "volt" as const,
      titulo: `${q.clientName} aprovou a proposta`,
      sub: `${numeroOrcamento(q.number, q.code)} · ${q.title} · ${formatarMoeda(q.total, q.currency)} · falta o contrato`,
      acao: "Gerar contrato",
      href: `/contratos?novo=1&cliente=${q.clientId}&orcamento=${q.id}`,
    })),
    ...naoLidas.map((c) => ({
      key: "c" + c.id,
      icon: MessageCircle,
      tom: "ink" as const,
      titulo: `${c.nome ?? `+${c.telefone}`} mandou ${c.n} mensage${c.n > 1 ? "ns" : "m"}`,
      sub: c.preview ? `“${c.preview.slice(0, 90)}”` : "Sem resposta ainda",
      acao: "Responder",
      href: "/conversas",
    })),
    ...propostasParadas.map((q) => ({
      key: "p" + q.id,
      icon: Send,
      tom: "neutro" as const,
      titulo: `Proposta para ${q.clientName} sem resposta`,
      sub: `${numeroOrcamento(q.number, q.code)} enviada ${timeAgo(q.updatedAt)}`,
      acao: "Cobrar retorno",
      href: `/orcamentos/${q.id}`,
    })),
    ...followUps.map((l) => ({
      key: "f" + l.id,
      icon: RotateCcw,
      tom: "neutro" as const,
      titulo: `Follow-up com ${l.companyName}`,
      sub: `Contatado ${timeAgo(l.updatedAt)} e parado desde então`,
      acao: "Abrir ficha",
      href: `/leads?lead=${l.id}`,
    })),
    ...quentes.map((l) => ({
      key: "h" + l.id,
      icon: Flame,
      tom: "neutro" as const,
      titulo: `Abordar ${l.companyName}`,
      sub: `${[l.segment, l.city].filter(Boolean).join(" · ")} · sem site, com WhatsApp`,
      acao: "Abordar",
      href: `/leads?lead=${l.id}`,
    })),
  ].slice(0, 8);

  const horaBr = Number(new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", hour12: false, timeZone: FUSO }).format(agora));
  const saudacao = horaBr < 12 ? "Bom dia" : horaBr < 18 ? "Boa tarde" : "Boa noite";
  const primeiroNome = me.name.split(" ")[0];
  const dataHoje = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: FUSO }).format(agora);
  const hora = (d: Date) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO }).format(d);

  const kpis = [
    { label: "No pipeline", valor: noPipeline, sub: "leads ativos", href: "/leads" },
    { label: "Prontos para abordar", valor: prontos, sub: "sem site, com WhatsApp", href: "/leads?oportunidade=no_website" },
    { label: "Negociando", valor: negociando, sub: "em conversa de proposta", href: "/crm" },
    { label: "Propostas abertas", valor: propostasAbertas, sub: "esperando o cliente", href: "/orcamentos" },
  ];

  const totalBarra = ativos.reduce((t, s) => t + (porStatus.get(s.key) ?? 0), 0) || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <div className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-zinc-500">{dataHoje}</div>
          <h1 className="mt-2 font-display text-[36px] font-semibold leading-[1.05] tracking-[-0.02em] text-white md:text-[46px]">
            {saudacao}, {primeiroNome}.
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-zinc-400">
            {fila.length === 0 ? (
              "Nada pendente agora. Bom momento para prospectar."
            ) : (
              <>
                <span className="font-semibold text-white">{fila.length} coisa{fila.length > 1 ? "s" : ""}</span> pede
                {fila.length > 1 ? "m" : ""} você hoje
                {agendaHoje.length > 0 && (
                  <>
                    , e há <span className="font-semibold text-white">{agendaHoje.length}</span> compromisso
                    {agendaHoje.length > 1 ? "s" : ""} na agenda
                  </>
                )}
                .
              </>
            )}
          </p>
        </div>
        <Link href="/buscar" className="kr-btn kr-btn-sec">
          Nova busca
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Faixa de números: o último é o resultado, em tinta e volt. */}
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-white/[0.08] bg-panel md:grid-cols-5">
        {kpis.map((k, i) => (
          <Link
            key={k.label}
            href={k.href}
            className={`group px-5 py-4 hover:bg-raised ${i > 0 ? "md:border-l" : ""} ${i % 2 === 1 ? "border-l md:border-l" : ""} ${i > 1 ? "border-t md:border-t-0" : ""} border-white/[0.08]`}
          >
            <div className="text-[12.5px] text-zinc-500">{k.label}</div>
            <div className="mt-1 font-display text-[34px] font-semibold leading-none tracking-[-0.01em] text-white tabular-nums">
              {k.valor.toLocaleString("pt-BR")}
            </div>
            <div className="mt-1.5 text-[12px] text-zinc-500">{k.sub}</div>
          </Link>
        ))}
        <Link href="/clientes" className="col-span-2 bg-[#0f100c] px-5 py-4 text-[#f2f2ec] md:col-span-1 [html:not(.light)_&]:bg-[#1c2010]">
          <div className="text-[12.5px] text-[#9ea195]">Fechados</div>
          <div className="mt-1 font-display text-[34px] font-semibold leading-none text-[#d1f64b] tabular-nums">{fechados.toLocaleString("pt-BR")}</div>
          <div className="mt-1.5 text-[12px] text-[#9ea195]">viraram cliente</div>
        </Link>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
        {/* Fila de hoje */}
        <section className="rounded-2xl border border-white/[0.08] bg-panel">
          <div className="flex items-baseline justify-between px-5 pb-3 pt-5">
            <h2 className="text-[16px] font-semibold text-white">Fila de hoje</h2>
            <span className="text-[12.5px] text-zinc-500">do mais urgente ao menos</span>
          </div>
          {fila.length === 0 ? (
            <div className="px-5 pb-8 pt-4 text-[13.5px] text-zinc-500">
              Tudo em dia. Quando um cliente aprovar uma proposta, mandar mensagem ou um lead esfriar, aparece aqui.
            </div>
          ) : (
            <ul>
              {fila.map((f) => (
                <li key={f.key} className="flex items-center gap-3.5 border-t border-white/[0.07] px-5 py-3.5">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
                      f.tom === "volt"
                        ? "bg-[#d1f64b] text-[#0f100c]"
                        : f.tom === "ink"
                          ? "bg-white text-ink"
                          : "bg-raised text-zinc-300"
                    }`}
                  >
                    <f.icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold text-white">{f.titulo}</div>
                    <div className="truncate text-[12.5px] text-zinc-500">{f.sub}</div>
                  </div>
                  <Link href={f.href} className={`kr-btn h-9 shrink-0 px-3.5 text-[13px] ${f.tom === "volt" ? "kr-btn-pri" : "kr-btn-sec"}`}>
                    {f.acao}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-5">
          {/* Agenda de hoje */}
          <section className="rounded-2xl border border-white/[0.08] bg-panel p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[16px] font-semibold text-white">Agenda de hoje</h2>
              <Link href="/agenda" className="text-[12.5px] font-semibold text-volt hover:underline">
                Ver semana
              </Link>
            </div>
            {agendaHoje.length === 0 ? (
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-white/[0.12] px-4 py-4 text-[13px] text-zinc-500">
                <CalendarDays className="h-4 w-4 shrink-0" />
                Dia livre.
                <Link href="/agenda?novo=1" className="ml-auto font-semibold text-zinc-200 hover:text-white">
                  Marcar algo
                </Link>
              </div>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {agendaHoje.map((a) => {
                  const agoraAqui = a.startsAt <= agora && a.endsAt > agora;
                  return (
                    <li key={a.id}>
                      <Link
                        href="/agenda"
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${agoraAqui ? "bg-[#d1f64b] text-[#0f100c]" : "hover:bg-raised"}`}
                      >
                        <span className={`w-12 font-mono text-[12px] ${agoraAqui ? "" : "text-zinc-500"}`}>{hora(a.startsAt)}</span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[13.5px] font-semibold ${agoraAqui ? "" : "text-white"}`}>{a.title}</span>
                          <span className={`block text-[12px] ${agoraAqui ? "opacity-70" : "text-zinc-500"}`}>
                            {TIPO_COMPROMISSO[a.kind] ?? "Compromisso"} · até {hora(a.endsAt)}
                            {agoraAqui && " · agora"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Onde estão os leads */}
          <section className="rounded-2xl border border-white/[0.08] bg-panel p-5">
            <h2 className="text-[16px] font-semibold text-white">Onde estão os leads</h2>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-raised">
              {ativos.map((s) => {
                const n = porStatus.get(s.key) ?? 0;
                return n > 0 ? (
                  <div
                    key={s.key}
                    title={`${s.label}: ${n}`}
                    className={`${COR_ETAPA[s.key] ?? "bg-zinc-600"} border-r-2 border-panel last:border-r-0`}
                    style={{ width: `${(n / totalBarra) * 100}%` }}
                  />
                ) : null;
              })}
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">
              {ativos.map((s) => (
                <li key={s.key}>
                  <Link href={`/leads`} className="flex items-center gap-2 text-[13px]">
                    <span className={`h-2.5 w-2.5 rounded-[3px] ${COR_ETAPA[s.key] ?? "bg-zinc-600"}`} />
                    <span className="flex-1 text-zinc-400">{s.label}</span>
                    <span className="font-display text-[13.5px] font-semibold text-white tabular-nums">{(porStatus.get(s.key) ?? 0).toLocaleString("pt-BR")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
