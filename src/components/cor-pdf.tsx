"use client";
/* Kreativ.ae - Digital Agency — Escolha da cor do PDF baixado: azul (como o
   modelo da empresa) ou preto e branco. Fica lembrada neste navegador. */
import { useEffect, useState } from "react";

const CHAVE = "kreativ.pdf.pb";

export function useCorPdf(): [boolean, (v: boolean) => void] {
  const [pb, setPb] = useState(false);
  useEffect(() => {
    try {
      setPb(localStorage.getItem(CHAVE) === "1");
    } catch {}
  }, []);
  const mudar = (v: boolean) => {
    setPb(v);
    try {
      localStorage.setItem(CHAVE, v ? "1" : "0");
    } catch {}
  };
  return [pb, mudar];
}

export function CorPdf({ pb, onChange, className = "" }: { pb: boolean; onChange: (v: boolean) => void; className?: string }) {
  const opc = (ativo: boolean) =>
    `rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors ${
      ativo ? "bg-[#d1f64b] text-[#101206]" : "text-white/70 hover:text-white"
    }`;
  return (
    <div role="group" aria-label="Cor do PDF" className={`inline-flex rounded-full border border-[#ffffff38] p-0.5 ${className}`}>
      <button type="button" aria-pressed={!pb} onClick={() => onChange(false)} className={opc(!pb)}>
        Azul
      </button>
      <button type="button" aria-pressed={pb} onClick={() => onChange(true)} className={opc(pb)}>
        P&amp;B
      </button>
    </div>
  );
}
