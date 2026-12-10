import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { leads, searches } from "@/db/schema";
import { count, desc, eq, gte, isNotNull, and } from "drizzle-orm";
import {
  ArrowRight,
  ArrowUpRight,
  Crosshair,
  Flame,
  Globe2,
  MessageCircle,
  Users,
} from "lucide-react";
import { CountUp } from "@/components/count-up";
import { BarsChart, FunnelChart } from "@/components/charts";
import { OpportunityBadge } from "@/components/badges";
import { LEAD_STATUSES } from "@/lib/constants";
import { timeAgo } from "@/lib/format";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-white/[0.06] bg-panel p-5 md:p-6 ${className}`}
    >
      {children}
    </div>
  );
}

export default async function DashboardPage() {
  // O middleware (Edge) só consegue checar a presença do cookie; a validação
  // real da sessão precisa acontecer aqui, antes de qualquer consulta ao banco.
  const me = await getSessionUser();
  if (!me) redirect("/login?next=/");

  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [
    totalRows,
    noSiteRows,
    whatsRows,
    wonRows,
    recentDates,
    statusGroups,
    lastSearches,
    hotLeads,
  ] = await Promise.all([
    db.select({ n: count() }).from(leads),
    db.select({ n: count() }).from(leads).where(eq(leads.opportunity, "no_website")),
    db.select({ n: count() }).from(leads).where(isNotNull(leads.whatsapp)),
    db.select({ n: count() }).from(leads).where(eq(leads.status, "won")),
    db.select({ d: leads.createdAt }).from(leads).where(gte(leads.createdAt, since)),
    db.select({ status: leads.status, n: count() }).from(leads).groupBy(leads.status),
    db.select().from(searches).orderBy(desc(searches.createdAt)).limit(6),
    db
      .select()
      .from(leads)
      .where(and(eq(leads.opportunity, "no_website"), isNotNull(leads.whatsapp)))
      .orderBy(desc(leads.createdAt))
      .limit(6),
  ]);

  const total = totalRows[0]?.n ?? 0;
  const noSite = noSiteRows[0]?.n ?? 0;
  const withWhats = whatsRows[0]?.n ?? 0;
  const won = wonRows[0]?.n ?? 0;

  // Build 14-day series
  const dayMap = new Map<string, number>();
  for (const r of recentDates) {
    const key = r.d.toISOString().slice(0, 10);
    dayMap.set(key, (dayMap.get(key) ?? 0) + 1);
  }
  const series: { label: string; value: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    series.push({
      label: `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
      value: dayMap.get(key) ?? 0,
    });
  }

  const statusCount = new Map(statusGroups.map((g) => [g.status, g.n]));
  const funnel = LEAD_STATUSES.map((s) => ({
    label: s.label,
    value: statusCount.get(s.key) ?? 0,
  }));

  const agora = new Date();
  const horaBr = Number(
    new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" }).format(agora),
  );
  const saudacao = horaBr < 12 ? "Bom dia" : horaBr < 18 ? "Boa tarde" : "Boa noite";
  const primeiroNome = me.name.split(" ")[0];
  const hoje = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  })
    .format(agora)
    .replace(/\./g, "")
    .replace(/,/g, " ·");

  const stats = [
    { label: "Leads capturados", value: total, icon: Users, tone: "text-volt" },
    { label: "Sem site (quentes)", value: noSite, icon: Flame, tone: "text-rose-300" },
    { label: "Com WhatsApp", value: withWhats, icon: MessageCircle, tone: "text-emerald-300" },
    { label: "Negócios fechados", value: won, icon: Crosshair, tone: "text-sky-300" },
  ];

  return (
    <div className="space-y-3">
      {/* Hero */}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <div className="font-mono text-[12px] uppercase tracking-[0.04em] text-zinc-500">{hoje}</div>
          <h1 className="mt-2.5 font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.035em] text-white text-balance md:text-[40px]">
            {saudacao}, {primeiroNome}.
          </h1>
          <p className="mt-2.5 max-w-xl text-[15px] leading-relaxed text-zinc-400">
            <span className="text-zinc-200">{noSite.toLocaleString("pt-BR")}</span> empresas sem site no radar,{" "}
            <span className="text-zinc-200">{withWhats.toLocaleString("pt-BR")}</span> com WhatsApp prontas para a abordagem.
          </p>
        </div>
        <Link
          href="/buscar"
          className="group inline-flex h-11 items-center gap-2 rounded-full bg-volt px-5 text-[13.5px] font-semibold text-onvolt"
        >
          <Crosshair className="h-4 w-4" />
          Nova busca
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div className="h-5" aria-hidden />
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((s, i) => {
          const destaque = i === stats.length - 1;
          return (
            <div
              key={s.label}
              className={`card-hover rounded-2xl p-5 ${
                destaque ? "bg-volt text-onvolt" : "border border-white/[0.06] bg-panel"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[12.5px] font-medium ${destaque ? "" : "text-zinc-500"}`}>{s.label}</span>
                <s.icon className={`h-4 w-4 ${destaque ? "" : s.tone}`} strokeWidth={2} />
              </div>
              <div
                className={`mt-3.5 font-display text-[32px] font-semibold tracking-[-0.03em] md:text-[36px] ${
                  destaque ? "" : "text-white"
                }`}
              >
                <CountUp value={s.value} />
              </div>
              {s.label === "Leads capturados" && total > 0 && (
                <div className="mt-1 font-mono text-[11.5px] text-zinc-500">
                  {Math.round((noSite / Math.max(1, total)) * 100)}% sem site próprio
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-white">
              Captações — últimos 14 dias
            </h2>
            <Globe2 className="h-4 w-4 text-zinc-600" />
          </div>
          <BarsChart data={series} />
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="mb-5 font-display text-[15px] font-semibold text-white">
            Pipeline comercial
          </h2>
          <FunnelChart steps={funnel} />
        </Card>
      </div>

      {/* Lists */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-white">
              Últimas pesquisas
            </h2>
            <Link
              href="/pesquisas"
              className="text-[12px] font-medium text-volt hover:underline"
            >
              Ver todas
            </Link>
          </div>
          {lastSearches.length === 0 ? (
            <EmptyState text="Nenhuma pesquisa ainda. Inicie a primeira varredura." />
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {lastSearches.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/leads?segmento=${encodeURIComponent(s.segment)}&cidade=${encodeURIComponent(
                      // searches.city guarda o rotulo da regiao; leads.city so a cidade.
                      s.city.split(/[,·]/)[0].trim(),
                    )}`}
                    className="group flex items-center gap-3 rounded-lg py-3 transition-colors hover:bg-white/[0.03]"
                  >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      s.status === "done"
                        ? "bg-volt"
                        : s.status === "failed"
                          ? "bg-rose-400"
                          : "animate-pulse bg-amber-300"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-semibold text-zinc-100">
                      {s.segment}
                      <span className="font-normal text-zinc-500">
                        {" "}
                        · {s.city}
                        {s.country === "PT" ? " · PT" : s.state ? ` · ${s.state}` : ""}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-zinc-500">
                      {timeAgo(s.createdAt)} · {s.newCount} novos de {s.resultsCount}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-lg font-bold tabular-nums text-white">
                      {s.resultsCount}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-zinc-600">
                      achados
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-700 transition-colors group-hover:text-volt" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-white">
              Leads quentes — sem site + WhatsApp
            </h2>
            <Link
              href="/leads?oportunidade=no_website"
              className="text-[12px] font-medium text-volt hover:underline"
            >
              Abrir CRM
            </Link>
          </div>
          {hotLeads.length === 0 ? (
            <EmptyState text="Os leads quentes aparecerão aqui após a primeira busca." />
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {hotLeads.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] font-display text-[13px] font-bold text-volt">
                    {l.companyName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/leads?lead=${l.id}`}
                      className="block truncate text-[13.5px] font-semibold text-zinc-100 transition-colors hover:text-volt hover:underline"
                    >
                      {l.companyName}
                    </Link>
                    <div className="mt-0.5 truncate text-[11.5px] text-zinc-500">
                      {l.segment} · {l.city ?? "—"}
                    </div>
                  </div>
                  <OpportunityBadge opportunity={l.opportunity} />
                  {l.whatsapp && (
                    <a
                      href={`https://wa.me/${l.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Abrir WhatsApp"
                      className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 p-2 text-emerald-300 transition-colors hover:bg-emerald-400/20"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-8 text-center text-[13px] text-zinc-500">
      {text}
    </div>
  );
}
