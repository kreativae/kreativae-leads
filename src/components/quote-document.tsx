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
import {
  ASSINATURA_PADRAO,
  emissorPreenchido,
  formatarIban,
  nomePais,
  type Emissor,
} from "@/lib/emissor";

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
function documentoCliente(
  c: QuoteDocData["client"],
): { rotulo: string; valor: string } | null {
  if (!c.document) return null;
  const dt = (c.docType ?? "").toLowerCase();
  if (dt === "vat")
    return {
      rotulo: "VAT",
      valor: c.document.toUpperCase().replace(/\s+/g, ""),
    };
  if (dt === "nif" || (c.country === "PT" && dt !== "other")) {
    const dig = c.document.replace(/\D/g, "");
    return {
      rotulo: "NIF / VAT",
      valor: dig.length === 9 ? `PT${dig}` : c.document,
    };
  }
  return {
    rotulo: dt ? dt.toUpperCase() : "Doc.",
    valor: formatarDocumento(c.document, c.docType),
  };
}

function dataBr(d: string | Date | null, country: string): string | null {
  if (!d) return null;
  const dt =
    typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
      ? new Date(`${d}T12:00:00`)
      : new Date(d);
  return dt.toLocaleDateString(country === "PT" ? "pt-PT" : "pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function qtd(n: number): string {
  return Number.isInteger(n)
    ? String(n)
    : n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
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
export function separarRotulo(linha: string): {
  rotulo: string | null;
  texto: string;
} {
  const i = linha.indexOf(":");
  if (i <= 0 || i > 60 || linha.slice(i + 1).startsWith("//"))
    return { rotulo: null, texto: linha };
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
              {rotulo && <strong className="text-[#1a1c22]">{rotulo}</strong>}{" "}
              {resto}
            </p>
          );
        })}
    </>
  );
}

/* Kreativ.ae - Digital Agency — Medidas tiradas do PDF modelo (A4 = 794px):
   8pt nos títulos, 7pt nos textos, 21pt no total, 6pt na legenda. As variáveis
   --f-* (globals.css) aumentam um pouco no celular. */
const ROTULO = "font-semibold uppercase text-[#3c3c3b]";

/** Modo fatura: mesmo documento, com número da fatura, via (Original/Cópia) e vencimento. */
export interface FaturaDoc {
  codigo: string;
  via: "original" | "copia";
  emitidaEm: string;
  vencimento: string | null;
  estado: string; // issued | paid | cancelled
}

