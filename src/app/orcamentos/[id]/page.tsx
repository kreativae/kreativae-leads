"use client";

import { useConfirm, useToast } from "@/components/ui/overlay";
import { Suspense, use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarPlus,
  Check,
  Copy,
  Eye,
  ExternalLink,
  FileSignature,
  ReceiptText,
  Download,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  BILLINGS,
  calcularTotais,
  IVA_PT,
  formatarMoeda,
  lerValorEmCentavos,
  numeroOrcamento,
  vencido,
  type Billing,
  type DiscountType,
} from "@/lib/quotes";
import { STATUS_UI } from "@/lib/quotes-ui";
import { QuoteDocument, type QuoteDocData } from "@/components/quote-document";
import { formatarIban, type Emissor } from "@/lib/emissor";
import { formatPhone } from "@/lib/phone";
import { flushSync } from "react-dom";
import { baixarPdfDaFolha } from "@/lib/pdf-documento";
import { useCorPdf } from "@/components/cor-pdf";

/** Kreativ.ae - Digital Agency — Contato principal do cliente (ou a própria pessoa) e telefone. */
async function contatoDoCliente(clientId: string): Promise<{ nome: string; telefone: string } | null> {
  const d = await fetch(`/api/clients/${clientId}`, { cache: "no-store" })
    .then((r) => r.json())
    .catch(() => null);
  if (!d?.ok) return null;
  const c = d.client as { name: string; legalName: string | null; phone: string | null; whatsapp: string | null; country: string };
  const p = (d.contacts as { name: string; phone: string | null; whatsapp: string | null }[] | undefined)?.[0];
  const nome = p?.name || (c.legalName && c.legalName.trim() !== c.name.trim() ? c.name : "");
  const bruto = p?.phone || p?.whatsapp || c.phone || c.whatsapp || "";
  const telefone = bruto ? (formatPhone(bruto, c.country) ?? bruto) : "";
  return { nome, telefone };
}

interface ClienteOpt {
  id: string;
  name: string;
  country: string;
  legalName: string | null;
  document: string | null;
  docType: string | null;
  address: string | null;
  neighborhood: string | null;
  postcode: string | null;
  city: string | null;
  state: string | null;
  email: string | null;
  billingEmail: string | null;
  whatsapp: string | null;
}
interface LinhaItem {
  key: string;
  description: string;
  details: string;
  quantity: string;
  price: string; // como digitado
  billing: Billing;
  included: boolean;
}
interface Form {
  clientId: string;
  title: string;
  currency: "BRL" | "EUR";
  validUntil: string;
  discountType: DiscountType;
  discount: string; // "10" (%) ou "500,00"
  vatRate: number; // pontos-base: 0 ou 2300
  contactName: string;
  contactPhone: string;
  intro: string;
  paymentTerms: string;
  deliveryTerms: string;
  notes: string;
  items: LinhaItem[];
}
interface Produto {
  id: string;
  description: string;
  details: string | null;
  unitPriceCents: number;
  billing: Billing;
  included: boolean;
}
interface Meta {
  id: string;
  number: number;
  code: string | null;
  status: string;
  publicUrl: string;
  createdAt: string;
  sentAt: string | null;
  viewedAt: string | null;
  decidedAt: string | null;
  decisionName: string | null;
  decisionNote: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
}

let seq = 0;
const novaLinha = (p: Partial<LinhaItem> = {}): LinhaItem => ({
  key: `l${++seq}`,
  description: "",
  details: "",
  quantity: "1",
  price: "",
  billing: "one_time",
  included: false,
  ...p,
});

