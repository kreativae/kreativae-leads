"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, Loader2, X } from "lucide-react";
import { baixarPdfDaFolha } from "@/lib/pdf-documento";
import { CorPdf, useCorPdf } from "@/components/cor-pdf";

/** Barra do cliente: baixar PDF e aprovar/recusar (com nome). */
export function QuoteActions({
  token,
  status,
  expirado,
  nomeSugerido,
  pt,
  nomeArquivo,
}: {
  token: string;
  status: string;
  expirado: boolean;
  nomeSugerido: string;
  pt: boolean;
  /** Nome do PDF baixado, ex.: "Proposta #0472 - Website". */
  nomeArquivo: string;
}) {
  const router = useRouter();
  const [modo, setModo] = useState<"approve" | "reject" | null>(null);
  const [nome, setNome] = useState(nomeSugerido);
  const [nota, setNota] = useState("");
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [pb, setPb] = useCorPdf();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const aberto = status === "sent";

  async function decidir() {
    if (!modo) return;
    setEnviando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/public/quotes/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: modo, name: nome, note: nota }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setErro(data.error ?? "Não foi possível registrar.");
        return;
      }
      setModo(null);
      router.refresh();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  const btn =
    "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-bold transition-transform hover:scale-[1.02] disabled:opacity-60";

  return (
    <div className="no-print mx-auto mb-5 max-w-[820px]">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#101206] px-4 py-3 text-white sm:px-5">
        <p className="text-[13px] text-white/75">
          {status === "approved"
            ? `${pt ? "Proposta" : "Orçamento"} aprovado. Obrigado! Em breve entramos em contato.`
            : status === "rejected"
              ? "Resposta registrada. Obrigado pelo retorno."
              : expirado
                ? "A validade passou — fale com a gente para atualizar os valores."
                : `Confira os detalhes e responda por aqui.`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <CorPdf pb={pb} onChange={setPb} />
          <button
            type="button"
            disabled={gerandoPdf}
            onClick={async () => {
              const el = document.querySelector<HTMLElement>(".doc-folha");
              if (!el) return;
              setGerandoPdf(true);
              try {
                await baixarPdfDaFolha(el, nomeArquivo, { pb });
              } catch {
                window.print(); // sem o gerador, cai na impressão do navegador
              } finally {
                setGerandoPdf(false);
              }
            }}
            className={`${btn} border border-[#ffffff38] hover:bg-[#ffffff14] text-white`}
          >
            {gerandoPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {gerandoPdf ? "Gerando…" : "Baixar PDF"}
          </button>
          {aberto && !expirado && (
            <>
              <button
                type="button"
                onClick={() => setModo("reject")}
                className={`${btn} border border-[#ffffff38] hover:bg-[#ffffff14] text-white/80`}
              >
                Recusar
              </button>
              <button type="button" onClick={() => setModo("approve")} className={`${btn} bg-[#d1f64b] text-[#101206]`}>
                <Check className="h-4 w-4" />
                Aprovar
              </button>
            </>
          )}
        </div>
      </div>

      {modo && (
        <div className="mt-3 rounded-2xl border border-black/[0.08] bg-white p-5 text-[#1a1c22] shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <p className="font-display text-[17px] font-bold">
              {modo === "approve" ? `Aprovar ${pt ? "a proposta" : "o orçamento"}` : "Recusar"}
            </p>
            <button type="button" onClick={() => setModo(null)} aria-label="Fechar" className="text-[#6b707a]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <label className="mt-3 block text-[12px] font-semibold text-[#4a4e57]">
            Seu nome
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoFocus
              className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2.5 text-[14px] font-normal outline-none focus:border-[#101206]"
            />
          </label>
          <label className="mt-3 block text-[12px] font-semibold text-[#4a4e57]">
            {modo === "approve" ? "Algum comentário? (opcional)" : "Pode contar o motivo? (opcional)"}
            <textarea
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              rows={3}
              className="mt-1 w-full resize-none rounded-xl border border-black/15 px-3 py-2.5 text-[14px] font-normal outline-none focus:border-[#101206]"
            />
          </label>
          {erro && <p className="mt-2 text-[13px] text-[#b03030]">{erro}</p>}
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={enviando || nome.trim().length < 2}
              onClick={decidir}
              className={`${btn} ${modo === "approve" ? "bg-[#101206] text-[#d1f64b]" : "bg-[#b03030] text-white"}`}
            >
              {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
              {modo === "approve" ? "Confirmar aprovação" : "Confirmar recusa"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
