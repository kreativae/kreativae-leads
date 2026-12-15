import { LogoKreativ } from "@/components/logo";
import {
  BILLINGS,
  calcularTotais,
  formatarMoeda,
  numeroOrcamento,
  totalItem,
  type Billing,
  type DiscountType,
} from "@/lib/quotes";
import { formatarDocumento } from "@/lib/clients";
import { ASSINATURA_PADRAO, emissorPreenchido, formatarIban, nomePais, type Emissor } from "@/lib/emissor";

/**
 * O orçamento como o cliente vê — mesma folha na página pública, na
 * pré-visualização interna e no PDF (impressão do navegador). Cores fixas
 * (não segue o tema escuro/claro do app): é um documento.
 */
export interface QuoteDocData {
  number: number;
  /** Número aleatório (0XXX) ou personalizado; sem ele sai ORC-0001. */
  code?: string | null;
  title: string;
  status: string;
  currency: string;
  validUntil: string | null;
  discountType: string;
  discountValue: number;
  intro: string | null;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  notes: string | null;
  createdAt: string | Date;
  sentAt: string | Date | null;
  decidedAt: string | Date | null;
  decisionName: string | null;
  items: {
    description: string;
    details: string | null;
    quantity: number;
    unitPriceCents: number;
    billing: string;
  }[];
  client: {
    name: string;
    legalName: string | null;
    document: string | null;
    docType: string | null;
    email: string | null;
    billingEmail?: string | null;
    address?: string | null;
    neighborhood?: string | null;
    postcode?: string | null;
    city: string | null;
    state: string | null;
    country: string;
  };
  contactName: string | null;
  /** Quem emite (Ajustes → Dados de faturação). Sem isto, o bloco "De" não aparece. */
  emissor?: Emissor | null;
}

/** Nº fiscal do cliente como sai na fatura: em Portugal, "NIF / VAT PT516977458". */
function documentoCliente(c: QuoteDocData["client"]): { rotulo: string; valor: string } | null {
  if (!c.document) return null;
  const dt = (c.docType ?? "").toLowerCase();
  if (dt === "vat") return { rotulo: "VAT", valor: c.document.toUpperCase().replace(/\s+/g, "") };
  if (dt === "nif" || (c.country === "PT" && dt !== "other")) {
    const dig = c.document.replace(/\D/g, "");
    return { rotulo: "NIF / VAT", valor: dig.length === 9 ? `PT${dig}` : c.document };
  }
  return { rotulo: dt ? dt.toUpperCase() : "Doc.", valor: formatarDocumento(c.document, c.docType) };
}

