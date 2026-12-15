"use client";
/* Kreativ.ae - Digital Agency — Antes de imprimir, encolhe a folha do orçamento /
   fatura o necessário para caber numa página A4. */
import { useEffect } from "react";

/** A4 a 96 dpi: 794 × 1123 px. */
export const A4_LARGURA_PX = 794;
export const A4_ALTURA_PX = 1123;

export function AjusteImpressao() {
  useEffect(() => {
    const folha = () => document.querySelector<HTMLElement>(".doc-folha:not(.doc-contrato)");
    const antes = () => {
      const el = folha();
      if (!el) return;
      // Mede como fica na largura do papel, com a margem de impressão (14mm ≈ 53px).
      const w = el.style.width;
      const pad = el.style.padding;
      el.style.width = `${A4_LARGURA_PX}px`;
      el.style.padding = "53px 57px";
      const altura = el.scrollHeight;
      el.style.width = w;
      el.style.padding = pad;
      el.style.setProperty("--doc-zoom", String(Math.min(1, (A4_ALTURA_PX - 4) / altura)));
    };
    const depois = () => folha()?.style.removeProperty("--doc-zoom");
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    return () => {
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", depois);
    };
  }, []);
  return null;
}
