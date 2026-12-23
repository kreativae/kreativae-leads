import { formatarDocumento } from "@/lib/clients";
import { numeroPorExtenso, valorPorExtenso } from "@/lib/extenso";
import { formatarMoeda } from "@/lib/quotes";

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */

export const CONTRACT_STATUSES = ["draft", "sent", "accepted", "signed", "cancelled"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  draft: "Rascunho",
  sent: "Enviado",
  accepted: "Aceito pelo link",
  signed: "Assinado",
  cancelled: "Cancelado",
};

/** A contratada, como sai no bloco de assinaturas. */
export const CONTRATADA = "KREATIV.AE – CREATIVE DIGITAL AGENCY LTDA";

export function numeroContrato(n: number): string {
  return `CTR-${String(n).padStart(4, "0")}`;
}

/* ------------------------------------------------------------------ */
/* Campos                                                              */
/* ------------------------------------------------------------------ */

export type TipoCampo = "texto" | "textoLongo" | "inteiro" | "percentual" | "dinheiro" | "data";

export interface CampoContrato {
  key: string;
  label: string;
  tipo: TipoCampo;
  grupo: "Partes" | "Objeto" | "Prazos" | "Valores" | "Assinatura";
  ajuda?: string;
}

/** Campos que o modelo usa. Valores sempre gravados como texto. */
export const CAMPOS: CampoContrato[] = [
  { key: "contratante_nome", label: "Contratante (razão social / nome)", tipo: "texto", grupo: "Partes" },
  {
    key: "contratante_qualificacao",
    label: "Qualificação do contratante",
    tipo: "textoLongo",
    grupo: "Partes",
    ajuda: "Gerada do cadastro do cliente (tipo, endereço, documento). Pode ajustar.",
  },
  { key: "contratante_representante", label: "Quem assina pelo contratante", tipo: "texto", grupo: "Partes" },
  { key: "contratada_representante", label: "Quem assina pela kreativ.ae", tipo: "texto", grupo: "Partes" },
  { key: "dominio", label: "Domínio", tipo: "texto", grupo: "Objeto" },
  { key: "plataforma", label: "Plataforma", tipo: "texto", grupo: "Objeto" },
  { key: "prazo_layout", label: "Layout inicial (dias corridos)", tipo: "inteiro", grupo: "Prazos" },
  { key: "prazo_aprovacao", label: "Aprovação do layout (dias corridos)", tipo: "inteiro", grupo: "Prazos" },
  { key: "reformulacoes", label: "Reformulações completas", tipo: "inteiro", grupo: "Prazos" },
  { key: "prazo_materiais", label: "Envio de materiais (dias corridos)", tipo: "inteiro", grupo: "Prazos" },
  { key: "prazo_desenvolvimento", label: "Desenvolvimento (dias corridos)", tipo: "inteiro", grupo: "Prazos" },
  { key: "prazo_homologacao", label: "Homologação (dias úteis)", tipo: "inteiro", grupo: "Prazos" },
  { key: "garantia", label: "Suporte e garantia (dias corridos)", tipo: "inteiro", grupo: "Prazos" },
  { key: "produtos", label: "Produtos cadastrados pela kreativ.ae", tipo: "inteiro", grupo: "Prazos" },
  { key: "valor_total", label: "Valor total", tipo: "dinheiro", grupo: "Valores" },
  {
    key: "forma_pagamento",
    label: "Forma de pagamento",
    tipo: "texto",
    grupo: "Valores",
    ajuda: "Completa a frase “a ser pago via …”.",
  },
  { key: "pct_assinatura", label: "% na assinatura", tipo: "percentual", grupo: "Valores" },
  { key: "pct_layout", label: "% na aprovação do layout", tipo: "percentual", grupo: "Valores" },
  { key: "pct_entrega", label: "% na entrega", tipo: "percentual", grupo: "Valores" },
  { key: "multa_atraso", label: "Multa por atraso (%)", tipo: "percentual", grupo: "Valores" },
  { key: "foro", label: "Foro", tipo: "texto", grupo: "Assinatura" },
  { key: "local_assinatura", label: "Local", tipo: "texto", grupo: "Assinatura" },
  { key: "data_assinatura", label: "Data", tipo: "data", grupo: "Assinatura" },
];

