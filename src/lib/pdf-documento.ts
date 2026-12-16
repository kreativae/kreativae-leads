/* Kreativ.ae - Digital Agency — Salva a folha do orçamento / fatura como PDF
   (A4, uma página; colorido como o modelo ou em preto e branco), sem passar pela janela de impressão.
   As bibliotecas só carregam no clique. Só roda no navegador. */
import { A4_ALTURA_PX, A4_LARGURA_PX } from "@/components/ajuste-impressao";

/** O layout de celular esconde colunas da tabela; no PDF sai sempre o de computador. */
function forcarLayoutDeComputador(raiz: HTMLElement) {
  raiz.classList.add("doc-pc");
  raiz
    .querySelectorAll<HTMLElement>('[class*="sm:table-cell"], [class*="sm:block"], [class*="sm:flex"]')
    .forEach((e) => e.classList.remove("hidden"));
  raiz.querySelectorAll<HTMLElement>('[class~="sm:hidden"]').forEach((e) => e.remove());
  raiz.querySelectorAll<HTMLElement>('[class~="sm:grid-cols-2"]').forEach((e) => {
    e.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";
  });
  raiz.querySelectorAll<HTMLElement>('[class~="sm:text-right"]').forEach((e) => {
    e.style.textAlign = "right";
  });
  raiz.querySelectorAll<HTMLElement>('[class~="sm:w-[351px]"]').forEach((e) => {
    e.style.width = "351px";
  });
}

export async function baixarPdfDaFolha(
  folha: HTMLElement,
  nome: string,
  { pb = false }: { pb?: boolean } = {},
): Promise<void> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);

  // Cópia fora da tela, na largura do papel e com a margem de impressão.
  const caixa = document.createElement("div");
  caixa.setAttribute("aria-hidden", "true");
  caixa.style.cssText = `position:fixed;left:-20000px;top:0;width:${A4_LARGURA_PX}px;background:#fff;pointer-events:none;`;
  const copia = folha.cloneNode(true) as HTMLElement;
  forcarLayoutDeComputador(copia);
  Object.assign(copia.style, {
    width: `${A4_LARGURA_PX}px`,
    maxWidth: "none",
    margin: "0",
    border: "0",
    borderRadius: "0",
    boxShadow: "none",
    padding: "0",
    filter: pb ? "grayscale(1)" : "none",
  });
  if (pb) copia.style.setProperty("--doc-acento", "#111111");
  caixa.appendChild(copia);
  document.body.appendChild(caixa);

  try {
    await document.fonts.ready;
    const largura = A4_LARGURA_PX;
    const altura = Math.max(copia.scrollHeight, A4_ALTURA_PX);
    const imagem = await toJpeg(copia, {
      quality: 0.94,
      pixelRatio: 2.5,
      backgroundColor: "#ffffff",
      width: largura,
      height: altura,
      cacheBust: false,
    });

    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
    const pw = 210;
    const ph = 297;
    // Cabe na largura; se for comprido demais, encolhe até caber na altura (uma página só).
    let iw = pw;
    let ih = (pw * altura) / largura;
    if (ih > ph) {
      ih = ph;
      iw = (ph * largura) / altura;
    }
    pdf.addImage(imagem, "JPEG", (pw - iw) / 2, 0, iw, ih, undefined, "FAST");
    pdf.setProperties({ title: nome, creator: "kreativ.ae" });
    pdf.save(`${nome.replace(/[\\/:*?"<>|]+/g, "-")}.pdf`);
  } finally {
    caixa.remove();
  }
}
