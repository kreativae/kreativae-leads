/* Kreativ.ae - Digital Agency — Documento comprido (contrato, trilha de
   auditoria) em PDF A4 com quantas páginas precisar. Os cortes caem sempre
   entre duas linhas, nunca no meio do texto. Só roda no navegador. */
import { A4_ALTURA_PX, A4_LARGURA_PX } from "@/components/ajuste-impressao";

const MARGEM_X = 76;
const MARGEM_TOPO = 72;
const MARGEM_BASE = 76;

/** Faixas verticais [topo, base] que não podem ser cortadas. */
export type Faixa = [number, number];

/** Onde cada página começa. `faixas` em px, a partir do topo do documento. */
export function cortes(faixas: Faixa[], alturaTotal: number, alturaPagina: number): number[] {
  const inicios = [0];
  let inicio = 0;
  while (alturaTotal - inicio > alturaPagina) {
    let corte = inicio + alturaPagina;
    // Sobe o corte até não atravessar nenhuma faixa.
    for (;;) {
      const atravessa = faixas.filter(([a, b]) => a < corte && b > corte && a > inicio);
      if (!atravessa.length) break;
      corte = Math.min(...atravessa.map(([a]) => a));
    }
    inicio = corte;
    inicios.push(inicio);
  }
  return inicios;
}

function medirFaixas(raiz: HTMLElement): Faixa[] {
  const base = raiz.getBoundingClientRect().top;
  const faixas: Faixa[] = [];
  const nos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (nos.nextNode()) {
    range.selectNodeContents(nos.currentNode);
    for (const r of range.getClientRects()) if (r.height) faixas.push([r.top - base, r.bottom - base]);
  }
  raiz.querySelectorAll<HTMLElement>(".doc-evitar-quebra").forEach((e) => {
    const r = e.getBoundingClientRect();
    faixas.push([r.top - base, r.bottom - base]);
  });
  // Título de seção fica junto do começo do parágrafo seguinte.
  raiz.querySelectorAll<HTMLElement>(".doc-evitar-quebra-depois").forEach((e) => {
    const r = e.getBoundingClientRect();
    const seguinte = e.nextElementSibling?.getBoundingClientRect();
    faixas.push([r.top - base, (seguinte ? Math.min(seguinte.bottom, seguinte.top + 44) : r.bottom) - base]);
  });
  return faixas;
}

/**
 * Prende cada linha do parágrafo onde o navegador a quebrou. A captura refaz a
 * quebra por conta própria e às vezes difere por um fio, o que poderia
 * empurrar uma linha para fora da página.
 */
function fixarLinhas(raiz: HTMLElement) {
  const range = document.createRange();
  raiz.querySelectorAll<HTMLElement>("p > span.block").forEach((bloco) => {
    const justificado = getComputedStyle(bloco).textAlign === "justify";
    const linhas: HTMLElement[] = [];
    let topo = -Infinity;
    for (const trecho of Array.from(bloco.children)) {
      const no = trecho.firstChild;
      if (!(no instanceof Text)) return;
      const texto = no.data;
      let ini = 0;
      const guardar = (fim: number) => {
        if (fim <= ini) return;
        const parte = trecho.cloneNode(false) as HTMLElement;
        parte.textContent = texto.slice(ini, fim);
        linhas[linhas.length - 1].appendChild(parte);
        ini = fim;
      };
      for (let i = 0; i < texto.length; i++) {
        if (/\s/.test(texto[i])) continue;
        range.setStart(no, i);
        range.setEnd(no, i + 1);
        const r = range.getClientRects()[0];
        if (!r || r.top - topo < 8) continue;
        topo = r.top;
        if (linhas.length) guardar(i);
        linhas.push(document.createElement("span"));
      }
      if (linhas.length) guardar(texto.length);
    }
    if (!linhas.length) return;
    linhas.forEach((l, i) => {
      l.style.cssText = `display:block;white-space:nowrap;text-align-last:${justificado && i < linhas.length - 1 ? "justify" : "auto"};`;
    });
    bloco.replaceChildren(...linhas);
  });
}

export async function baixarPdfPaginado(folha: HTMLElement, nome: string, rodape: string): Promise<number> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const largura = A4_LARGURA_PX - 2 * MARGEM_X;

  const caixa = document.createElement("div");
  caixa.setAttribute("aria-hidden", "true");
  caixa.style.cssText = `position:fixed;left:-20000px;top:0;width:${A4_LARGURA_PX}px;background:#fff;pointer-events:none;`;
  const pagina = document.createElement("div");
  pagina.style.cssText = `position:relative;width:${A4_LARGURA_PX}px;height:${A4_ALTURA_PX}px;background:#fff;overflow:hidden;`;
  const janela = document.createElement("div");
  janela.style.cssText = `position:absolute;left:${MARGEM_X}px;top:${MARGEM_TOPO}px;width:${largura}px;overflow:hidden;`;
  const copia = folha.cloneNode(true) as HTMLElement;
  copia.querySelectorAll<HTMLElement>('[class~="sm:grid-cols-2"]').forEach((e) => {
    e.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";
  });
  Object.assign(copia.style, {
    width: `${largura}px`,
    maxWidth: "none",
    margin: "0",
    padding: "0",
    border: "0",
    borderRadius: "0",
    boxShadow: "none",
    background: "#fff",
  });
  // A captura não hifeniza igual à tela: sem hífen, as linhas medidas são as que saem.
  copia.querySelectorAll<HTMLElement>("p").forEach((e) => {
    e.style.hyphens = "manual";
  });
  janela.appendChild(copia);
  pagina.appendChild(janela);
  caixa.appendChild(pagina);
  document.body.appendChild(caixa);

  try {
    await document.fonts.ready;
    fixarLinhas(copia);
    const util = A4_ALTURA_PX - MARGEM_TOPO - MARGEM_BASE;
    const total = copia.scrollHeight;
    const inicios = cortes(medirFaixas(copia), total, util);
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
    for (let i = 0; i < inicios.length; i++) {
      const fim = inicios[i + 1] ?? total;
      janela.style.height = `${fim - inicios[i]}px`;
      copia.style.marginTop = `${-inicios[i]}px`;
      const imagem = await toJpeg(pagina, {
        quality: 0.92,
        pixelRatio: 2.2,
        backgroundColor: "#ffffff",
        width: A4_LARGURA_PX,
        height: A4_ALTURA_PX,
      });
      if (i) pdf.addPage();
      pdf.addImage(imagem, "JPEG", 0, 0, 210, 297, undefined, "FAST");
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(120, 124, 132);
      pdf.text(`${rodape} · ${i + 1}/${inicios.length}`, 210 - 20, 297 - 10, { align: "right" });
    }
    pdf.setProperties({ title: nome, creator: "kreativ.ae" });
    pdf.save(`${nome.replace(/[\\/:*?"<>|]+/g, "-")}.pdf`);
    return inicios.length;
  } finally {
    caixa.remove();
  }
}