function dataBr(d: string | Date | null, country: string): string | null {
  if (!d) return null;
  const dt = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d);
  return dt.toLocaleDateString(country === "PT" ? "pt-PT" : "pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function qtd(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

function Paragrafos({ texto }: { texto: string }) {
  return (
    <div className="space-y-2 whitespace-pre-line text-[13.5px] leading-relaxed text-[#3a3d44]">{texto}</div>
  );
}

/** Modo fatura: mesmo documento, com número da fatura, via (Original/Cópia) e vencimento. */
export interface FaturaDoc {
  codigo: string;
  via: "original" | "copia";
  emitidaEm: string;
  vencimento: string | null;
  estado: string; // issued | paid | cancelled
}

export function QuoteDocument({ q, fatura }: { q: QuoteDocData; fatura?: FaturaDoc }) {
  const pt = q.client.country === "PT";
  const nomeDoc = fatura ? "Fatura" : pt ? "Proposta" : "Orçamento";
  const assinatura = q.emissor?.assinatura?.trim() || ASSINATURA_PADRAO;
  const moeda = (c: number) => formatarMoeda(c, q.currency);
  const t = calcularTotais(
    q.items.map((i) => ({ ...i, billing: i.billing as Billing })),
    { type: q.discountType as DiscountType, value: q.discountValue },
  );
  const grupos = BILLINGS.map((b) => ({ ...b, itens: q.items.filter((i) => i.billing === b.key) })).filter(
    (g) => g.itens.length > 0,
  );
  const variosGrupos = grupos.length > 1;
  const local = [q.client.city, q.client.state].filter(Boolean).join(" - ");
  const doc = documentoCliente(q.client);
  const emissor = q.emissor && emissorPreenchido(q.emissor) ? q.emissor : null;
  // Dados para pagamento seguem a moeda: IBAN/BIC em euro, Pix em real.
  const euro = q.currency === "EUR";
  const banco =
    emissor && euro && emissor.iban.trim()
      ? [
          ["IBAN", formatarIban(emissor.iban)],
          ...(emissor.bic.trim() ? [["BIC / SWIFT", emissor.bic.trim().toUpperCase()]] : []),
        ]
      : emissor && !euro && emissor.pix.trim()
        ? [["Pix", emissor.pix.trim()]]
        : [];

  return (
    <article className="doc-folha mx-auto w-full max-w-[820px] rounded-2xl border border-black/[0.06] bg-white px-6 py-8 text-[#1a1c22] shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)] sm:px-12 sm:py-12">
      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-black/[0.08] pb-7">
        <div className="text-[#101206]">
          <LogoKreativ className="h-auto w-[240px] max-w-full sm:w-[296px]" tagline={assinatura} />
        </div>
        <div className="sm:text-right">
          {fatura && (
            <p className="mb-2 inline-block rounded-md border-[1.5px] border-[#101206] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#101206]">
              {fatura.via === "original" ? "Original" : "Cópia"}
            </p>
          )}
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">{nomeDoc}</p>
          <p className="font-display text-[22px] font-bold tracking-tight">
            {fatura ? `#${fatura.codigo}` : numeroOrcamento(q.number, q.code)}
          </p>
          <p className="mt-1 text-[12.5px] text-[#6b707a]">
            {dataBr(fatura ? fatura.emitidaEm : (q.sentAt ?? q.createdAt), q.client.country)}
          </p>
        </div>
      </header>
      {fatura?.estado === "cancelled" && (
        <p className="mt-5 rounded-xl border border-[#d24b4b]/30 bg-[#fdf0f0] px-4 py-2.5 text-center text-[12px] font-bold uppercase tracking-[0.2em] text-[#8a2a2a]">
          Fatura anulada
        </p>
      )}

      <section className="grid gap-x-10 gap-y-6 py-7 sm:grid-cols-2">
        {/* De: quem emite (vem de Ajustes). */}
        {emissor && (
          <div className="text-[13px] leading-[1.55] text-[#4a4e57]">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">De</p>
            <p className="text-[15px] font-semibold text-[#1a1c22]">{emissor.nome}</p>
            {emissor.morada
              .split("\n")
              .filter((l) => l.trim())
              .map((l, i) => (
                <p key={i}>{l}</p>
              ))}
            {emissor.email && <p>{emissor.email}</p>}
            {emissor.documento && <p>{emissor.documento}</p>}
          </div>
        )}
        {/* Para / Faturar a: dados completos do cliente (obrigatórios numa proposta em Portugal). */}
        <div className="text-[13px] leading-[1.55] text-[#4a4e57]">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">
            {pt ? "Faturar a" : "Para"}
          </p>
          <p className="text-[15px] font-semibold text-[#1a1c22]">{q.client.legalName || q.client.name}</p>
          {q.client.legalName && q.client.legalName !== q.client.name && <p>{q.client.name}</p>}
          {q.contactName && <p>A/C {q.contactName}</p>}
          {q.client.address && <p>{q.client.address}</p>}
          {!pt && q.client.neighborhood && <p>{q.client.neighborhood}</p>}
          {pt
            ? (q.client.postcode || q.client.city) && <p>{[q.client.postcode, q.client.city].filter(Boolean).join(" ")}</p>
            : local && <p>{[local, q.client.postcode].filter(Boolean).join(" · ")}</p>}
          {(pt || q.client.country !== "BR") && <p>{nomePais(q.client.country)}</p>}
          {(q.client.billingEmail || q.client.email) && <p>{q.client.billingEmail || q.client.email}</p>}
          {doc && (
            <p className="mt-1 text-[#1a1c22]">
              <span className="text-[#6b707a]">{doc.rotulo}</span> {doc.valor}
            </p>
          )}
        </div>
        <div className={emissor ? "sm:col-span-2" : "sm:text-right"}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">
            {fatura ? "Vencimento" : "Validade"}
          </p>
          <p className="mt-1.5 text-[14px]">
            {fatura
              ? fatura.vencimento
                ? dataBr(fatura.vencimento, q.client.country)
                : "Pronto pagamento"
              : q.validUntil
                ? `Até ${dataBr(q.validUntil, q.client.country)}`
                : "Sem prazo definido"}
          </p>
        </div>
      </section>

      <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight">{q.title}</h1>
      {q.intro && (
        <div className="mt-3">
          <Paragrafos texto={q.intro} />
        </div>
      )}

      <section className="mt-8 space-y-7">
        {grupos.map((g) => (
          <div key={g.key}>
            {variosGrupos && (
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">
                {g.key === "one_time" ? "Projeto" : g.key === "monthly" ? "Mensalidades" : "Anuidades"}
              </p>
            )}
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b-2 border-[#101206] text-left text-[11px] uppercase tracking-[0.12em] text-[#6b707a]">
                  <th className="py-2 pr-3 font-semibold">Item</th>
                  <th className="hidden w-16 py-2 pr-3 text-right font-semibold sm:table-cell">Qtd</th>
                  <th className="hidden w-32 py-2 pr-3 text-right font-semibold sm:table-cell">Valor</th>
                  <th className="w-36 py-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {g.itens.map((i, idx) => (
                  <tr key={idx} className="doc-evitar-quebra border-b border-black/[0.07] align-top">
                    <td className="py-3 pr-3">
                      <p className="font-semibold">{i.description}</p>
                      {i.details && (
                        <p className="mt-0.5 whitespace-pre-line text-[12.5px] leading-relaxed text-[#5a5f69]">
                          {i.details}
                        </p>
                      )}
                      <p className="mt-0.5 text-[12px] text-[#6b707a] sm:hidden">
                        {qtd(i.quantity)} × {moeda(i.unitPriceCents)}
                      </p>
                    </td>
                    <td className="hidden py-3 pr-3 text-right tabular-nums sm:table-cell">{qtd(i.quantity)}</td>
                    <td className="hidden py-3 pr-3 text-right tabular-nums sm:table-cell">
                      {moeda(i.unitPriceCents)}
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums">
                      {moeda(totalItem({ ...i, billing: i.billing as Billing }))}
                      {g.sufixo && <span className="font-normal text-[#6b707a]">{g.sufixo}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      <section className="doc-evitar-quebra mt-6 flex justify-end">
        <dl className="w-full max-w-[340px] space-y-1.5 text-[13.5px]">
          {t.discountCents > 0 && (
            <>
              <div className="flex justify-between text-[#4a4e57]">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{moeda(t.subtotalOneTimeCents)}</dd>
              </div>
              <div className="flex justify-between text-[#4a4e57]">
                <dt>
                  Desconto
                  {q.discountType === "percent" &&
                    ` (${(q.discountValue / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%)`}
                </dt>
                <dd className="tabular-nums">− {moeda(t.discountCents)}</dd>
              </div>
            </>
          )}
          {t.subtotalOneTimeCents > 0 && (
            <div className="flex items-baseline justify-between border-t-2 border-[#101206] pt-2">
              <dt className="font-semibold">{variosGrupos ? "Total do projeto" : "Total"}</dt>
              <dd className="font-display text-[22px] font-bold tabular-nums">{moeda(t.totalOneTimeCents)}</dd>
            </div>
          )}
          {t.totalMonthlyCents > 0 && (
            <div className="flex items-baseline justify-between pt-1">
              <dt className="font-semibold">Mensal</dt>
              <dd className="font-display text-[17px] font-bold tabular-nums">
                {moeda(t.totalMonthlyCents)}
                <span className="text-[13px] font-normal text-[#6b707a]">/mês</span>
              </dd>
            </div>
          )}
          {t.totalYearlyCents > 0 && (
            <div className="flex items-baseline justify-between pt-1">
              <dt className="font-semibold">Anual</dt>
              <dd className="font-display text-[17px] font-bold tabular-nums">
                {moeda(t.totalYearlyCents)}
                <span className="text-[13px] font-normal text-[#6b707a]">/ano</span>
              </dd>
            </div>
          )}
        </dl>
      </section>

      {(q.paymentTerms || q.deliveryTerms || q.notes || banco.length > 0) && (
        <section className="mt-10 grid gap-6 border-t border-black/[0.08] pt-7 sm:grid-cols-2">
          {(q.paymentTerms || banco.length > 0) && (
            <div className="doc-evitar-quebra">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">
                Pagamento
              </p>
              {q.paymentTerms && <Paragrafos texto={q.paymentTerms} />}
              {banco.length > 0 && (
                <dl className="mt-2.5 grid gap-2 rounded-lg bg-[#f4f4ef] px-3.5 py-3 text-[#1a1c22]">
                  {[...banco, ...(emissor && euro ? [["Titular", emissor.nome]] : [])].map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#6b707a]">{k}</dt>
                      <dd className="break-words font-mono text-[13px]">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
          {q.deliveryTerms && (
            <div className="doc-evitar-quebra">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">
                Prazo e entrega
              </p>
              <Paragrafos texto={q.deliveryTerms} />
            </div>
          )}
          {q.notes && (
            <div className="doc-evitar-quebra sm:col-span-2">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b707a]">
                Observações
              </p>
              <Paragrafos texto={q.notes} />
            </div>
          )}
        </section>
      )}

      {(q.status === "approved" || q.status === "rejected") && q.decidedAt && (
        <p
          className={`doc-evitar-quebra mt-8 rounded-xl border px-4 py-3 text-[13px] ${
            q.status === "approved"
              ? "border-[#7fae1a]/40 bg-[#f4fbe3] text-[#3d5a07]"
              : "border-[#d24b4b]/30 bg-[#fdf0f0] text-[#8a2a2a]"
          }`}
        >
          {q.status === "approved" ? "Aprovado" : "Recusado"} por <strong>{q.decisionName}</strong> em{" "}
          {dataBr(q.decidedAt, q.client.country)}.
        </p>
      )}
    </article>
  );
}
