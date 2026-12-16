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
 * Kreativ.ae - Digital Agency — Layout no modelo que a empresa já usa: logo e
 * número no topo, faixa de destaque com Detalhes / Valor unitário / Qtd / Total,
 * caixa do total, destinatário, termos e o rodapé com o responsável.
 *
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
  /** IVA em pontos-base (23% = 2300); 0 ou ausente = sem IVA. */
  vatRate?: number;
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
    /** Sem custo: sai "INCLUSO". */
    included?: boolean;
  }[];
  client: {
    name: string;
    legalName: string | null;
    document: string | null;
    docType: string | null;
    email: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    billingEmail?: string | null;
    address?: string | null;
    neighborhood?: string | null;
    postcode?: string | null;
    city: string | null;
    state: string | null;
    country: string;
  };
  contactName: string | null;
  contactPhone?: string | null;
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

/** Telefone como sai no documento: o que foi digitado, ou o WhatsApp (só dígitos) com "+". */
function telefone(...v: (string | null | undefined)[]): string | null {
  for (const t of v) {
    const s = t?.trim();
    if (!s) continue;
    return /^\d{8,15}$/.test(s) ? `+${s}` : s;
  }
  return null;
}

/**
 * Kreativ.ae - Digital Agency — Uma linha das condições: o que vem antes do
 * primeiro ":" sai em negrito ("Prazo de produção: em até 60 dias").
 * Links (https://…) e linhas sem ":" saem inteiras em texto normal.
 */
export function separarRotulo(linha: string): { rotulo: string | null; texto: string } {
  const i = linha.indexOf(":");
  if (i <= 0 || i > 60 || linha.slice(i + 1).startsWith("//")) return { rotulo: null, texto: linha };
  return { rotulo: linha.slice(0, i + 1), texto: linha.slice(i + 1).trim() };
}

function Condicoes({ texto }: { texto: string }) {
  return (
    <>
      {texto
        .split("\n")
        .filter((l) => l.trim())
        .map((l, k) => {
          const { rotulo, texto: resto } = separarRotulo(l.trim());
          return (
            <p key={k} className="break-words">
              {rotulo && <strong className="text-[#1a1c22]">{rotulo}</strong>} {resto}
            </p>
          );
        })}
    </>
  );
}