function centavosParaTexto(c: number): string {
  return (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function daquiA(dias: number): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function quando(d: string | null): string | null {
  return d
    ? new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
}

const VAZIO: Form = {
  clientId: "",
  title: "",
  currency: "BRL",
  validUntil: daquiA(15),
  discountType: "none",
  discount: "",
  vatRate: 0,
  intro: "",
  contactName: "",
  contactPhone: "",
  paymentTerms: "",
  deliveryTerms: "",
  notes: "",
  items: [novaLinha()],
};

const inputCls =
  "w-full rounded-xl border border-white/[0.09] bg-ink px-3 py-2.5 text-[13.5px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-volt/50 disabled:opacity-60";
const labelCls = "block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500";

function Editor({ id }: { id: string }) {
  const confirmar = useConfirm();
  const router = useRouter();
  const sp = useSearchParams();
  const novo = id === "novo";
  const [clientes, setClientes] = useState<ClienteOpt[]>([]);
  const [emissor, setEmissor] = useState<Emissor | null>(null);
  const [f, setF] = useState<Form | null>(novo ? { ...VAZIO, clientId: sp.get("cliente") ?? "" } : null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [sujo, setSujo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [previa, setPrevia] = useState(false);
  // Kreativ.ae - Digital Agency — PDF direto do editor, mesmo em rascunho.
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [pdfPb, setPdfPb] = useCorPdf();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [emailPara, setEmailPara] = useState<string | null>(null);
  // Kreativ.ae - Digital Agency — Produtos prontos (aprende com cada orçamento salvo).
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const carregarProdutos = useCallback(() => {
    fetch("/api/quote-products", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { products?: Produto[] }) => setProdutos(d.products ?? []))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    carregarProdutos();
  }, [carregarProdutos]);

  useEffect(() => {
    fetch("/api/settings/issuer", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { emissor?: Emissor }) => setEmissor(d.emissor ?? null))
      .catch(() => undefined);
    fetch("/api/clients?status=active", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { clients?: ClienteOpt[] }) => setClientes(d.clients ?? []))
      .catch(() => {});
  }, []);

  const carregar = useCallback(async () => {
    if (novo) return;
    const res = await fetch(`/api/quotes/${id}`, { cache: "no-store" });
    const d = await res.json();
    if (!d.ok) {
      setAviso({ tipo: "erro", texto: d.error ?? "Orçamento não encontrado." });
      return;
    }
    const q = d.quote;
    setF({
      clientId: q.clientId,
      title: q.title,
      currency: q.currency,
      validUntil: q.validUntil ?? "",
      discountType: q.discountType,
      discount:
        q.discountType === "percent"
          ? String(q.discountValue / 100).replace(".", ",")
          : q.discountType === "amount"
            ? centavosParaTexto(q.discountValue)
            : "",
      vatRate: q.vatRate ?? 0,
      intro: q.intro ?? "",
      contactName: q.contactName ?? "",
      contactPhone: q.contactPhone ?? "",
      // Condições numa caixa só: o prazo antigo vira a linha "Prazo de produção: …".
      paymentTerms: [q.paymentTerms, q.deliveryTerms ? `Prazo de produção: ${q.deliveryTerms}` : null]
        .filter(Boolean)
        .join("\n"),
      deliveryTerms: "",
      notes: q.notes ?? "",
      items: (d.items as { description: string; details: string | null; quantity: number; unitPriceCents: number; billing: Billing; included?: boolean }[]).map((i) =>
        novaLinha({
          description: i.description,
          details: i.details ?? "",
          quantity: String(i.quantity).replace(".", ","),
          price: i.included ? "" : centavosParaTexto(i.unitPriceCents),
          billing: i.billing,
          included: !!i.included,
        }),
      ),
    });
    setMeta({
      id: q.id,
      number: q.number,
      code: q.code ?? null,
      status: q.status,
      publicUrl: d.publicUrl,
      createdAt: q.createdAt,
      sentAt: q.sentAt,
      viewedAt: q.viewedAt,
      decidedAt: q.decidedAt,
      decisionName: q.decisionName,
      decisionNote: q.decisionNote,
      contactName: d.contact?.name ?? null,
      contactEmail: d.contact?.email ?? null,
      contactPhone: d.contact?.phone || d.contact?.whatsapp || null,
    });
    setSujo(false);
    // Orçamento antigo sem contato preenchido: traz o do cliente (salva no próximo "Salvar").
    if (!q.contactName && !q.contactPhone)
      contatoDoCliente(q.clientId).then((ct) => {
        if (!ct) return;
        setF((p) =>
          p && p.clientId === q.clientId && !p.contactName && !p.contactPhone
            ? { ...p, contactName: ct.nome, contactPhone: ct.telefone }
            : p,
        );
      });
  }, [id, novo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Avisa antes de sair com alteração não salva.
  useEffect(() => {
    if (!sujo) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [sujo]);

  const travado = meta?.status === "approved" || meta?.status === "rejected";
  const cliente = clientes.find((c) => c.id === f?.clientId) ?? null;

  function set<K extends keyof Form>(k: K, v: Form[K]) {
    setF((p) => (p ? { ...p, [k]: v } : p));
    setSujo(true);
  }
  function setItem(key: string, patch: Partial<LinhaItem>) {
    setF((p) => (p ? { ...p, items: p.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) } : p));
    setSujo(true);
  }
  function mover(idx: number, d: -1 | 1) {
    setF((p) => {
      if (!p) return p;
      const items = [...p.items];
      const j = idx + d;
      if (j < 0 || j >= items.length) return p;
      [items[idx], items[j]] = [items[j], items[idx]];
      return { ...p, items };
    });
    setSujo(true);
  }

  const itensCalc = useMemo(
    () =>
      (f?.items ?? []).map((i) => ({
        description: i.description.trim(),
        details: i.details.trim() || null,
        quantity: Number(i.quantity.replace(",", ".")) || 0,
        unitPriceCents: i.included ? 0 : (lerValorEmCentavos(i.price) ?? 0),
        billing: i.billing,
        included: i.included,
      })),
    [f?.items],
  );
  const descontoValor = useMemo(() => {
    if (!f || f.discountType === "none") return 0;
    if (f.discountType === "percent") return Math.round((Number(f.discount.replace(",", ".")) || 0) * 100);
    return lerValorEmCentavos(f.discount) ?? 0;
  }, [f]);
  const totais = calcularTotais(itensCalc, { type: f?.discountType ?? "none", value: descontoValor }, f?.vatRate ?? 0);

  // Kreativ.ae - Digital Agency — Linhas prontas para as condições, com os dados de Ajustes.
  const modelosCondicao = [
    { rotulo: "Prazo de produção", linhas: "Prazo de produção: em até 60 dias" },
    { rotulo: "Validade", linhas: "Validade do orçamento: 30 dias" },
    { rotulo: "Desconto à vista", linhas: "Desconto de 5%: no pagamento à vista" },
    { rotulo: "Pagamento", linhas: "Pagamento: 50% na aprovação e 50% na entrega" },
    { rotulo: "Pix", linhas: `Pix: ${emissor?.pix?.trim() || ""}` },
    {
      rotulo: "Dados bancários (Portugal)",
      linhas: [
        `IBAN: ${emissor?.iban ? formatarIban(emissor.iban) : ""}`,
        ...(emissor?.bic?.trim() ? [`BIC / SWIFT: ${emissor.bic.trim().toUpperCase()}`] : []),
        `Titular: ${emissor?.nome?.trim() || ""}`,
      ].join("\n"),
    },
  ];

  async function salvar(): Promise<string | null> {
    if (!f) return null;
    setSalvando(true);
    setAviso(null);
    try {
      const body = {
        clientId: f.clientId,
        title: f.title,
        currency: f.currency,
        validUntil: f.validUntil || null,
        discountType: f.discountType,
        discountValue: descontoValor,
        vatRate: f.vatRate,
        intro: f.intro,
        contactName: f.contactName,
        contactPhone: f.contactPhone,
        paymentTerms: f.paymentTerms,
        deliveryTerms: "",
        notes: f.notes,
        items: itensCalc,
      };
      const res = await fetch(novo ? "/api/quotes" : `/api/quotes/${id}`, {
        method: novo ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!d.ok) {
        setAviso({ tipo: "erro", texto: d.error ?? "Não foi possível salvar." });
        return null;
      }
      setSujo(false);
      carregarProdutos();
      if (novo) {
        router.replace(`/orcamentos/${d.quote.id}`);
        return d.quote.id;
      }
      setAviso({ tipo: "ok", texto: "Salvo." });
      await carregar();
      return id;
    } finally {
      setSalvando(false);
    }
  }

  async function acao(nome: string, fn: () => Promise<void>) {
    setOcupado(nome);
    setAviso(null);
    try {
      await fn();
    } finally {
      setOcupado(null);
    }
  }

  async function enviarWhatsapp() {
    await acao("wa", async () => {
      if (sujo && !(await salvar())) return;
      // Abre a aba já no clique (bloqueador de pop-up), aponta depois.
      const aba = window.open("about:blank", "_blank");
      const res = await fetch(`/api/quotes/${id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "whatsapp" }),
      });
      const d = await res.json();
      if (!d.ok) {
        aba?.close();
        setAviso({ tipo: "erro", texto: d.error });
        return;
      }
      if (aba) aba.location.href = d.waUrl;
      else window.location.href = d.waUrl;
      await carregar();
    });
  }

  async function enviarEmail() {
    if (emailPara === null) return;
    await acao("email", async () => {
      if (sujo && !(await salvar())) return;
      const res = await fetch(`/api/quotes/${id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "email", to: emailPara }),
      });
      const d = await res.json();
      if (!d.ok) {
        setAviso({ tipo: "erro", texto: d.error });
        return;
      }
      setEmailPara(null);
      setAviso({ tipo: "ok", texto: `Enviado para ${d.to}.` });
      await carregar();
    });
  }

  async function mudarStatus(status: string) {
    const rotulo = STATUS_UI[status]?.label.toLowerCase();
    if ((status === "approved" || status === "rejected") && !(await confirmar({ title: `Registrar como ${rotulo}?`, body: "Use quando a decisão foi tomada fora do link (WhatsApp, reunião).", confirmLabel: "Registrar", tone: status === "rejected" ? "danger" : "default" })))
      return;
    await acao(status, async () => {
      const res = await fetch(`/api/quotes/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const d = await res.json();
      if (!d.ok) setAviso({ tipo: "erro", texto: d.error });
      await carregar();
    });
  }

  async function duplicar() {
    await acao("dup", async () => {
      const res = await fetch(`/api/quotes/${id}/duplicate`, { method: "POST" });
      const d = await res.json();
      if (d.ok) router.push(`/orcamentos/${d.quote.id}`);
      else setAviso({ tipo: "erro", texto: d.error });
    });
  }

  async function excluir() {
    if (!(await confirmar({ title: "Excluir este orçamento?", body: "O link enviado ao cliente para de funcionar. Não dá para desfazer.", confirmLabel: "Excluir orçamento" }))) return;
    await acao("del", async () => {
      const res = await fetch(`/api/quotes/${id}`, { method: "DELETE" });
      if (res.ok) {
        setSujo(false);
        router.push("/orcamentos");
      }
    });
  }

  if (!f)
    return (
      <div className="flex justify-center py-20">
        {aviso ? <p className="text-zinc-400">{aviso.texto}</p> : <Loader2 className="h-5 w-5 animate-spin text-volt" />}
      </div>
    );

  const st = meta ? (STATUS_UI[meta.status] ?? STATUS_UI.draft) : STATUS_UI.draft;
  const moeda = (c: number) => formatarMoeda(c, f.currency);

  const previaData: QuoteDocData = {
    number: meta?.number ?? 0,
    code: meta?.code ?? null,
    title: f.title || "Sem título",
    status: meta?.status ?? "draft",
    currency: f.currency,
    validUntil: f.validUntil || null,
    discountType: f.discountType,
    discountValue: descontoValor,
    vatRate: f.vatRate,
    intro: f.intro || null,
    paymentTerms: f.paymentTerms || null,
    deliveryTerms: f.deliveryTerms || null,
    notes: f.notes || null,
    createdAt: meta?.createdAt ?? new Date().toISOString(),
    sentAt: meta?.sentAt ?? null,
    decidedAt: meta?.decidedAt ?? null,
    decisionName: meta?.decisionName ?? null,
    items: itensCalc.filter((i) => i.description),
    client: {
      name: cliente?.name ?? "Cliente",
      legalName: cliente?.legalName ?? null,
      document: cliente?.document ?? null,
      docType: cliente?.docType ?? null,
      email: cliente?.email ?? null,
      whatsapp: cliente?.whatsapp ?? null,
      billingEmail: cliente?.billingEmail ?? null,
      address: cliente?.address ?? null,
      neighborhood: cliente?.neighborhood ?? null,
      postcode: cliente?.postcode ?? null,
      city: cliente?.city ?? null,
      state: cliente?.state ?? null,
      country: cliente?.country ?? "BR",
    },
    contactName: f.contactName.trim() || meta?.contactName || null,
    contactPhone: f.contactPhone.trim() || meta?.contactPhone || null,
    emissor,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/orcamentos"
            aria-label="Voltar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.09] text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            {meta ? (
              <NumeroEditavel
                meta={meta}
                onTrocar={(code) => setMeta((m) => (m ? { ...m, code } : m))}
              />
            ) : (
              <p className="font-mono text-[12px] text-zinc-500">Novo orçamento</p>
            )}
            <h1 className="truncate font-display text-2xl font-bold tracking-tight text-white">
              {f.title || "Sem título"}
            </h1>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>
            {st.label}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex items-center rounded-full border border-white/[0.09] p-0.5" role="group" aria-label="Cor do PDF">
            {([false, true] as const).map((pb) => (
              <button
                key={String(pb)}
                type="button"
                aria-pressed={pdfPb === pb}
                onClick={() => setPdfPb(pb)}
                className={`rounded-full px-3 py-2 text-[12px] font-semibold ${pdfPb === pb ? "bg-white/[0.08] text-white" : "text-zinc-500 hover:text-zinc-300"}`}
              >
                {pb ? "P&B" : "Azul"}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={gerandoPdf}
            onClick={async () => {
              setGerandoPdf(true);
              try {
                // A folha só existe na pré-visualização: abre, gera e volta como estava.
                const estava = previa;
                if (!estava) flushSync(() => setPrevia(true));
                const el = document.querySelector<HTMLElement>(".doc-folha");
                if (!el) throw new Error("Documento não encontrado.");
                const pt = cliente?.country === "PT";
                const numero = meta ? numeroOrcamento(meta.number, meta.code) : "rascunho";
                await baixarPdfDaFolha(
                  el,
                  `${pt ? "Proposta" : "Orçamento"} ${numero} - ${f.title || "Sem título"}`.slice(0, 120),
                  { pb: pdfPb },
                );
                if (!estava) setPrevia(false);
              } catch (err) {
                setAviso({ tipo: "erro", texto: err instanceof Error ? err.message : "Não foi possível gerar o PDF." });
              } finally {
                setGerandoPdf(false);
              }
            }}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 hover:text-white disabled:opacity-60"
          >
            {gerandoPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {gerandoPdf ? "Gerando…" : "Baixar PDF"}
          </button>
          <button
            type="button"
            onClick={() => setPrevia((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 hover:text-white"
          >
            {previa ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {previa ? "Editar" : "Pré-visualizar"}
          </button>
          {!travado && (
            <button
              type="button"
              onClick={salvar}
              disabled={salvando || (!sujo && !novo)}
              className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt transition-transform hover:scale-[1.03] disabled:opacity-50 disabled:hover:scale-100"
            >
              {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {novo ? "Criar orçamento" : sujo ? "Salvar" : "Salvo"}
            </button>
          )}
        </div>
      </div>

      {aviso && (
        <p
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-[13px] ${
            aviso.tipo === "ok" ? "border-volt/30 text-volt" : "border-red-400/30 text-red-300"
          }`}
        >
          {aviso.texto}
        </p>
      )}
      {travado && (
        <p className="rounded-xl border border-white/[0.09] px-4 py-2.5 text-[13px] text-zinc-400">
          {meta?.status === "approved" ? "Aprovado" : "Recusado"} por {meta?.decisionName} em {quando(meta?.decidedAt ?? null)}
          {meta?.decisionNote ? ` — “${meta.decisionNote}”` : ""}. Para mudar valores, duplique.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {previa ? (
            <div className="rounded-2xl bg-[#e9ebe4] p-3 sm:p-6">
              <QuoteDocument q={previaData} />
            </div>
          ) : (
            <fieldset disabled={travado} className="space-y-5">
              <section className="grid gap-4 rounded-2xl border border-white/[0.07] bg-panel p-5 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className={labelCls}>Cliente</span>
                  <select
                    value={f.clientId}
                    onChange={(e) => {
                      const novoId = e.target.value;
                      set("clientId", novoId);
                      const c = clientes.find((x) => x.id === novoId);
                      if (c && novo) set("currency", c.country === "PT" ? "EUR" : "BRL");
                      // Traz o contato e o telefone do cliente; dá para editar depois.
                      set("contactName", "");
                      set("contactPhone", "");
                      if (novoId)
                        contatoDoCliente(novoId).then((ct) => {
                          if (!ct) return;
                          setF((p) =>
                            p && p.clientId === novoId
                              ? { ...p, contactName: p.contactName || ct.nome, contactPhone: p.contactPhone || ct.telefone }
                              : p,
                          );
                        });
                    }}
                    className={`${inputCls} mt-1.5`}
                  >
                    <option value="">Escolha…</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {clientes.length === 0 && (
                    <span className="mt-1 block text-[12px] text-zinc-500">
                      Nenhum cliente ativo. <Link href="/clientes" className="text-volt">Cadastre em Clientes</Link>.
                    </span>
                  )}
                </label>
                {/* Kreativ.ae - Digital Agency — Destinatário: quem recebe e telefone. */}
                <label>
                  <span className={labelCls}>Contato (destinatário)</span>
                  <input
                    value={f.contactName}
                    onChange={(e) => set("contactName", e.target.value)}
                    placeholder={meta?.contactName || "Nome de quem recebe"}
                    className={`${inputCls} mt-1.5`}
                  />
                </label>
                <label>
                  <span className={labelCls}>Telefone do contato</span>
                  <input
                    value={f.contactPhone}
                    onChange={(e) => set("contactPhone", e.target.value)}
                    inputMode="tel"
                    placeholder={meta?.contactPhone || (cliente?.whatsapp ? `+${cliente.whatsapp}` : "+351 900 000 000")}
                    className={`${inputCls} mt-1.5`}
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className={labelCls}>Título</span>
                  <input
                    value={f.title}
                    onChange={(e) => set("title", e.target.value)}
                    placeholder="Ex.: Site institucional + identidade visual"
                    className={`${inputCls} mt-1.5`}
                  />
                </label>
                <label>
                  <span className={labelCls}>Moeda</span>
                  <select
                    value={f.currency}
                    onChange={(e) => set("currency", e.target.value as "BRL" | "EUR")}
                    className={`${inputCls} mt-1.5`}
                  >
                    <option value="BRL">Real (R$)</option>
                    <option value="EUR">Euro (€)</option>
                  </select>
                </label>
                <label>
                  <span className={labelCls}>Válido até</span>
                  <input
                    type="date"
                    value={f.validUntil}
                    onChange={(e) => set("validUntil", e.target.value)}
                    className={`${inputCls} mt-1.5`}
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className={labelCls}>Apresentação (opcional)</span>
                  <textarea
                    value={f.intro}
                    onChange={(e) => set("intro", e.target.value)}
                    rows={3}
                    placeholder="Contexto do projeto, objetivo, o que está incluso…"
                    className={`${inputCls} mt-1.5 resize-y`}
                  />
                </label>
              </section>

              <section className="rounded-2xl border border-white/[0.07] bg-panel p-5">
                <p className="mb-3 font-display text-[15px] font-bold text-white">Itens</p>
                <div className="space-y-3">
                  {f.items.map((it, idx) => {
                    const q = Number(it.quantity.replace(",", ".")) || 0;
                    const p = lerValorEmCentavos(it.price) ?? 0;
                    return (
                      <div key={it.key} className="rounded-xl border border-white/[0.06] bg-ink/50 p-3">
                        <div className="flex gap-2">
                          <input
                            value={it.description}
                            onChange={(e) => setItem(it.key, { description: e.target.value })}
                            placeholder="Descrição (ex.: Site 5 páginas)"
                            aria-label={`Descrição do item ${idx + 1}`}
                            className={`${inputCls} font-semibold`}
                          />
                          <div className="flex shrink-0 items-center">
                            <button type="button" onClick={() => mover(idx, -1)} disabled={idx === 0} aria-label="Subir item" className="p-1.5 text-zinc-500 hover:text-white disabled:opacity-30">
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => mover(idx, 1)} disabled={idx === f.items.length - 1} aria-label="Descer item" className="p-1.5 text-zinc-500 hover:text-white disabled:opacity-30">
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setF((s) => (s ? { ...s, items: s.items.length > 1 ? s.items.filter((x) => x.key !== it.key) : [novaLinha()] } : s));
                                setSujo(true);
                              }}
                              aria-label="Remover item"
                              className="p-1.5 text-zinc-500 hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <textarea
                          value={it.details}
                          onChange={(e) => setItem(it.key, { details: e.target.value })}
                          placeholder="Detalhes (opcional)"
                          aria-label={`Detalhes do item ${idx + 1}`}
                          rows={1}
                          className={`${inputCls} mt-2 resize-y text-[12.5px]`}
                        />
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[90px_1fr_auto_130px_1fr]">
                          <input
                            value={it.quantity}
                            onChange={(e) => setItem(it.key, { quantity: e.target.value })}
                            inputMode="decimal"
                            aria-label="Quantidade"
                            className={`${inputCls} text-right tabular-nums`}
                          />
                          <input
                            value={it.included ? "Incluso" : it.price}
                            disabled={it.included}
                            onChange={(e) => setItem(it.key, { price: e.target.value })}
                            onBlur={() => {
                              const c = lerValorEmCentavos(it.price);
                              if (c !== null) setItem(it.key, { price: centavosParaTexto(c) });
                            }}
                            inputMode="decimal"
                            placeholder="Valor unitário"
                            aria-label="Valor unitário"
                            className={`${inputCls} text-right tabular-nums disabled:opacity-60`}
                          />
                          {/* Kreativ.ae - Digital Agency — Item sem custo: sai "INCLUSO" no lugar do valor. */}
                          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-1 text-[12.5px] font-semibold text-zinc-300">
                            <input
                              type="checkbox"
                              checked={it.included}
                              onChange={(e) => setItem(it.key, { included: e.target.checked })}
                              className="h-4 w-4 accent-[var(--color-volt)]"
                            />
                            Incluso
                          </label>
                          <select
                            value={it.billing}
                            onChange={(e) => setItem(it.key, { billing: e.target.value as Billing })}
                            aria-label="Cobrança"
                            className={inputCls}
                          >
                            {BILLINGS.map((b) => (
                              <option key={b.key} value={b.key}>
                                {b.label}
                              </option>
                            ))}
                          </select>
                          <p className="flex items-center justify-end text-[13.5px] font-semibold tabular-nums text-zinc-200">
                            {it.included ? (
                              "Incluso"
                            ) : (
                              <>
                                {moeda(Math.round(q * p))}
                                {BILLINGS.find((b) => b.key === it.billing)?.sufixo}
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setF((s) => (s ? { ...s, items: [...s.items, novaLinha()] } : s));
                    setSujo(true);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/15 px-4 py-2 text-[12.5px] font-semibold text-zinc-400 hover:border-volt/40 hover:text-volt"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar item
                </button>
                {produtos.length > 0 && (
                  <div className="mt-4">
                    <p className={labelCls}>Produtos prontos</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {produtos.map((p) => (
                        <span
                          key={p.id}
                          className="group inline-flex items-center rounded-full border border-white/10 text-[12px] font-semibold text-zinc-300 hover:border-volt/40"
                        >
                          <button
                            type="button"
                            title={p.details ?? undefined}
                            onClick={() => {
                              const linha = novaLinha({
                                description: p.description,
                                details: p.details ?? "",
                                price: p.included || !p.unitPriceCents ? "" : centavosParaTexto(p.unitPriceCents),
                                billing: p.billing,
                                included: p.included,
                              });
                              // Troca a linha vazia do começo, senão acrescenta no fim.
                              setF((s) => {
                                if (!s) return s;
                                const vazias = s.items.filter((i) => !i.description.trim() && !i.price.trim());
                                const base = s.items.length === 1 && vazias.length === 1 ? [] : s.items;
                                return { ...s, items: [...base, linha] };
                              });
                              setSujo(true);
                            }}
                            className="inline-flex items-center gap-1 py-1 pl-3 pr-1.5 hover:text-volt"
                          >
                            <Plus className="h-3 w-3" />
                            {p.description}
                            {p.included && <span className="font-normal text-zinc-500"> · incluso</span>}
                          </button>
                          <button
                            type="button"
                            aria-label={`Tirar ${p.description} dos produtos prontos`}
                            onClick={async () => {
                              if (
                                !(await confirmar({
                                  title: "Tirar dos produtos prontos?",
                                  body: `"${p.description}" sai da lista. Os orçamentos que já usam continuam iguais, e ele volta se você usar de novo.`,
                                  confirmLabel: "Tirar",
                                }))
                              )
                                return;
                              await fetch(`/api/quote-products/${p.id}`, { method: "DELETE" }).catch(() => undefined);
                              carregarProdutos();
                            }}
                            className="rounded-full p-1 pr-2 text-zinc-600 hover:text-red-300"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <span className="mt-1 block text-[11.5px] text-zinc-500">
                      Cada item que você salva num orçamento entra aqui, com o último valor usado.
                    </span>
                  </div>
                )}
              </section>

              <section className="grid gap-4 rounded-2xl border border-white/[0.07] bg-panel p-5 sm:grid-cols-2">
                {/* Kreativ.ae - Digital Agency — Coluna da direita de "Termos e condições":
                    uma linha por condição; o que vem antes do ":" sai em negrito. */}
                <div className="sm:col-span-2">
                  <label htmlFor="condicoes" className={labelCls}>
                    Condições (coluna da direita)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {modelosCondicao.map((m) => (
                      <button
                        key={m.rotulo}
                        type="button"
                        onClick={() => {
                          const atual = f.paymentTerms.replace(/\s+$/, "");
                          set("paymentTerms", atual ? `${atual}\n${m.linhas}` : m.linhas);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 px-3 py-1 text-[12px] font-semibold text-zinc-300 hover:border-volt/40 hover:text-volt"
                      >
                        <Plus className="h-3 w-3" />
                        {m.rotulo}
                      </button>
                    ))}
                  </div>
                  <textarea
                    id="condicoes"
                    value={f.paymentTerms}
                    onChange={(e) => set("paymentTerms", e.target.value)}
                    rows={4}
                    placeholder={"Prazo de produção: em até 60 dias\nPix: sua chave"}
                    className={`${inputCls} mt-2 resize-y`}
                  />
                  <span className="mt-1 block text-[11.5px] text-zinc-500">
                    Uma condição por linha. O que vem antes do <strong>:</strong> sai em negrito no documento.
                  </span>
                </div>
                <label className="sm:col-span-2">
                  <span className={labelCls}>Observações</span>
                  <textarea
                    value={f.notes}
                    onChange={(e) => set("notes", e.target.value)}
                    rows={2}
                    className={`${inputCls} mt-1.5 resize-y`}
                  />
                </label>
              </section>
            </fieldset>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="rounded-2xl border border-white/[0.07] bg-panel p-5">
            <p className="mb-3 font-display text-[15px] font-bold text-white">Totais</p>
            <fieldset disabled={travado} className="mb-4 grid grid-cols-[1fr_110px] gap-2">
              <select
                value={f.discountType}
                onChange={(e) => set("discountType", e.target.value as DiscountType)}
                aria-label="Tipo de desconto"
                className={inputCls}
              >
                <option value="none">Sem desconto</option>
                <option value="percent">Desconto em %</option>
                <option value="amount">Desconto em valor</option>
              </select>
              <input
                value={f.discount}
                onChange={(e) => set("discount", e.target.value)}
                disabled={f.discountType === "none"}
                inputMode="decimal"
                placeholder={f.discountType === "percent" ? "%" : "0,00"}
                aria-label="Valor do desconto"
                className={`${inputCls} text-right`}
              />
              {/* Kreativ.ae - Digital Agency — IVA opcional (Portugal / euro). */}
              {(f.currency === "EUR" || cliente?.country === "PT" || f.vatRate > 0) && (
                <label className="col-span-2 mt-1 flex cursor-pointer items-center gap-2 text-[13px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={f.vatRate > 0}
                    onChange={(e) => set("vatRate", e.target.checked ? IVA_PT : 0)}
                    className="h-4 w-4 accent-[var(--color-volt)]"
                  />
                  Acrescentar IVA 23%
                </label>
              )}
            </fieldset>
            <dl className="space-y-1.5 text-[13px]">
              {(totais.discountCents > 0 || totais.vatOneTimeCents > 0) && (
                <div className="flex justify-between text-zinc-400">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums">{moeda(totais.subtotalOneTimeCents)}</dd>
                </div>
              )}
              {totais.discountCents > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <dt>Desconto</dt>
                  <dd className="tabular-nums">− {moeda(totais.discountCents)}</dd>
                </div>
              )}
              {totais.vatOneTimeCents > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <dt>IVA 23%</dt>
                  <dd className="tabular-nums">+ {moeda(totais.vatOneTimeCents)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-white/[0.08] pt-2">
                <dt className="font-semibold text-zinc-300">Projeto</dt>
                <dd className="font-display text-xl font-bold tabular-nums text-white">
                  {moeda(totais.totalOneTimeCents)}
                </dd>
              </div>
              {totais.totalMonthlyCents > 0 && (
                <div className="flex justify-between text-zinc-300">
                  <dt>Mensal</dt>
                  <dd className="font-semibold tabular-nums">{moeda(totais.totalMonthlyCents)}/mês</dd>
                </div>
              )}
              {totais.totalYearlyCents > 0 && (
                <div className="flex justify-between text-zinc-300">
                  <dt>Anual</dt>
                  <dd className="font-semibold tabular-nums">{moeda(totais.totalYearlyCents)}/ano</dd>
                </div>
              )}
            </dl>
          </section>

          {meta && (
            <section className="space-y-2 rounded-2xl border border-white/[0.07] bg-panel p-5">
              <p className="mb-1 font-display text-[15px] font-bold text-white">Enviar</p>
              <button
                type="button"
                onClick={enviarWhatsapp}
                disabled={!!ocupado}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt disabled:opacity-60"
              >
                {ocupado === "wa" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
                Mandar pelo WhatsApp
              </button>
              {emailPara === null ? (
                <button
                  type="button"
                  onClick={() => setEmailPara(meta.contactEmail ?? cliente?.billingEmail ?? cliente?.email ?? "")}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 hover:text-white"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Mandar por e-mail
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-white/[0.09] p-2">
                  <input
                    type="email"
                    value={emailPara}
                    onChange={(e) => setEmailPara(e.target.value)}
                    placeholder="email@cliente.com"
                    aria-label="E-mail do destinatário"
                    autoFocus
                    className={inputCls}
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setEmailPara(null)} className="flex-1 rounded-full border border-white/[0.09] py-2 text-[12px] text-zinc-400">
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={enviarEmail}
                      disabled={!!ocupado}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-volt py-2 text-[12px] font-bold text-onvolt disabled:opacity-60"
                    >
                      {ocupado === "email" && <Loader2 className="h-3 w-3 animate-spin" />}
                      Enviar
                    </button>
                  </div>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(meta.publicUrl);
                    setAviso({ tipo: "ok", texto: "Link copiado." });
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.09] py-2 text-[12px] font-semibold text-zinc-400 hover:text-white"
                >
                  <Copy className="h-3 w-3" />
                  Copiar link
                </button>
                {meta.status !== "draft" && (
                  <a
                    href={meta.publicUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.09] py-2 text-[12px] font-semibold text-zinc-400 hover:text-white"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Abrir / PDF
                  </a>
                )}
              </div>
              {meta.status === "draft" && (
                <p className="text-[11.5px] text-zinc-500">
                  O link só abre para o cliente depois de enviado (ou marcado como enviado).
                </p>
              )}
            </section>
          )}

          {meta && (
            <section className="rounded-2xl border border-white/[0.07] bg-panel p-5 text-[12.5px]">
              <div className="mb-4 flex items-center justify-between gap-2">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Andamento</p>
                {meta.status === "sent" && vencido(f.validUntil || null) && (
                  <span className="rounded-full bg-amber-300/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                    Validade vencida
                  </span>
                )}
              </div>
              <ol className="relative space-y-4">
                {[
                  { t: "Rascunho", d: `criado ${quando(meta.createdAt) ?? ""}`, feito: true },
                  { t: "Enviado", d: meta.sentAt ? quando(meta.sentAt) : "ainda não", feito: !!meta.sentAt },
                  { t: "Visto pelo cliente", d: meta.viewedAt ? quando(meta.viewedAt) : "ainda não abriu", feito: !!meta.viewedAt },
                  {
                    t: meta.status === "rejected" ? "Recusado" : "Aprovado",
                    d: meta.decidedAt ? quando(meta.decidedAt) : "aguardando",
                    feito: !!meta.decidedAt,
                    ruim: meta.status === "rejected",
                  },
                ].map((e, i, arr) => {
                  const atual = e.feito && !(arr[i + 1]?.feito ?? false);
                  return (
                    <motion.li
                      key={e.t}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.06, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="relative flex gap-3"
                    >
                      {i < arr.length - 1 && (
                        <span
                          aria-hidden
                          className={`absolute left-[5px] top-[16px] h-[calc(100%+4px)] w-px ${arr[i + 1].feito ? "bg-volt/60" : "bg-white/10"}`}
                        />
                      )}
                      <span
                        aria-hidden
                        className={`relative mt-[3px] h-3 w-3 shrink-0 rounded-full border-2 ${
                          "ruim" in e && e.ruim && e.feito
                            ? "border-red-400 bg-red-400"
                            : e.feito
                              ? "border-volt bg-volt"
                              : "border-zinc-600 bg-transparent"
                        } ${atual ? "shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-volt)_18%,transparent)]" : ""}`}
                      />
                      <div>
                        <p className={`text-[13px] font-semibold ${e.feito ? "text-white" : "text-zinc-500"}`}>{e.t}</p>
                        <p className="text-[12px] text-zinc-500">{e.d}</p>
                      </div>
                    </motion.li>
                  );
                })}
              </ol>
              <div className="mt-4 flex flex-wrap gap-2">
                {meta.status === "draft" && (
                  <button type="button" onClick={() => mudarStatus("sent")} disabled={!!ocupado} className="rounded-full border border-white/[0.09] px-3 py-1.5 text-[12px] text-zinc-300 hover:text-white">
                    Marcar como enviado
                  </button>
                )}
                {meta.status === "sent" && (
                  <>
                    <button type="button" onClick={() => mudarStatus("approved")} disabled={!!ocupado} className="inline-flex items-center gap-1 rounded-full border border-volt/30 px-3 py-1.5 text-[12px] text-volt">
                      <Check className="h-3 w-3" /> Aprovado
                    </button>
                    <button type="button" onClick={() => mudarStatus("rejected")} disabled={!!ocupado} className="inline-flex items-center gap-1 rounded-full border border-red-400/30 px-3 py-1.5 text-[12px] text-red-300">
                      <X className="h-3 w-3" /> Recusado
                    </button>
                  </>
                )}
                {travado && (
                  <button type="button" onClick={() => mudarStatus("sent")} disabled={!!ocupado} className="rounded-full border border-white/[0.09] px-3 py-1.5 text-[12px] text-zinc-400 hover:text-white">
                    Desfazer decisão
                  </button>
                )}
              </div>
              {meta.status === "approved" && (
                <Link
                  href={`/agenda?novo=1&cliente=${f.clientId}&orcamento=${meta.id}&titulo=${encodeURIComponent(`Kickoff — ${f.title}`)}`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-volt px-3.5 py-2 text-[12px] font-bold text-onvolt"
                >
                  <CalendarPlus className="h-3.5 w-3.5" /> Agendar kickoff
                </Link>
              )}
              {meta.status === "approved" && (
                <Link
                  href={`/contratos?novo=1&cliente=${f.clientId}&orcamento=${meta.id}`}
                  className="ml-2 mt-3 inline-flex items-center gap-1.5 rounded-full border border-volt/30 px-3.5 py-2 text-[12px] font-bold text-volt"
                >
                  <FileSignature className="h-3.5 w-3.5" /> Gerar contrato
                </Link>
              )}
              {meta.status === "approved" && (
                <Link
                  href={`/faturas?novo=1&orcamento=${meta.id}`}
                  className="ml-2 mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] px-3.5 py-2 text-[12px] font-bold text-zinc-200 hover:text-white"
                >
                  <ReceiptText className="h-3.5 w-3.5" /> Gerar fatura
                </Link>
              )}
              <div className="mt-4 flex gap-2 border-t border-white/[0.06] pt-4">
                <button type="button" onClick={duplicar} disabled={!!ocupado} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.09] py-2 text-[12px] font-semibold text-zinc-400 hover:text-white">
                  <Copy className="h-3 w-3" /> Duplicar
                </button>
                <button type="button" onClick={excluir} disabled={!!ocupado} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.09] py-2 text-[12px] font-semibold text-zinc-500 hover:border-red-400/40 hover:text-red-300">
                  <Trash2 className="h-3 w-3" /> Excluir
                </button>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

/**
 * Kreativ.ae - Digital Agency — Número do orçamento, clicável: digite o seu
 * (ex.: KR-2026-01), sorteie um 0XXX ou volte ao sequencial ORC-0001.
 */
function NumeroEditavel({ meta, onTrocar }: { meta: Meta; onTrocar: (code: string | null) => void }) {
  const avisar = useToast();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(body: { code?: string | null; random?: boolean }) {
    setSalvando(true);
    setErro(null);
    const res = await fetch(`/api/quotes/${meta.id}/code`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; quote?: { code: string | null } };
    setSalvando(false);
    if (!d.ok || !d.quote) {
      setErro(d.error ?? "Não foi possível trocar o número.");
      return;
    }
    onTrocar(d.quote.code);
    setEditando(false);
    avisar(`Número agora é ${numeroOrcamento(meta.number, d.quote.code)}`);
  }

  if (!editando)
    return (
      <button
        type="button"
        onClick={() => {
          setValor(meta.code ?? "");
          setErro(null);
          setEditando(true);
        }}
        title="Trocar o número"
        className="group inline-flex items-center gap-1.5 font-mono text-[12px] text-zinc-500 hover:text-white"
      >
        {numeroOrcamento(meta.number, meta.code)}
        <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
      </button>
    );

  return (
    <div className="mb-1">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar({ code: valor.trim() || null });
        }}
        className="flex flex-wrap items-center gap-1.5"
      >
        <span className="font-mono text-[12px] text-zinc-500">#</span>
        <input
          autoFocus
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setEditando(false);
            }
          }}
          maxLength={20}
          placeholder="0472 ou KR-2026-01"
          aria-label="Número do orçamento"
          className="h-7 w-[150px] rounded-md border border-white/[0.14] bg-panel px-2 font-mono text-[12px] text-zinc-100 outline-none focus:border-volt/50"
        />
        <button type="submit" disabled={salvando} className="h-7 rounded-md bg-volt px-2.5 text-[11.5px] font-bold text-onvolt">
          Salvar
        </button>
        <button
          type="button"
          disabled={salvando}
          onClick={() => enviar({ random: true })}
          className="h-7 rounded-md border border-white/[0.14] px-2.5 text-[11.5px] font-semibold text-zinc-300 hover:text-white"
        >
          Sortear 0XXX
        </button>
        <button
          type="button"
          onClick={() => setEditando(false)}
          className="h-7 px-1.5 text-[11.5px] text-zinc-500 hover:text-white"
        >
          Cancelar
        </button>
      </form>
      <p className="mt-1 text-[11px] text-zinc-500">
        {erro ?? `Vazio volta ao sequencial ${numeroOrcamento(meta.number)}.`}
      </p>
    </div>
  );
}

export default function OrcamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-volt" />
        </div>
      }
    >
      <Editor key={id} id={id} />
    </Suspense>
  );
}
