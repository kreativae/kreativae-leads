/**
 * Números por extenso em português (Brasil), para contrato:
 * "15 (quinze) dias", "R$ 5.200,00 (cinco mil e duzentos reais)".
 */

const UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
  "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos",
  "setecentos", "oitocentos", "novecentos"];

function feminino(s: string): string {
  return s
    .replace(/\bum\b/g, "uma")
    .replace(/\bdois\b/g, "duas")
    .replace(/entos\b/g, "entas");
}

/** 0–999, sem o "zero" quando faz parte de um número maior. */
function grupo(n: number): string {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c) partes.push(CENTENAS[c]);
  if (resto) {
    if (resto < 20) partes.push(UNIDADES[resto]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
    }
  }
  return partes.join(" e ");
}

const ESCALAS: [singular: string, plural: string][] = [
  ["", ""],
  ["mil", "mil"],
  ["milhão", "milhões"],
  ["bilhão", "bilhões"],
];

/** Inteiro não negativo por extenso. `fem`: "uma", "duas", "duzentas". */
export function numeroPorExtenso(n: number, fem = false): string {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) throw new Error("Use um inteiro não negativo.");
  if (n >= 1e12) throw new Error("Número grande demais.");
  if (n === 0) return "zero";

  const grupos: number[] = [];
  for (let x = n; x > 0; x = Math.floor(x / 1000)) grupos.push(x % 1000);

  const partes: { texto: string; valor: number }[] = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i];
    if (!g) continue;
    let texto: string;
    if (i === 0) texto = fem ? feminino(grupo(g)) : grupo(g);
    else if (i === 1) texto = g === 1 ? "mil" : `${fem ? feminino(grupo(g)) : grupo(g)} mil`;
    else texto = `${grupo(g)} ${g === 1 ? ESCALAS[i][0] : ESCALAS[i][1]}`;
    partes.push({ texto, valor: g });
  }

  // "e" antes do último grupo quando ele é < 100 ou centena redonda:
  // mil e duzentos, mil e cinquenta — mas mil duzentos e trinta.
  return partes
    .map((p, i) => {
      if (i === 0) return p.texto;
      const ultimo = i === partes.length - 1;
      const liga = ultimo && (p.valor < 100 || p.valor % 100 === 0);
      return `${liga ? " e " : " "}${p.texto}`;
    })
    .join("");
}

const MOEDAS = {
  BRL: { um: "real", varios: "reais", centUm: "centavo", centVarios: "centavos" },
  EUR: { um: "euro", varios: "euros", centUm: "cêntimo", centVarios: "cêntimos" },
} as const;

/** Valor em centavos por extenso: "cinco mil e duzentos reais e cinquenta centavos". */
export function valorPorExtenso(centavos: number, moeda: string = "BRL"): string {
  const m = MOEDAS[moeda as keyof typeof MOEDAS] ?? MOEDAS.BRL;
  const inteiro = Math.floor(Math.round(centavos) / 100);
  const cent = Math.round(centavos) % 100;
  const partes: string[] = [];
  if (inteiro > 0 || cent === 0) {
    const ext = numeroPorExtenso(inteiro);
    // "um milhão de reais", mas "um milhão e duzentos mil reais".
    const de = inteiro >= 1e6 && inteiro % 1e6 === 0 ? " de" : "";
    partes.push(`${ext}${de} ${inteiro === 1 ? m.um : m.varios}`);
  }
  if (cent > 0) partes.push(`${numeroPorExtenso(cent)} ${cent === 1 ? m.centUm : m.centVarios}`);
  return partes.join(" e ");
}
