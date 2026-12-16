"use client";
/* Kreativ.ae - Digital Agency — Geral do cliente na ficha: totais e tudo o que
   está ligado a ele (orçamentos, faturas e contratos), com atalho para cada um. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { FileSignature, FileText, Plus, Receipt } from "lucide-react";
import { formatarMoeda, numeroOrcamento } from "@/lib/quotes";
import { STATUS_UI } from "@/lib/quotes-ui";
import { CONTRACT_STATUS_LABEL, numeroContrato, type ContractStatus } from "@/lib/contracts";

interface Geral {
  quotes: {
    id: string;
    number: number;
    code: string | null;
    title: string;
    status: string;
    currency: string;
    totalOneTimeCents: number;
    totalMonthlyCents: number;
    totalYearlyCents: number;
    createdAt: string;
  }[];
  invoices: {
    id: string;
    code: string;
    status: string;
    currency: string;
    totalCents: number;
    issuedOn: string;
    dueOn: string | null;
  }[];
  contracts: { id: string; number: number; title: string; status: string; createdAt: string }[];
  totais: Record<string, { aprovado: number; faturado: number; recebido: number; emAberto: number }>;
}

const FATURA_UI: Record<string, { label: string; cls: string }> = {
  issued: { label: "Em aberto", cls: "border-amber-400/30 text-amber-300" },
  paid: { label: "Paga", cls: "border-volt/40 bg-volt/[0.08] text-volt" },
  cancelled: { label: "Anulada", cls: "border-white/10 text-zinc-500 line-through" },
};
const CONTRATO_CLS: Record<string, string> = {
  draft: "border-white/10 text-zinc-400",
  sent: "border-sky-400/30 bg-sky-400/[0.07] text-sky-300",
  accepted: "border-volt/40 bg-volt/[0.08] text-volt",
  signed: "border-volt/40 bg-volt/[0.08] text-volt",
  cancelled: "border-white/10 text-zinc-500 line-through",
};

function data(d: string): string {
  const dt = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d);
  return dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

function Selo({ label, cls }: { label: string; cls: string }) {
  return <span className={`shrink-0 rounded-full border px-2 py-px text-[10.5px] font-semibold ${cls}`}>{label}</span>;
}

function Bloco({
  titulo,
  icone: Icone,
  qtd,
  acoes,
  vazio,
  children,
}: {
  titulo: string;
  icone: typeof FileText;
  qtd: number;
  acoes: React.ReactNode;
  vazio: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.015]">
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-zinc-200">
          <Icone className="h-3.5 w-3.5 text-zinc-500" />
          {titulo}
          <span className="tabular-nums text-zinc-500">{qtd}</span>
        </p>
        <div className="flex items-center gap-1.5">{acoes}</div>
      </div>
      {qtd === 0 ? (
        <p className="border-t border-white/[0.05] px-3 py-2.5 text-[12px] text-zinc-600">{vazio}</p>
      ) : (
        <ul className="max-h-[232px] divide-y divide-white/[0.05] overflow-y-auto border-t border-white/[0.05]">
          {children}
        </ul>
      )}
    </div>
  );
}

const linkCls =
  "flex items-center gap-2 px-3 py-2 text-[12.5px] text-zinc-300 transition-colors hover:bg-white/[0.03] hover:text-white";
const botaoCls =
  "inline-flex items-center gap-1 rounded-full border border-white/[0.09] px-2.5 py-1 text-[11.5px] font-semibold text-zinc-400 hover:text-white";

export function ClienteGeral({ clientId }: { clientId: string }) {
  const [g, setG] = useState<Geral | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    // A ficha monta este bloco com key={clientId}: cada cliente começa do zero.
    let vivo = true;
    fetch(`/api/clients/${clientId}/geral`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return;
        if (d.ok) setG(d as Geral);
        else setErro(true);
      })
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [clientId]);

  if (erro) return <p className="text-[12.5px] text-zinc-500">Não foi possível carregar o geral do cliente.</p>;
  if (!g)
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded-xl bg-white/[0.03]" />
        ))}
      </div>
    );

  const moedas = Object.entries(g.totais).filter(([, v]) => v.aprovado || v.faturado);

  return (
    <div className="space-y-2.5">
      {moedas.map(([moeda, v]) => (
        <dl key={moeda} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              ["Aprovado", v.aprovado, "text-zinc-100"],
              ["Faturado", v.faturado, "text-zinc-100"],
              ["Recebido", v.recebido, "text-volt"],
              ["Em aberto", v.emAberto, v.emAberto > 0 ? "text-amber-300" : "text-zinc-500"],
            ] as const
          ).map(([rotulo, valor, cor]) => (
            <div key={rotulo} className="rounded-xl border border-white/[0.07] px-3 py-2">
              <dt className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">{rotulo}</dt>
              <dd className={`mt-0.5 text-[14px] font-semibold tabular-nums ${cor}`}>{formatarMoeda(valor, moeda)}</dd>
            </div>
          ))}
        </dl>
      ))}

      <Bloco
        titulo="Orçamentos"
        icone={FileText}
        qtd={g.quotes.length}
        vazio="Nenhum orçamento ainda."
        acoes={
          <Link href={`/orcamentos/novo?cliente=${clientId}`} className={botaoCls}>
            <Plus className="h-3 w-3" />
            Novo
          </Link>
        }
      >
        {g.quotes.map((q) => {
          const st = STATUS_UI[q.status] ?? STATUS_UI.draft;
          const recorrente = q.totalMonthlyCents
            ? ` + ${formatarMoeda(q.totalMonthlyCents, q.currency)}/mês`
            : q.totalYearlyCents
              ? ` + ${formatarMoeda(q.totalYearlyCents, q.currency)}/ano`
              : "";
          return (
            <li key={q.id}>
              <Link href={`/orcamentos/${q.id}`} className={linkCls}>
                <span className="w-[62px] shrink-0 tabular-nums text-zinc-500">{numeroOrcamento(q.number, q.code)}</span>
                <span className="min-w-0 flex-1 truncate">{q.title}</span>
                <span className="shrink-0 tabular-nums text-zinc-400">
                  {formatarMoeda(q.totalOneTimeCents, q.currency)}
                  {recorrente}
                </span>
                <Selo {...st} />
              </Link>
            </li>
          );
        })}
      </Bloco>

      <Bloco
        titulo="Faturas"
        icone={Receipt}
        qtd={g.invoices.length}
        vazio="Nenhuma fatura. Ela sai de um orçamento aprovado."
        acoes={
          <Link href="/faturas?novo=1" className={botaoCls}>
            <Plus className="h-3 w-3" />
            Nova
          </Link>
        }
      >
        {g.invoices.map((f) => {
          const st = FATURA_UI[f.status] ?? FATURA_UI.issued;
          return (
            <li key={f.id}>
              <Link href={`/fatura/${f.id}`} className={linkCls}>
                <span className="w-[62px] shrink-0 tabular-nums text-zinc-500">#{f.code}</span>
                <span className="min-w-0 flex-1 truncate text-zinc-400">
                  {data(f.issuedOn)}
                  {f.status === "issued" && f.dueOn ? ` · vence ${data(f.dueOn)}` : ""}
                </span>
                <span className="shrink-0 tabular-nums text-zinc-300">{formatarMoeda(f.totalCents, f.currency)}</span>
                <Selo {...st} />
              </Link>
            </li>
          );
        })}
      </Bloco>

      <Bloco
        titulo="Contratos"
        icone={FileSignature}
        qtd={g.contracts.length}
        vazio="Nenhum contrato ainda."
        acoes={
          <Link href={`/contratos?novo=1&cliente=${clientId}`} className={botaoCls}>
            <Plus className="h-3 w-3" />
            Novo
          </Link>
        }
      >
        {g.contracts.map((c) => (
          <li key={c.id}>
            <Link href={`/contratos/${c.id}`} className={linkCls}>
              <span className="w-[62px] shrink-0 tabular-nums text-zinc-500">{numeroContrato(c.number)}</span>
              <span className="min-w-0 flex-1 truncate">{c.title}</span>
              <span className="shrink-0 text-zinc-500">{data(c.createdAt)}</span>
              <Selo
                label={CONTRACT_STATUS_LABEL[c.status as ContractStatus] ?? c.status}
                cls={CONTRATO_CLS[c.status] ?? CONTRATO_CLS.draft}
              />
            </Link>
          </li>
        ))}
      </Bloco>
    </div>
  );
}