const CAMPO_POR_KEY = new Map(CAMPOS.map((c) => [c.key, c]));

export type Variaveis = Record<string, string>;

/** Valores padrão do modelo de site (os do contrato original). */
export const PADROES: Variaveis = {
  contratada_representante: "FÁBIO HENRIQUE",
  plataforma: "WordPress",
  prazo_layout: "15",
  prazo_aprovacao: "7",
  reformulacoes: "2",
  prazo_materiais: "10",
  prazo_desenvolvimento: "40",
  prazo_homologacao: "10",
  garantia: "90",
  produtos: "10",
  forma_pagamento: "cartão de crédito",
  pct_assinatura: "30",
  pct_layout: "40",
  pct_entrega: "30",
  multa_atraso: "2",
  foro: "Londrina/PR",
  local_assinatura: "Londrina, PR",
};

/* ------------------------------------------------------------------ */
/* Pré-preenchimento a partir do cliente e do orçamento                */
/* ------------------------------------------------------------------ */

export interface ClienteParaContrato {
  name: string;
  legalName: string | null;
  docType: string | null;
  document: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string;
  website: string | null;
}

/** Marca de campo faltando: aparece destacada e impede o envio. */
export function faltando(rotulo: string): string {
  return `⟦${rotulo}⟧`;
}