const ROTULO = "text-[11px] font-bold uppercase tracking-[0.02em] text-[#3a3d44]";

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
    q.vatRate ?? 0,
  );
  const sufixo = (b: string) => BILLINGS.find((x) => x.key === b)?.sufixo ?? "";
  const doc = documentoCliente(q.client);
  const emissor = q.emissor && emissorPreenchido(q.emissor) ? q.emissor : null;
  const ivaPct = t.vatRate ? (t.vatRate / 100).toLocaleString("pt-PT", { maximumFractionDigits: 2 }) : "";
  // Dados para pagamento seguem a moeda: IBAN/BIC em euro, Pix em real.
  const euro = q.currency === "EUR";
  const banco: [string, string][] =
    emissor && euro && emissor.iban.trim()
      ? [
          ["IBAN", formatarIban(emissor.iban)],
          ...(emissor.bic.trim() ? [["BIC / SWIFT", emissor.bic.trim().toUpperCase()] as [string, string]] : []),
          ["Titular", emissor.nome],
        ]
      : emissor && !euro && emissor.pix.trim()
        ? [["Pix", emissor.pix.trim()]]
        : [];

  // Caixa do total: o valor único em destaque; recorrências logo abaixo.
  const temUnico = t.subtotalOneTimeCents > 0 || q.items.every((i) => i.billing === "one_time");
  const recorrentes = [
    ...(t.totalMonthlyCents > 0 ? [`${moeda(t.totalMonthlyCents)}/mês`] : []),
    ...(t.totalYearlyCents > 0 ? [`${moeda(t.totalYearlyCents)}/ano`] : []),
  ];
  const principal = temUnico ? moeda(t.totalOneTimeCents) : (recorrentes.shift() ?? moeda(0));
  const legenda = [
    temUnico ? "Pagamento único" : t.totalMonthlyCents > 0 ? "Mensalidade" : "Anuidade",
    ...(temUnico && recorrentes.length === 0 ? ["Sem mensalidade"] : []),
    ...(t.vatRate ? [`IVA ${ivaPct}% incluído`] : []),
  ];

  const contato = telefone(q.contactPhone, q.client.phone, q.client.whatsapp);
  // Orçamento: como no modelo — razão social, contato e telefone. Fatura: dados
  // fiscais completos (morada e NIF são obrigatórios numa fatura).
  const linhasCliente = !fatura
    ? [
        q.contactName ||
          (q.client.legalName && q.client.legalName.trim() !== q.client.name.trim() ? q.client.name : null),
        contato,
      ].filter((l): l is string => !!l && !!l.trim())
    : [
    q.contactName,
    q.client.legalName && q.client.legalName !== q.client.name ? q.client.name : null,
    q.client.address,
    !pt ? q.client.neighborhood : null,
    pt
      ? [q.client.postcode, q.client.city].filter(Boolean).join(" ")
      : [[q.client.city, q.client.state].filter(Boolean).join(" - "), q.client.postcode].filter(Boolean).join(" · "),
    pt || q.client.country !== "BR" ? nomePais(q.client.country) : null,
    q.client.billingEmail || q.client.email,
    contato,
  ].filter((l): l is string => !!l && !!l.trim());

  const responsavel = emissor?.responsavel?.trim() || emissor?.nome?.trim() || "";
  const tel = emissor?.telefone?.trim() || "";
  const mail = emissor?.email?.trim() || "";

  return (
    <article className="doc-folha mx-auto w-full max-w-[820px] overflow-hidden rounded-2xl border border-black/[0.06] bg-white text-[#2b2d33] shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)]">
      {/* Topo: logo e número */}
      <header className="flex flex-wrap items-start justify-between gap-6 px-[var(--doc-px)] pb-12 pt-12 sm:pb-[88px] sm:pt-[96px]">
        <div className="text-[#101206]">
          <LogoKreativ className="h-auto w-[230px] max-w-full sm:w-[256px]" tagline={assinatura} />
        </div>
        <div className="pt-2 sm:text-right">
          {fatura && (
            <p className="mb-2 inline-block rounded-md border-[1.5px] border-[#101206] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#101206]">
              {fatura.via === "original" ? "Original" : "Cópia"}
            </p>
          )}
          <p className="text-[11px] font-bold uppercase leading-none text-[#3a3d44]">{nomeDoc}</p>
          <p className="mt-0.5 text-[19px] leading-tight tracking-[0.04em] text-[#7d828c]">
            {fatura ? `#${fatura.codigo}` : numeroOrcamento(q.number, q.code)}
          </p>
          {fatura && (
            <p className="mt-1 text-[11.5px] text-[#6b707a]">{dataBr(fatura.emitidaEm, q.client.country)}</p>
          )}
        </div>
      </header>

      {fatura?.estado === "cancelled" && (
        <p className="mx-[var(--doc-px)] mb-6 border border-[#d24b4b]/40 px-4 py-2 text-center text-[12px] font-bold uppercase tracking-[0.2em] text-[#8a2a2a]">
          Fatura anulada
        </p>
      )}
      {q.intro && (
        <p className="mb-6 whitespace-pre-line px-[var(--doc-px)] text-[12.5px] leading-relaxed text-[#4a4e57]">
          {q.intro}
        </p>
      )}

      {/* Faixa: sangra à esquerda e para antes da borda direita, como no modelo */}
      <div className="doc-grade mr-[14px] bg-[var(--doc-acento)] py-[15px] pl-[var(--doc-px)] pr-[calc(var(--doc-px)-14px)] text-[12px] font-semibold uppercase text-white sm:mr-[46px] sm:pr-[calc(var(--doc-px)-46px)]">
        <span>Detalhes</span>
        <span className="hidden text-right sm:block">Valor unitário</span>
        <span className="hidden text-center sm:block">Qtd</span>
        <span className="text-right">Total</span>
      </div>

      <div className="space-y-[18px] px-[var(--doc-px)] pt-10">
        {q.items.map((i, idx) => {
          const incluso = !!i.included;
          const total = totalItem({ ...i, billing: i.billing as Billing });
          return (
            <div key={idx} className="doc-grade doc-evitar-quebra items-start">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold uppercase leading-snug text-[#1a1c22]">{i.description}</p>
                {i.details && (
                  <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-[#3a3d44]">{i.details}</p>
                )}
              </div>
              <p className="hidden pt-0.5 text-right text-[11px] font-bold uppercase tabular-nums text-[#1a1c22] sm:block">
                {incluso ? "Incluso" : moeda(i.unitPriceCents)}
              </p>
              <p className="hidden pt-0.5 text-center text-[11px] font-bold tabular-nums text-[#1a1c22] sm:block">
                {qtd(i.quantity)}
              </p>
              <p className="pt-0.5 text-right text-[11px] font-bold uppercase tabular-nums text-[#1a1c22]">
                {incluso ? (
                  "Incluso"
                ) : (
                  <>
                    {moeda(total)}
                    {sufixo(i.billing) && <span className="font-normal normal-case">{sufixo(i.billing)}</span>}
                  </>
                )}
              </p>
            </div>
          );
        })}
      </div>

      {/* Subtotal, desconto e IVA, quando houver */}
      {(t.discountCents > 0 || t.vatRate > 0) && (
        <dl className="doc-evitar-quebra ml-auto mt-14 w-full max-w-[352px] space-y-1 px-[var(--doc-px)] text-[11.5px] text-[#3a3d44] sm:pl-8">
          <div className="flex justify-between gap-4">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{moeda(t.subtotalOneTimeCents)}</dd>
          </div>
          {t.discountCents > 0 && (
            <div className="flex justify-between gap-4">
              <dt>
                Desconto
                {q.discountType === "percent" &&
                  ` (${(q.discountValue / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%)`}
              </dt>
              <dd className="tabular-nums">− {moeda(t.discountCents)}</dd>
            </div>
          )}
          {t.vatRate > 0 && t.vatOneTimeCents > 0 && (
            <div className="flex justify-between gap-4">
              <dt>IVA {ivaPct}%</dt>
              <dd className="tabular-nums">+ {moeda(t.vatOneTimeCents)}</dd>
            </div>
          )}
        </dl>
      )}

      {/* Caixa do total: sangra até a borda direita */}
      <div
        className={`doc-evitar-quebra ml-auto w-full bg-[var(--doc-acento)] py-6 pl-8 pr-[var(--doc-px)] text-right text-white sm:w-[352px] sm:py-[28px] ${
          t.discountCents > 0 || t.vatRate > 0 ? "mt-4" : "mt-16 sm:mt-[104px]"
        }`}
      >
        <p className="text-[30px] font-semibold leading-none tabular-nums tracking-[-0.01em] sm:text-[33px]">{principal}</p>
        {recorrentes.map((r) => (
          <p key={r} className="mt-1.5 text-[15px] font-semibold tabular-nums">
            + {r}
          </p>
        ))}
        <p className="mt-2 text-[9.5px] font-bold uppercase leading-[1.15]">
          {legenda.map((l) => (
            <span key={l} className="block">
              {l}
            </span>
          ))}
        </p>
      </div>

      {/* Destinatário (e, na fatura, quem emite) */}
      <section className="grid gap-x-10 gap-y-6 px-[var(--doc-px)] pt-8 sm:grid-cols-2">
        <div className="doc-evitar-quebra text-[11.5px] leading-[1.6] text-[#3a3d44]">
          <p className={ROTULO}>Destinatário:</p>
          <p className="text-[11.5px] font-bold uppercase text-[#1a1c22]">{q.client.legalName || q.client.name}</p>
          {linhasCliente.map((l, k) => (
            <p key={k}>{l}</p>
          ))}
          {fatura && doc && (
            <p>
              {doc.rotulo} {doc.valor}
            </p>
          )}
        </div>
        {fatura && emissor && (
          <div className="doc-evitar-quebra text-[11.5px] leading-[1.6] text-[#3a3d44]">
            <p className={ROTULO}>Emitente:</p>
            <p className="font-bold uppercase text-[#1a1c22]">{emissor.nome}</p>
            {emissor.morada
              .split("\n")
              .filter((l) => l.trim())
              .map((l, k) => (
                <p key={k}>{l}</p>
              ))}
            {emissor.documento && <p>{emissor.documento}</p>}
          </div>
        )}
      </section>

      {/* Termos e condições */}
      <section className="doc-evitar-quebra px-[var(--doc-px)] pt-8">
        <p className={ROTULO}>{fatura ? "Pagamento:" : "Termos e condições:"}</p>
        <div className="mt-1 grid gap-x-10 gap-y-4 text-[11px] leading-[1.75] text-[#3a3d44] sm:grid-cols-2">
          <div>
            {!fatura && (
              <p className="max-w-[250px]">
                Todos os nossos serviços possuem termos e condições contratuais, e será enviado mediante aprovação
                desse orçamento.
              </p>
            )}
            {fatura && banco.length > 0 && (
              <dl>
                {banco.map(([k, v]) => (
                  <div key={k}>
                    <dt className="inline font-bold text-[#1a1c22]">{k}: </dt>
                    <dd className="inline break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div>
            {q.paymentTerms && <Condicoes texto={q.paymentTerms} />}
            {!fatura && q.deliveryTerms && <Condicoes texto={`Prazo de produção: ${q.deliveryTerms}`} />}
            {fatura && (
              <p>
                <strong className="text-[#1a1c22]">Vencimento:</strong>{" "}
                {fatura.vencimento ? dataBr(fatura.vencimento, q.client.country) : "pronto pagamento"}
              </p>
            )}
          </div>
        </div>
        {q.notes && (
          <p className="mt-4 whitespace-pre-line text-[11px] leading-[1.75] text-[#3a3d44]">
            <strong className="text-[#1a1c22]">Observações:</strong> {q.notes}
          </p>
        )}
      </section>

      {(q.status === "approved" || q.status === "rejected") && q.decidedAt && !fatura && (
        <p className="doc-evitar-quebra px-[var(--doc-px)] pt-6 text-[11px] text-[#3a3d44]">
          <strong className="uppercase text-[#1a1c22]">{q.status === "approved" ? "Aprovado" : "Recusado"}</strong> por{" "}
          {q.decisionName} em {dataBr(q.decidedAt, q.client.country)}.
        </p>
      )}

      {/* Rodapé: responsável, telefone e e-mail */}
      <footer className="flex flex-wrap gap-x-[72px] gap-y-1 px-[var(--doc-px)] pb-12 pt-10 text-[11px] uppercase text-[#3a3d44] sm:pb-[56px] sm:pt-[52px]">
        {responsavel && (
          <p>
            <strong className="text-[#1a1c22]">Responsável:</strong> {responsavel}
          </p>
        )}
        {tel && (
          <p>
            <strong className="text-[#1a1c22]">T:</strong> {tel}
          </p>
        )}
        {mail && (
          <p>
            <strong className="text-[#1a1c22]">E:</strong> {mail}
          </p>
        )}
      </footer>
    </article>
  );
}