export function QuoteDocument({
  q,
  fatura,
}: {
  q: QuoteDocData;
  fatura?: FaturaDoc;
}) {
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
  const ivaPct = t.vatRate
    ? (t.vatRate / 100).toLocaleString("pt-PT", { maximumFractionDigits: 2 })
    : "";
  // Dados para pagamento seguem a moeda: IBAN/BIC em euro, Pix em real.
  const euro = q.currency === "EUR";
  const banco: [string, string][] =
    emissor && euro && emissor.iban.trim()
      ? [
          ["IBAN", formatarIban(emissor.iban)],
          ...(emissor.bic.trim()
            ? [
                ["BIC / SWIFT", emissor.bic.trim().toUpperCase()] as [
                  string,
                  string,
                ],
              ]
            : []),
          ["Titular", emissor.nome],
        ]
      : emissor && !euro && emissor.pix.trim()
        ? [["Pix", emissor.pix.trim()]]
        : [];

  // Caixa do total: o valor único em destaque; recorrências logo abaixo.
  const temUnico =
    t.subtotalOneTimeCents > 0 ||
    q.items.every((i) => i.billing === "one_time");
  const recorrentes = [
    ...(t.totalMonthlyCents > 0 ? [`${moeda(t.totalMonthlyCents)}/mês`] : []),
    ...(t.totalYearlyCents > 0 ? [`${moeda(t.totalYearlyCents)}/ano`] : []),
  ];
  const principal = temUnico
    ? moeda(t.totalOneTimeCents)
    : (recorrentes.shift() ?? moeda(0));
  const legenda = [
    temUnico
      ? "Pagamento único"
      : t.totalMonthlyCents > 0
        ? "Mensalidade"
        : "Anuidade",
    ...(temUnico && recorrentes.length === 0 ? ["Sem mensalidade"] : []),
    ...(t.vatRate ? [`IVA ${ivaPct}% incluído`] : []),
  ];

  const contato = telefone(q.contactPhone, q.client.phone, q.client.whatsapp);
  // Orçamento: como no modelo — razão social, contato e telefone. Fatura: dados
  // fiscais completos (morada e NIF são obrigatórios numa fatura).
  const linhasCliente = !fatura
    ? [
        q.contactName ||
          (q.client.legalName &&
          q.client.legalName.trim() !== q.client.name.trim()
            ? q.client.name
            : null),
        contato,
      ].filter((l): l is string => !!l && !!l.trim())
    : [
        q.contactName,
        q.client.legalName && q.client.legalName !== q.client.name
          ? q.client.name
          : null,
        q.client.address,
        !pt ? q.client.neighborhood : null,
        pt
          ? [q.client.postcode, q.client.city].filter(Boolean).join(" ")
          : [
              [q.client.city, q.client.state].filter(Boolean).join(" - "),
              q.client.postcode,
            ]
              .filter(Boolean)
              .join(" · "),
        pt || q.client.country !== "BR" ? nomePais(q.client.country) : null,
        q.client.billingEmail || q.client.email,
        contato,
      ].filter((l): l is string => !!l && !!l.trim());

  const responsavel =
    emissor?.responsavel?.trim() || emissor?.nome?.trim() || "";
  const tel = emissor?.telefone?.trim() || "";
  const mail = emissor?.email?.trim() || "";

  return (
    <article className="doc-folha mx-auto flex w-full max-w-[794px] flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white font-[family-name:var(--font-encode)] text-[#3c3c3b] shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)] sm:min-h-[1123px]">
      {/* Topo: logo (247px, a 110px do topo) e número */}
      <header className="flex flex-wrap items-start justify-between gap-6 px-[var(--doc-px)] pb-10 pt-10 sm:h-[260px] sm:flex-nowrap sm:pb-0 sm:pt-[110px]">
        <div className="text-[#101206] sm:-ml-[3px]">
          <LogoKreativ
            className="h-auto w-[210px] max-w-full sm:w-[247px]"
            tagline={assinatura}
          />
        </div>
        <div className="sm:pt-[13px] sm:text-right">
          {fatura && (
            <p className="mb-1.5 inline-block rounded-[4px] border border-[#3c3c3b] px-1.5 py-px text-[length:var(--f-leg)] font-semibold uppercase tracking-[0.2em] text-[#3c3c3b]">
              {fatura.via === "original" ? "Original" : "Cópia"}
            </p>
          )}
          <p className="text-[length:var(--f-txt)] font-semibold uppercase leading-[1.25] text-[#3c3c3b]">
            {nomeDoc}
          </p>
          <p className="text-[length:var(--f-num)] leading-[1.16] text-[#8b8b8b]">
            {fatura ? `#${fatura.codigo}` : numeroOrcamento(q.number, q.code)}
          </p>
          {fatura && (
            <p className="mt-0.5 text-[length:var(--f-txt)] text-[#8b8b8b]">
              {dataBr(fatura.emitidaEm, q.client.country)}
            </p>
          )}
        </div>
      </header>

      {fatura?.estado === "cancelled" && (
        <p className="mx-[var(--doc-px)] mb-4 border border-[#3c3c3b] px-4 py-1.5 text-center text-[length:var(--f-txt)] font-semibold uppercase tracking-[0.2em]">
          Fatura anulada
        </p>
      )}
      {q.intro && (
        <p className="mb-5 whitespace-pre-line px-[var(--doc-px)] text-[length:var(--f-txt)] leading-[1.7]">
          {q.intro}
        </p>
      )}

      {/* Faixa: 45px de altura, sangra à esquerda e para a 46px da borda direita */}
      <div className="doc-grade mr-[14px] items-center bg-[var(--doc-acento)] py-3 pl-[var(--doc-px)] pr-[calc(var(--doc-px)-14px)] text-[length:var(--f-tit)] font-semibold uppercase leading-[1.25] text-white sm:mr-[46px] sm:h-[45px] sm:py-0 sm:pr-[calc(var(--doc-px)-46px)]">
        <span>Detalhes</span>
        <span className="doc-col-valor hidden sm:block">Valor unitário</span>
        <span className="doc-col-qtd hidden sm:block">Qtd</span>
        <span className="doc-col-total">Total</span>
      </div>

      {/* Itens: 41,6px depois da faixa, um a cada 43px */}
      <div className="space-y-[14px] px-[var(--doc-px)] pt-8 sm:space-y-[12.75px] sm:pt-[41.6px]">
        {q.items.map((i, idx) => {
          const incluso = !!i.included;
          const total = totalItem({ ...i, billing: i.billing as Billing });
          return (
            <div key={idx} className="doc-grade doc-evitar-quebra items-start">
              <div className="min-w-0 pr-4">
                <p className="text-[length:var(--f-tit)] font-semibold uppercase leading-[1.25] text-[#1d1d1b]">
                  {i.description}
                </p>
                {i.details && (
                  <p className="mt-[5.3px] whitespace-pre-line text-[length:var(--f-txt)] leading-[1.25]">
                    {i.details}
                  </p>
                )}
              </div>
              <p className="doc-col-valor hidden pt-[1.4px] text-[length:var(--f-txt)] font-semibold uppercase leading-[1.25] tabular-nums text-[#1d1d1b] sm:block">
                {incluso ? "Incluso" : moeda(i.unitPriceCents)}
              </p>
              <p className="doc-col-qtd hidden pt-[1.4px] text-[length:var(--f-txt)] font-semibold leading-[1.25] tabular-nums text-[#1d1d1b] sm:block">
                {qtd(i.quantity)}
              </p>
              <p className="doc-col-total pt-[1.4px] text-[length:var(--f-txt)] font-semibold uppercase leading-[1.25] tabular-nums text-[#1d1d1b]">
                {incluso ? (
                  "Incluso"
                ) : (
                  <>
                    {moeda(total)}
                    {sufixo(i.billing) && (
                      <span className="font-normal normal-case">
                        {sufixo(i.billing)}
                      </span>
                    )}
                  </>
                )}
              </p>
            </div>
          );
        })}
      </div>

      {/* Subtotal, desconto e IVA, quando houver */}
      {(t.discountCents > 0 || t.vatRate > 0) && (
        <dl className="doc-evitar-quebra ml-auto mt-12 w-full max-w-[351px] space-y-0.5 pl-8 pr-[var(--doc-px)] text-[length:var(--f-txt)] leading-[1.5] sm:mt-[44px]">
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

      {/* Caixa do total: 351 × 94px, encostada na borda direita */}
      <div
        className={`doc-evitar-quebra ml-auto w-full bg-[var(--doc-acento)] pb-[10px] pl-8 pr-[var(--doc-px)] pt-[22px] text-right text-white sm:min-h-[94px] sm:w-[351px] sm:pt-[25.6px] ${
          t.discountCents > 0 || t.vatRate > 0
            ? "mt-3 sm:mt-[12px]"
            : "mt-14 sm:mt-[92.8px]"
        }`}
      >
        <p className="text-[length:var(--f-total)] font-semibold leading-[1.25] tabular-nums">
          {principal}
        </p>
        {recorrentes.map((r) => (
          <p
            key={r}
            className="text-[length:var(--f-tit)] font-semibold leading-[1.4] tabular-nums"
          >
            + {r}
          </p>
        ))}
        <p className="mt-[5.2px] text-[length:var(--f-leg)] font-semibold uppercase leading-[1]">
          {legenda.map((l) => (
            <span key={l} className="block">
              {l}
            </span>
          ))}
        </p>
      </div>

      {/* Destinatário (e, na fatura, quem emite): 25px depois da caixa, linhas de 16px */}
      <section className="grid gap-x-10 gap-y-5 pl-[calc(var(--doc-px)-7px)] pr-[var(--doc-px)] pt-6 text-[length:var(--f-txt)] leading-[16px] sm:grid-cols-2 sm:pt-[22px]">
        <div className="doc-evitar-quebra">
          <p className={ROTULO}>Destinatário:</p>
          <p className="font-semibold uppercase text-[#3c3c3b]">
            {q.client.legalName || q.client.name}
          </p>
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
          <div className="doc-evitar-quebra">
            <p className={ROTULO}>Emitente:</p>
            <p className="font-semibold uppercase">{emissor.nome}</p>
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

      {/* Termos e condições: 34px depois; esquerda em linhas de 16px, direita de 18,7px */}
      <section className="doc-evitar-quebra pl-[calc(var(--doc-px)-7px)] pr-[var(--doc-px)] pt-7 text-[length:var(--f-txt)] sm:pt-[33.9px]">
        <p className={`${ROTULO} leading-[16px]`}>
          {fatura ? "Pagamento:" : "Termos e condições:"}
        </p>
        <div className="mt-[1.3px] grid gap-x-10 gap-y-3 sm:grid-cols-[250px_minmax(0,1fr)] sm:gap-x-0">
          <div className="leading-[16px] sm:pl-[2.7px]">
            {!fatura && (
              <p className="max-w-[200px]">
                Todos os nossos serviços possuem termos e condições contratuais,
                e será enviado mediante aprovação desse orçamento.
              </p>
            )}
            {fatura && banco.length > 0 && (
              <dl>
                {banco.map(([k, v]) => (
                  <div key={k}>
                    <dt className="inline font-semibold">{k}: </dt>
                    <dd className="inline break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className="leading-[18.7px] [&_strong]:font-semibold [&_strong]:text-[#3c3c3b]">
            {q.paymentTerms && <Condicoes texto={q.paymentTerms} />}
            {!fatura && q.deliveryTerms && (
              <Condicoes texto={`Prazo de produção: ${q.deliveryTerms}`} />
            )}
            {fatura && (
              <p>
                <strong>Vencimento:</strong>{" "}
                {fatura.vencimento
                  ? dataBr(fatura.vencimento, q.client.country)
                  : "pronto pagamento"}
              </p>
            )}
          </div>
        </div>
        {q.notes && (
          <p className="mt-3 whitespace-pre-line leading-[16px]">
            <strong className="font-semibold">Observações:</strong> {q.notes}
          </p>
        )}
      </section>

      {(q.status === "approved" || q.status === "rejected") &&
        q.decidedAt &&
        !fatura && (
          <p className="doc-evitar-quebra pl-[calc(var(--doc-px)-7px)] pr-[var(--doc-px)] pt-5 text-[length:var(--f-txt)]">
            <strong className="font-semibold uppercase">
              {q.status === "approved" ? "Aprovado" : "Recusado"}
            </strong>{" "}
            por {q.decisionName} em {dataBr(q.decidedAt, q.client.country)}.
          </p>
        )}

      {/* Rodapé no pé da folha: Responsável · T · E */}
      <footer className="mt-auto grid gap-y-1 pb-10 pl-[calc(var(--doc-px)-3px)] pr-[var(--doc-px)] pt-10 text-[length:var(--f-txt)] uppercase leading-[1.25] sm:grid-cols-[207.4px_138.3px_auto] sm:pb-[53px] sm:pt-[36px]">
        <p>
          {responsavel && (
            <>
              <strong className="font-semibold">Responsável:</strong>{" "}
              {responsavel}
            </>
          )}
        </p>
        <p>
          {tel && (
            <>
              <strong className="font-semibold">T:</strong> {tel}
            </>
          )}
        </p>
        <p>
          {mail && (
            <>
              <strong className="font-semibold">E:</strong> {mail}
            </>
          )}
        </p>
      </footer>
    </article>
  );
}