function cepFormatado(cep: string | null, country: string): string | null {
  if (!cep) return null;
  const d = cep.replace(/\D/g, "");
  if (country === "BR" && d.length === 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}-${d.slice(5)}`;
  return cep.trim();
}

/** "pessoa jurídica de direito privado, com sede na …, inscrita no CNPJ/MF sob nº …" */
export function qualificacao(c: ClienteParaContrato): string {
  const pf = c.docType === "cpf";
  const endereco = [c.address?.trim(), c.neighborhood?.trim()].filter(Boolean).join(", ");
  const cidade = c.city?.trim()
    ? `${c.city.trim()}${c.state?.trim() ? ` (${c.state.trim().toUpperCase()})` : ""}`
    : null;
  const cep = cepFormatado(c.postcode, c.country);
  const doc = c.document ? formatarDocumento(c.document, c.docType) : null;

  const partes = [
    pf ? "pessoa física" : "pessoa jurídica de direito privado",
    `${pf ? "residente e domiciliada na" : "com sede na"} ${endereco || faltando("endereço")}`,
    `na cidade de ${cidade || faltando("cidade")}`,
    c.country === "BR" ? `CEP ${cep || faltando("CEP")}` : cep ? `código postal ${cep}` : null,
  ];
  const docTexto =
    c.docType === "cnpj"
      ? `inscrita no CNPJ/MF sob nº ${doc || faltando("CNPJ")}`
      : c.docType === "cpf"
        ? `inscrita no CPF/MF sob nº ${doc || faltando("CPF")}`
        : c.docType === "nif"
          ? `com NIF nº ${doc || faltando("NIF")}`
          : c.docType === "vat"
            ? `com número de IVA (VAT) ${doc || faltando("VAT")}`
            : doc
              ? `documento nº ${doc}`
              : c.country === "PT"
                ? `com NIF nº ${faltando("NIF")}`
                : `inscrita no CNPJ/MF sob nº ${faltando("CNPJ")}`;
  return [...partes.filter(Boolean), docTexto].join(", ");
}

/** "https://www.vzan.com.br/" → "www.vzan.com.br" */
export function dominioDe(site: string | null): string {
  if (!site) return "";
  return site.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
}

export function hojeIso(fuso = "America/Sao_Paulo"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(new Date());
}

/** Só o que vem do cadastro do cliente (criação e "importar cliente"). */
export function variaveisDoCliente(c: ClienteParaContrato, representante: string | null): Variaveis {
  const dominio = dominioDe(c.website);
  return {
    contratante_nome: (c.legalName?.trim() || c.name).toUpperCase(),
    contratante_qualificacao: qualificacao(c),
    contratante_representante: (representante ?? "").toUpperCase(),
    // Sem site no cadastro, o domínio já escrito no contrato fica.
    ...(dominio ? { dominio } : {}),
  };
}

export function variaveisIniciais(opts: {
  cliente: ClienteParaContrato;
  representante: string | null;
  valorCentavos: number | null;
  hoje: string;
}): Variaveis {
  return {
    ...PADROES,
    dominio: "",
    ...variaveisDoCliente(opts.cliente, opts.representante),
    valor_total: opts.valorCentavos != null ? String(opts.valorCentavos) : "",
    data_assinatura: opts.hoje,
  };
}

/* ------------------------------------------------------------------ */
/* Validação dos campos vindos do formulário                           */
/* ------------------------------------------------------------------ */

/** Limpa o que veio do formulário: só chaves conhecidas, texto curto. */
export function lerVariaveis(entrada: unknown): Variaveis {
  const out: Variaveis = {};
  if (!entrada || typeof entrada !== "object") return out;
  for (const [k, v] of Object.entries(entrada as Record<string, unknown>)) {
    if (!CAMPO_POR_KEY.has(k)) continue;
    if (typeof v !== "string" && typeof v !== "number") continue;
    out[k] = String(v).trim().slice(0, 2000);
  }
  return out;
}

/** Problemas que impedem mandar o contrato ao cliente. */
export function problemas(vars: Variaveis, corpo: string): string[] {
  const erros: string[] = [];
  const usados = camposUsados(corpo);
  for (const key of usados) {
    const campo = CAMPO_POR_KEY.get(key);
    if (!campo) continue;
    const v = (vars[key] ?? "").trim();
    if (!v) {
      erros.push(`Preencha “${campo.label}”.`);
      continue;
    }
    if ((campo.tipo === "inteiro" || campo.tipo === "percentual") && !/^\d{1,6}$/.test(v))
      erros.push(`“${campo.label}” precisa ser um número inteiro.`);
    if (campo.tipo === "dinheiro" && (!/^\d+$/.test(v) || Number(v) <= 0))
      erros.push(`“${campo.label}” precisa ser um valor maior que zero.`);
    if (campo.tipo === "data" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) erros.push(`“${campo.label}” inválida.`);
    if (v.includes("⟦")) erros.push(`Complete “${campo.label}” (${v.match(/⟦([^⟧]+)⟧/)?.[1] ?? "dado"} faltando).`);
  }
  if (["pct_assinatura", "pct_layout", "pct_entrega"].every((k) => usados.has(k))) {
    const soma = ["pct_assinatura", "pct_layout", "pct_entrega"].reduce((s, k) => s + (Number(vars[k]) || 0), 0);
    if (soma !== 100) erros.push(`As etapas de pagamento somam ${soma}% — precisam somar 100%.`);
  }
  const desconhecidos = [...usados].filter((k) => !CAMPO_POR_KEY.has(k) && !CALCULADOS.has(k));
  for (const k of desconhecidos) erros.push(`O texto usa {{${k}}}, que não existe.`);
  // Marca de campo que sobrou solta no texto depois de uma edição.
  for (const m of corpo.matchAll(/⟦([^⟧\n]*)⟧?/g)) erros.push(`Complete “${m[1] || "campo"}” no texto do contrato.`);
  return erros;
}

/* ------------------------------------------------------------------ */
/* Preenchimento do texto                                              */
/* ------------------------------------------------------------------ */

const CALCULADOS = new Set(["parcela_assinatura", "parcela_layout", "parcela_entrega"]);
const RE_CAMPO = /\{\{\s*([a-z_]+)\s*(?:\|\s*([a-z]+)\s*)?\}\}/g;

export function camposUsados(corpo: string): Set<string> {
  const s = new Set<string>();
  for (const m of corpo.matchAll(RE_CAMPO)) s.add(m[1]);
  // O bloco de assinaturas mostra o nome da contratante.
  if (corpo.includes("[[assinaturas]]")) s.add("contratante_nome");
  return s;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro",
  "outubro", "novembro", "dezembro"];

export function dataPorExtenso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

/**
 * Divide o total pelas etapas em centavos; a última leva o resto, então a
 * soma das parcelas é sempre exatamente o total.
 */
export function parcelas(totalCentavos: number, pcts: number[]): number[] {
  const out: number[] = [];
  let acumulado = 0;
  pcts.forEach((p, i) => {
    if (i === pcts.length - 1) out.push(totalCentavos - acumulado);
    else {
      const v = Math.floor((totalCentavos * p) / 100);
      out.push(v);
      acumulado += v;
    }
  });
  return out;
}

function valorFormatado(key: string, filtro: string | undefined, vars: Variaveis, moeda: string): string {
  const campo = CAMPO_POR_KEY.get(key);
  const bruto = (vars[key] ?? "").trim();

  if (CALCULADOS.has(key)) {
    const total = Number(vars.valor_total);
    if (!total) return faltando("valor");
    const pcts = ["pct_assinatura", "pct_layout", "pct_entrega"].map((k) => Number(vars[k]) || 0);
    const idx = ["parcela_assinatura", "parcela_layout", "parcela_entrega"].indexOf(key);
    return formatarMoeda(parcelas(total, pcts)[idx], moeda);
  }
  if (!campo) return faltando(key);
  if (!bruto) return faltando(campo.label);

  if (campo.tipo === "dinheiro") {
    const c = Number(bruto);
    if (!Number.isFinite(c)) return faltando(campo.label);
    return `${formatarMoeda(c, moeda)} (${valorPorExtenso(c, moeda)})`;
  }
  if (campo.tipo === "data") return dataPorExtenso(bruto);
  if (filtro && /^\d+$/.test(bruto)) {
    const n = Number(bruto);
    if (filtro === "n") return `${bruto} (${numeroPorExtenso(n)})`;
    if (filtro === "nf") return `${bruto} (${numeroPorExtenso(n, true)})`;
    if (filtro === "pct") return `${bruto}% (${numeroPorExtenso(n)} por cento)`;
  }
  return bruto;
}

/**
 * Troca os {{campos}} pelos valores. Campo vazio vira ⟦marca⟧.
 * Assina só a empresa: o bloco sai como [[assinaturas-empresa]]. Textos aceitos
 * antes disso guardam [[assinaturas]] e continuam com a pessoa, como foram aceitos.
 */
export function preencher(corpo: string, vars: Variaveis, moeda = "BRL"): string {
  return corpo.replace(/\[\[assinaturas\]\]/g, "[[assinaturas-empresa]]").replace(RE_CAMPO, (_m, key: string, filtro?: string) => valorFormatado(key, filtro, vars, moeda));
}

/* ------------------------------------------------------------------ */
/* Marcação → blocos (renderizados sem HTML cru)                        */
/* ------------------------------------------------------------------ */

export type Trecho = { texto: string; negrito: boolean; faltando: boolean };
export type Bloco =
  | { tipo: "titulo"; linhas: Trecho[][] }
  | { tipo: "secao"; linhas: Trecho[][] }
  | { tipo: "paragrafo"; linhas: Trecho[][]; direita: boolean }
  | { tipo: "assinaturas"; comPessoa: boolean };

function trechos(linha: string): Trecho[] {
  const out: Trecho[] = [];
  linha.split(/(\*\*[^*]+\*\*)/g).forEach((parte) => {
    if (!parte) return;
    const negrito = parte.startsWith("**") && parte.endsWith("**") && parte.length > 4;
    const texto = negrito ? parte.slice(2, -2) : parte;
    texto.split(/(⟦[^⟧]*⟧)/g).forEach((t) => {
      if (t) out.push({ texto: t, negrito, faltando: t.startsWith("⟦") });
    });
  });
  return out;
}

export function blocos(textoPreenchido: string): Bloco[] {
  const out: Bloco[] = [];
  for (const bruto of textoPreenchido.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const linhas = bruto.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!linhas.length) continue;
    if (linhas.length === 1 && /^\[\[assinaturas(-empresa)?\]\]$/.test(linhas[0].trim())) {
      out.push({ tipo: "assinaturas", comPessoa: linhas[0].trim() === "[[assinaturas]]" });
      continue;
    }
    if (linhas.every((l) => /^#\s/.test(l)) && linhas.every((l) => !/^##/.test(l))) {
      out.push({ tipo: "titulo", linhas: linhas.map((l) => trechos(l.replace(/^#\s+/, ""))) });
      continue;
    }
    if (linhas.every((l) => /^##\s/.test(l))) {
      out.push({ tipo: "secao", linhas: linhas.map((l) => trechos(l.replace(/^##\s+/, ""))) });
      continue;
    }
    const direita = linhas.every((l) => /^>\s?/.test(l));
    out.push({
      tipo: "paragrafo",
      direita,
      linhas: linhas.map((l) => trechos(direita ? l.replace(/^>\s?/, "") : l)),
    });
  }
  return out;
}

/** Texto puro (sem marcação) — é o que o hash do aceite protege. */
export function textoPuro(textoPreenchido: string, vars: Variaveis): string {
  return textoPreenchido
    .replace(/\[\[assinaturas-empresa\]\]/g, `${vars.contratante_nome ?? ""}\n${CONTRATADA}`)
    .replace(/\[\[assinaturas\]\]/g, `${vars.contratante_nome ?? ""} / ${vars.contratante_representante ?? ""}\n${CONTRATADA} / ${vars.contratada_representante ?? ""}`)
    .replace(/\*\*/g, "")
    .replace(/^#+\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

/** Mensagem do WhatsApp com o link do contrato. */
export function mensagemContrato(opts: { nome: string | null; numero: number; link: string }): string {
  const ola = opts.nome ? `Olá, ${opts.nome}!` : "Olá!";
  return `${ola} Segue o contrato ${numeroContrato(opts.numero)} da kreativ.ae para leitura e aceite:\n${opts.link}\n\nPelo link dá pra ler tudo, baixar em PDF e dar o aceite. Qualquer dúvida, é só responder aqui.`;
}

/* ------------------------------------------------------------------ */
/* Kreativ.ae - Digital Agency — Edição por blocos do contrato montado  */
/* ------------------------------------------------------------------ */

/** Blocos do texto com os {{campos}}: um por parágrafo, título ou cláusula. */
export function separarBlocos(corpo: string): string[] {
  return corpo.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((b) => b.replace(/^\n+|\s+$/g, "")).filter((b) => b.trim());
}

export function juntarBlocos(bs: string[]): string {
  return `${bs.join("\n\n")}\n`;
}

/** Marcação do começo das linhas do bloco ("## ", "# ", "> "), fora do que a pessoa edita. */
function prefixoDoBloco(bruto: string): string {
  const linhas = bruto.split("\n").filter((l) => l.trim());
  if (linhas.every((l) => /^##\s/.test(l))) return "## ";
  if (linhas.every((l) => /^#\s/.test(l))) return "# ";
  if (linhas.every((l) => /^>\s?/.test(l))) return "> ";
  return "";
}

function semPrefixo(bruto: string): string {
  return prefixoDoBloco(bruto) ? bruto.replace(/^(#{1,2}|>)[^\S\n]*/gm, "") : bruto;
}

/** O bloco como aparece no contrato montado (valores no lugar dos campos). */
export function textoDoBloco(bruto: string, vars: Variaveis, moeda: string): string {
  return preencher(semPrefixo(bruto), vars, moeda);
}

const ehLetra = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/**
 * Devolve o bloco com os {{campos}} no lugar depois de editado já preenchido:
 * o que não foi mexido continua ligado ao passo 1; o valor que a pessoa mudou
 * vira texto fixo. Na dúvida, fica texto fixo — o contrato sai como foi lido.
 */
export function reaplicarCampos(bruto: string, vars: Variaveis, moeda: string, editado: string): string {
  if (editado === textoDoBloco(bruto, vars, moeda)) return bruto;
  const fonte = semPrefixo(bruto);
  const faixas: { ini: number; fim: number; campo: string }[] = [];
  let original = "";
  let ultimo = 0;
  for (const m of fonte.matchAll(RE_CAMPO)) {
    original += fonte.slice(ultimo, m.index);
    const ini = original.length;
    original += valorFormatado(m[1], m[2], vars, moeda);
    faixas.push({ ini, fim: original.length, campo: m[0] });
    ultimo = m.index + m[0].length;
  }
  original += fonte.slice(ultimo);

  // Trecho mexido = entre o começo e o fim que continuam iguais.
  const menor = Math.min(original.length, editado.length);
  let p = 0;
  while (p < menor && original[p] === editado[p]) p++;
  let s = 0;
  while (s < menor - p && original[original.length - 1 - s] === editado[editado.length - 1 - s]) s++;
  const meio = editado.slice(p, editado.length - s);

  const manter: { ini: number; fim: number; campo: string }[] = [];
  for (const f of faixas) {
    const valor = original.slice(f.ini, f.fim);
    let ini = -1;
    if (f.fim <= p) ini = f.ini;
    else if (f.ini >= original.length - s) ini = f.ini + editado.length - original.length;
    else if (valor.length >= 4) {
      const i = meio.indexOf(valor);
      const repetido = faixas.some((o) => o !== f && original.slice(o.ini, o.fim) === valor);
      if (i >= 0 && !repetido && meio.indexOf(valor, i + 1) < 0) ini = p + i;
    }
    if (ini < 0) continue;
    const fim = ini + valor.length;
    // "10" que virou "100" não é mais o campo.
    if (ehLetra(valor[0]) && ehLetra(editado[ini - 1]) && !ehLetra(original[f.ini - 1])) continue;
    if (ehLetra(valor[valor.length - 1]) && ehLetra(editado[fim]) && !ehLetra(original[f.fim])) continue;
    manter.push({ ini, fim, campo: f.campo });
  }
  manter.sort((a, b) => a.ini - b.ini);

  let out = "";
  let pos = 0;
  for (const f of manter) {
    if (f.ini < pos) continue;
    out += editado.slice(pos, f.ini) + f.campo;
    pos = f.fim;
  }
  out += editado.slice(pos);

  const prefixo = prefixoDoBloco(bruto);
  return prefixo ? out.split("\n").map((l) => (l.trim() ? prefixo + l : l)).join("\n") : out;
}

/* ------------------------------------------------------------------ */
/* Kreativ.ae - Digital Agency — Trilha de auditoria                    */
/* ------------------------------------------------------------------ */

type Momento = string | Date | null;
export interface DadosTrilha {
  status: string;
  createdAt: Momento;
  sentAt: Momento;
  viewedAt: Momento;
  acceptedAt: Momento;
  acceptedName: string | null;
  acceptedDocument: string | null;
  acceptedIp: string | null;
  acceptedUserAgent?: string | null;
  signedAt: Momento;
  signedNote: string | null;
}
export interface EventoTrilha {
  titulo: string;
  em: string | Date;
  /** Só a data é conhecida (assinatura no gov.br). */
  soData?: boolean;
  detalhes: string[];
}

/** O que está registrado, na ordem em que aconteceu. */
export function trilha(k: DadosTrilha): EventoTrilha[] {
  const out: EventoTrilha[] = [];
  if (k.createdAt) out.push({ titulo: "Contrato criado", em: k.createdAt, detalhes: [] });
  if (k.sentAt) out.push({ titulo: "Enviado para aceite", em: k.sentAt, detalhes: [] });
  if (k.viewedAt) out.push({ titulo: "Aberto pelo cliente", em: k.viewedAt, detalhes: ["Primeira abertura do link."] });
  if (k.acceptedAt)
    out.push({
      titulo: "Aceito eletronicamente",
      em: k.acceptedAt,
      detalhes: [
        k.acceptedName ? `Nome: ${k.acceptedName}` : "",
        k.acceptedDocument ? `CPF: ${formatarDocumento(k.acceptedDocument, "cpf")}` : "",
        k.acceptedIp ? `IP: ${k.acceptedIp}` : "",
        k.acceptedUserAgent ? `Navegador: ${k.acceptedUserAgent}` : "",
      ].filter(Boolean),
    });
  // Pode ter voltado a rascunho e sido reenviado: vale a hora, não a etapa.
  out.sort((a, b) => new Date(a.em).getTime() - new Date(b.em).getTime());
  if (k.signedAt)
    out.push({
      titulo: "Marcado como assinado",
      em: k.signedAt,
      soData: true,
      detalhes: k.signedNote ? [`Observação: ${k.signedNote}`] : [],
    });
  return out;
}
