"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, Loader2, X } from "lucide-react";

function mascaraCpf(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

function titulo(nome: string): string {
  return nome.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

/** Barra do cliente: baixar PDF e dar o aceite (nome, CPF, li e concordo). */
export function ContractAccept({
  token,
  status,
  hash,
  nomeSugerido,
}: {
  token: string;
  status: string;
  hash: string;
  nomeSugerido: string;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState(titulo(nomeSugerido));
  const [cpf, setCpf] = useState("");
  const [concordo, setConcordo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function aceitar() {
    setEnviando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/public/contracts/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nome, document: cpf, agree: concordo, hash }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setErro(data.error ?? "Não foi possível registrar o aceite.");
        return;
      }
      setAberto(false);
      router.refresh();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  const btn =
    "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-bold transition-transform hover:scale-[1.02] disabled:opacity-60";
  const pronto = nome.trim().split(/\s+/).length >= 2 && cpf.replace(/\D/g, "").length === 11 && concordo;

  return (
    <div className="no-print mx-auto mb-5 max-w-[820px]">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#101206] px-4 py-3 text-white sm:px-5">
        <p className="text-[13px] text-white/75">
          {status === "accepted"
            ? "Aceite registrado. Obrigado! Baixe o PDF para assinar no gov.br, se combinado."
            : status === "signed"
              ? "Contrato assinado. Obrigado!"
              : status === "cancelled"
                ? "Este contrato foi cancelado."
                : "Leia o contrato com calma e, se estiver de acordo, dê o aceite por aqui."}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className={`${btn} border border-white/20 text-white`}>
            <Download className="h-4 w-4" />
            Baixar PDF
          </button>
          {status === "sent" && (
            <button type="button" onClick={() => setAberto(true)} className={`${btn} bg-[#d1f64b] text-[#101206]`}>
              <Check className="h-4 w-4" />
              Dar o aceite
            </button>
          )}
        </div>
      </div>

      {aberto && (
        <div className="mt-3 rounded-2xl border border-black/[0.08] bg-white p-5 text-[#1a1c22] shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <p className="font-display text-[17px] font-bold">Aceite do contrato</p>
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="text-[#6b707a]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-[13px] text-[#5a5f69]">
            Ficam registrados seu nome, CPF, data, hora e o endereço de acesso, junto com o texto exato que você
            aceitou.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_200px]">
            <label className="block text-[12px] font-semibold text-[#4a4e57]">
              Nome completo
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                autoFocus
                autoComplete="name"
                className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2.5 text-[14px] font-normal outline-none focus:border-[#101206]"
              />
            </label>
            <label className="block text-[12px] font-semibold text-[#4a4e57]">
              CPF
              <input
                value={cpf}
                onChange={(e) => setCpf(mascaraCpf(e.target.value))}
                inputMode="numeric"
                placeholder="000.000.000-00"
                className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2.5 text-[14px] font-normal tabular-nums outline-none focus:border-[#101206]"
              />
            </label>
          </div>
          <label className="mt-3 flex items-start gap-2.5 text-[13px] leading-snug text-[#1a1c22]">
            <input
              type="checkbox"
              checked={concordo}
              onChange={(e) => setConcordo(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#101206]"
            />
            Li o contrato inteiro e concordo com todas as cláusulas, em nome da contratante.
          </label>
          {erro && <p className="mt-2 text-[13px] text-[#b03030]">{erro}</p>}
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={enviando || !pronto}
              onClick={aceitar}
              className={`${btn} bg-[#101206] text-[#d1f64b]`}
            >
              {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar aceite
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
