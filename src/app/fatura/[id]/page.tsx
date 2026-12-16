"use client";
/* Kreativ.ae - Digital Agency — Fatura pronta para baixar: Original e Cópia. */

import { use, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { ArrowLeft, Ban, Check, Download, Loader2, Undo2 } from "lucide-react";
import { QuoteDocument, type QuoteDocData } from "@/components/quote-document";
import { useConfirm, useToast } from "@/components/ui/overlay";
import { AjusteImpressao } from "@/components/ajuste-impressao";
import { baixarPdfDaFolha } from "@/lib/pdf-documento";
import { CorPdf, useCorPdf } from "@/components/cor-pdf";

interface Fatura {
  id: string;
  code: string;
  status: string;
  issuedOn: string;
  dueOn: string | null;
  quoteId: string | null;
  snapshot: QuoteDocData;
}

type Via = "original" | "copia";
const NOME_VIA: Record<Via, string> = { original: "Original", copia: "Cópia" };

export default function FaturaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const confirmar = useConfirm();
  const avisar = useToast();
  const [f, setF] = useState<Fatura | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [via, setVia] = useState<Via>("original");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    fetch(`/api/invoices/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { ok?: boolean; invoice?: Fatura; error?: string }) =>
        d.ok && d.invoice ? setF(d.invoice) : setErro(d.error ?? "Fatura não encontrada."),
      )
      .catch(() => setErro("Não foi possível carregar a fatura."));
  }, [id]);

  const [gerando, setGerando] = useState<string | null>(null);
  const [pb, setPb] = useCorPdf();

  /**
   * Cada via vira um PDF próprio, baixado direto (sem janela de impressão):
   * troca o selo Original/Cópia, gera o arquivo e passa para a próxima.
   */
  async function baixar(vias: Via[]) {
    if (!f || gerando) return;
    const folha = () => document.querySelector<HTMLElement>(".doc-folha");
    try {
      for (const v of vias) {
        setGerando(NOME_VIA[v]);
        flushSync(() => setVia(v));
        const el = folha();
        if (!el) throw new Error("Documento não encontrado.");
        await baixarPdfDaFolha(el, `Fatura ${f.code} - ${NOME_VIA[v]}`, { pb });
        // Pequena pausa entre os dois arquivos: alguns navegadores barram downloads seguidos.
        if (vias.length > 1) await new Promise((r) => setTimeout(r, 600));
      }
    } catch (err) {
      avisar({ tone: "erro", message: err instanceof Error ? err.message : "Não foi possível gerar o PDF." });
    } finally {
      setGerando(null);
    }
  }

  async function mudar(status: "paid" | "issued" | "cancelled") {
    if (!f) return;
    if (status === "cancelled") {
      const ok = await confirmar({
        title: `Anular a fatura #${f.code}?`,
        body: "Ela fica registada como anulada e o número não é reaproveitado. Para corrigir algo, anule e emita outra a partir do orçamento.",
        confirmLabel: "Anular fatura",
        tone: "danger",
      });
      if (ok !== true) return;
    }
    setOcupado(true);
    const res = await fetch(`/api/invoices/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; invoice?: Fatura; error?: string };
    setOcupado(false);
    if (!d.ok || !d.invoice) {
      avisar({ tone: "erro", message: d.error ?? "Não foi possível mudar o estado." });
      return;
    }
    setF(d.invoice);
    avisar(status === "paid" ? "Fatura marcada como paga" : status === "cancelled" ? "Fatura anulada" : "Fatura em aberto de novo");
  }

  if (erro)
    return (
      <main className="doc-publico flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-[#1a1c22]">
        <p className="text-[14px]">{erro}</p>
        <Link href="/faturas" className="text-[13px] font-semibold underline">
          Voltar às faturas
        </Link>
      </main>
    );
  if (!f)
    return (
      <main className="doc-publico flex min-h-screen items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-[#101206]" />
      </main>
    );

  const btn =
    "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[12.5px] font-bold transition-transform hover:scale-[1.02] disabled:opacity-60";
  const anulada = f.status === "cancelled";

  return (
    <main className="doc-publico min-h-screen px-3 py-6 sm:px-6 sm:py-10">
      <div className="no-print mx-auto mb-5 max-w-[820px] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#101206] px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-3">
            <Link href="/faturas" aria-label="Voltar às faturas" className="grid h-9 w-9 place-items-center rounded-full border border-[#ffffff38] hover:bg-[#ffffff14] text-white/80 hover:text-white">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <p className="text-[14px] font-bold">Fatura #{f.code}</p>
              <p className="text-[12px] text-white/60">
                {anulada ? "Anulada" : f.status === "paid" ? "Paga" : "Em aberto"} · {f.snapshot.client.name}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CorPdf pb={pb} onChange={setPb} />
            <button type="button" disabled={!!gerando} onClick={() => baixar(["original"])} className={`${btn} border border-[#ffffff38] hover:bg-[#ffffff14] text-white`}>
              Original
            </button>
            <button type="button" disabled={!!gerando} onClick={() => baixar(["copia"])} className={`${btn} border border-[#ffffff38] hover:bg-[#ffffff14] text-white`}>
              Cópia
            </button>
            <button type="button" disabled={!!gerando} onClick={() => baixar(["original", "copia"])} className={`${btn} bg-[#d1f64b] text-[#101206]`}>
              {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {gerando ? `Gerando ${gerando}…` : "Baixar os dois"}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[#4a4e57]">
          <p>Cada via baixa como um PDF próprio: A4, uma página, em azul ou preto e branco.</p>
          <div className="flex flex-wrap gap-2">
            {f.quoteId && (
              <Link href={`/orcamentos/${f.quoteId}`} className="rounded-full border border-black/10 px-3 py-1.5 font-semibold hover:bg-white">
                Ver orçamento
              </Link>
            )}
            {!anulada && f.status !== "paid" && (
              <button type="button" disabled={ocupado} onClick={() => mudar("paid")} className="inline-flex items-center gap-1 rounded-full border border-[#7fae1a]/50 px-3 py-1.5 font-semibold text-[#3d5a07] hover:bg-white">
                <Check className="h-3.5 w-3.5" /> Marcar como paga
              </button>
            )}
            {f.status === "paid" && (
              <button type="button" disabled={ocupado} onClick={() => mudar("issued")} className="inline-flex items-center gap-1 rounded-full border border-black/10 px-3 py-1.5 font-semibold hover:bg-white">
                <Undo2 className="h-3.5 w-3.5" /> Desfazer pagamento
              </button>
            )}
            {!anulada && (
              <button type="button" disabled={ocupado} onClick={() => mudar("cancelled")} className="inline-flex items-center gap-1 rounded-full border border-[#d24b4b]/30 px-3 py-1.5 font-semibold text-[#8a2a2a] hover:bg-white">
                <Ban className="h-3.5 w-3.5" /> Anular
              </button>
            )}
          </div>
        </div>
      </div>
      <AjusteImpressao />
      <QuoteDocument
        q={f.snapshot}
        fatura={{ codigo: f.code, via, emitidaEm: f.issuedOn, vencimento: f.dueOn, estado: f.status }}
      />
    </main>
  );
}
