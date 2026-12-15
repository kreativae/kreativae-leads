"use client";

import { Portal } from "./ui/overlay";
import { JourneyTrail, etapaDoStatus } from "./ui/journey";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  AtSign,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Clock4,
  ExternalLink,
  Globe,
  Link2,
  Briefcase,
  CalendarPlus,
  Loader2,
  Mail,
  FileText,
  Map,
  Pencil,
  MapPin,
  Pin,
  PinOff,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  Shuffle,
  Sparkles,
  Star,
  Stethoscope,
  Trash2,
  User2,
  UserPlus,
  Users,
  Wand2,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { LEAD_STATUSES } from "@/lib/constants";
import { copiarRico } from "@/lib/clipboard";
import { lerPref, gravarPref, type CampoFixavel } from "@/lib/message-prefs";
import {
  listarFavoritos,
  ehFavorito,
  alternarFavorito,
  removerFavorito,
  type Favorito,
} from "@/lib/message-favorites";
import {
  listarFavoritosPartes,
  ehFavoritoParte,
  alternarFavoritoParte,
  removerFavoritoParte,
  type FavoritoParte,
} from "@/lib/message-part-favorites";
import {
  buildWhatsappParts,
  buildReceita,
  ordemDasPartes,
  emailSubject,
  textoParaHtmlEmail,
  mailtoLink,
  MESSAGE_STYLES,
  waMeLink,
  type MessageStyle,
  type Slot,
} from "@/lib/messages";
import { formatPhone, paisPeloTelefone, toWhatsappDigits } from "@/lib/phone";
import { estaAbertoAgora } from "@/lib/opening-hours";
import { timeAgo } from "@/lib/format";
import { OpportunityBadge, StatusPill, statusLabel } from "@/components/badges";
import { ScoreDial } from "@/components/charts";
import type { SiteCheck } from "@/lib/site-analyzer";

export interface ClientLead {
  id: string;
  companyName: string;
  ownerName: string | null;
  segment: string;
  city: string | null;
  state: string | null;
  country: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  whatsappSource: string | null;
  email: string | null;
  website: string | null;
  websiteScore: number | null;
  websiteGrade: string | null;
  websiteChecks: SiteCheck[] | null;
  analyzedAt: string | null;
  opportunity: string;
  status: string;
  notes: string | null;
  createdAt: string;
  neighborhood: string | null;
  postcode: string | null;
  lat: number | null;
  lon: number | null;
  phoneAlt: string | null;
  instagram: string | null;
  igUsername: string | null;
  igFollowers: number | null;
  igMediaCount: number | null;
  igBiography: string | null;
  igCheckedAt: string | null;
  facebook: string | null;
  linkedin: string | null;
  openingHours: string | null;
  rating: number | null;
  reviewsCount: number | null;
  googleMapsUri: string | null;
  categoryRaw: string | null;
  extra: Record<string, unknown> | null;
  contactScore: number;
  enrichedAt: string | null;
  automationStatus: string | null;
  automationChannel: string | null;
  automationAt: string | null;
}


export function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")} mi`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(".", ",")} mil`;
  return String(n);
}


/**
 * Nome de quem esta logado, para assinar a abordagem. Guardado no modulo:
 * o drawer remonta a cada lead aberto, e refazer a chamada em cada abertura
 * seria desperdicio.
 */
let nomeCache: string | null | undefined;
let nomeEmVoo: Promise<void> | null = null;

function useMeuNome(): string | null {
  const [nome, setNome] = useState<string | null>(nomeCache ?? null);
  useEffect(() => {
    if (nomeCache !== undefined) return;
    nomeEmVoo ??= fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { user?: { name?: string } } | null) => {
        nomeCache = d?.user?.name ?? null;
      })
      .catch(() => {
        nomeCache = null;
      });
    nomeEmVoo.then(() => setNome(nomeCache ?? null));
  }, []);
  return nome;
}

/**
 * Se o interruptor "Automação ativa" (Configurações) está ligado. Ausente =
 * ligado, mesma regra do backend. Cacheado no modulo pelo mesmo motivo do
 * nome: o drawer remonta a cada lead aberto.
 */
let automacaoCache: boolean | undefined;
let automacaoEmVoo: Promise<void> | null = null;

function useAutomacaoAtiva(): boolean {
  const [ativa, setAtiva] = useState(automacaoCache ?? true);
  useEffect(() => {
    if (automacaoCache !== undefined) return;
    automacaoEmVoo ??= fetch("/api/settings/automation-enabled")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { enabled?: boolean } | null) => {
        automacaoCache = d?.enabled ?? true;
      })
      .catch(() => {
        automacaoCache = true;
      });
    automacaoEmVoo.then(() => setAtiva(automacaoCache ?? true));
  }, []);
  return ativa;
}

/** Rotulo de cada item favoritavel, na ordem em que aparecem no painel de favoritos. */
const SLOTS_COM_LABEL: [Slot, string][] = [
  ["saudacao", "Saudação"],
  ["apresentacao", "Apresentação"],
  ["gancho", "Gancho"],
  ["cta", "Proposta"],
  ["fecho", "Fechamento"],
];

export function LeadDrawer({
  lead,
  onClose,
  onUpdate,
  onPatched,
  onDelete,
  onPrev,
  onNext,
}: {
  lead: ClientLead;
  onClose: () => void;
  /** Navegacao pela lista de origem; ausente = nao ha vizinho daquele lado. */
  onPrev?: () => void;
  onNext?: () => void;
  onUpdate: (id: string, patch: { status?: string; notes?: string }) => Promise<void>;
  onPatched: (lead: ClientLead) => void;
  onDelete: (id: string) => void;
}) {
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [enrichMsg, setEnrichMsg] = useState<string | null>(null);
  const [automating, setAutomating] = useState<"whatsapp" | "email" | null>(null);
  const [automateMsg, setAutomateMsg] = useState<string | null>(null);
  const [automateOk, setAutomateOk] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState<"whatsapp" | "fixo" | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [horariosAbertos, setHorariosAbertos] = useState(false);
  // Altura de cada textarea da lista "Em partes" segue o CONTEUDO, nao uma
  // estimativa de caracteres por linha: essa estimativa era calibrada para
  // tela estreita, e numa tela larga o texto quebra em menos linhas do que
  // a conta previa, deixando a caixa com sobra vazia por baixo.
  const partesRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  function ajustarAlturaParte(el: HTMLTextAreaElement | null) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }
  // Cliente criado a partir deste lead (undefined = ainda consultando).
  const [clienteId, setClienteId] = useState<string | null | undefined>(undefined);
  const [virandoCliente, setVirandoCliente] = useState(false);
  useEffect(() => {
    let vivo = true;
    fetch(`/api/clients?leadId=${lead.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { clients?: { id: string }[] } | null) => {
        if (vivo) setClienteId(d?.clients?.[0]?.id ?? null);
      })
      .catch(() => vivo && setClienteId(null));
    return () => {
      vivo = false;
    };
  }, [lead.id]);

  async function virarCliente() {
    setVirandoCliente(true);
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromLeadId: lead.id }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; client?: { id: string }; clientId?: string };
      const id = data.client?.id ?? data.clientId;
      if (id) {
        setClienteId(id);
        if (lead.status !== "won") onPatched({ ...lead, status: "won" });
        window.location.href = `/clientes?cliente=${id}`;
      } else window.alert(data.error ?? "Não foi possível criar o cliente.");
    } finally {
      setVirandoCliente(false);
    }
  }
  const [igBusy, setIgBusy] = useState(false);
  const [igMsg, setIgMsg] = useState<string | null>(null);
  const [msgStyle, setMsgStyle] = useState<MessageStyle>("consultivo");
  const [msgVariant, setMsgVariant] = useState(0);
  const [usarDiagnostico, setUsarDiagnostico] = useState(false);
  // Cada um destes tres tem uma versao "fixada": o usuario prende o valor
  // atual e ele passa a valer para o proximo lead e sobrevive a um F5, em
  // vez de voltar ao padrao a cada troca. So o padrao muda quando NAO esta
  // fixado — e por isso o estado inicial olha o localStorage antes de cair
  // no comportamento de sempre.
  const prefSobre = lerPref("diferenciais");
  const [incluirSobre, setIncluirSobre] = useState(
    prefSobre?.fixado ? prefSobre.valor : false,
  );
  const [fixarSobre, setFixarSobre] = useState(prefSobre?.fixado ?? false);

  // Ligada por padrao quando ha e-mail: assinatura e convencao de e-mail,
  // nao de WhatsApp. So esse padrao e ignorado quando o usuario fixou um
  // valor proprio.
  const prefAssinatura = lerPref("assinatura");
  const [incluirAssinatura, setIncluirAssinatura] = useState(
    prefAssinatura?.fixado ? prefAssinatura.valor : !!lead.email,
  );
  const [fixarAssinatura, setFixarAssinatura] = useState(
    prefAssinatura?.fixado ?? false,
  );
  // null = usar o texto gerado. Qualquer mudanca no gerador limpa a edicao,
  // senao o usuario trocaria de estilo e continuaria vendo o texto antigo.
  const [editado, setEditado] = useState<string[] | null>(null);
  const [copiadoIdx, setCopiadoIdx] = useState<number | null>(null);
  // Deslocamento de variante por parte: permite trocar so o item 4 sem
  // mexer nos outros. Zerado sempre que o gerador muda como um todo.
  const [desvios, setDesvios] = useState<number[]>([]);
  const prefModoBloco = lerPref("modoBloco");
  const [modoBloco, setModoBloco] = useState(
    prefModoBloco?.fixado ? prefModoBloco.valor : false,
  );
  const situacaoAtual: "comSite" | "semSite" = lead.website ? "comSite" : "semSite";
  const [favoritos, setFavoritos] = useState<Favorito[]>(() => listarFavoritos());
  const [mostrarFavoritos, setMostrarFavoritos] = useState(false);
  const favoritoAtual = favoritos.find(
    (f) => f.style === msgStyle && f.variant === msgVariant,
  );

  /** Favorita ou desfavorita a combinacao (estilo, variante) atual. */
  function favoritarAtual() {
    setFavoritos(alternarFavorito(msgStyle, msgVariant, situacaoAtual));
  }

  /** Aplica um favorito: refaz a receita com os dados DESTE lead. */
  function usarFavorito(fav: Favorito) {
    setMsgStyle(fav.style);
    setMsgVariant(fav.variant);
    setEditado(null);
    setDesvios([]);
    // Uma mensagem inteira favoritada e um recomeco: qualquer item forcado
    // de antes pode nem existir mais nesse novo estilo (o "curto" nao tem
    // fecho, por exemplo).
    setForcados({});
    setMostrarFavoritos(false);
  }

  // --- favoritos POR ITEM (item 1, item 3, item 5...) -----------------
  const [favoritosPartes, setFavoritosPartes] = useState<FavoritoParte[]>(
    () => listarFavoritosPartes(),
  );
  // Indice forcado por item: o que faz "Usar" (de um favorito de item)
  // realmente prender aquela frase, enquanto os outros itens continuam
  // variando normalmente.
  const [forcados, setForcados] = useState<Partial<Record<Slot, number>>>({});

  const ordemAtual = ordemDasPartes({
    includeAbout: incluirSobre,
    includeSignature: incluirAssinatura,
    style: msgStyle,
  });

  /** Estilo e situacao que identificam um favorito deste item — null quando o item nao varia por isso. */
  function chaveDoItem(slot: Slot): { style: MessageStyle | null; situacao: "comSite" | "semSite" | null } {
    return {
      style: slot === "saudacao" ? null : msgStyle,
      situacao: slot === "gancho" || slot === "cta" || slot === "fecho" ? situacaoAtual : null,
    };
  }

  /** A receita (indices) de fato usada na parte i, incluindo desvio proprio e itens forcados. */
  function receitaDaLinha(i: number) {
    const d = desvios[i] ?? 0;
    return buildReceita(lead, {
      style: msgStyle,
      variant: msgVariant + d * 7,
      useAnalysis: usarDiagnostico && temDiagnostico,
      includeAbout: incluirSobre,
      forcarIndices: forcados,
    });
  }

  /** Favorita ou desfavorita a frase que esta na tela agora, na parte i. */
  function favoritarParte(i: number) {
    const slot = ordemAtual[i];
    if (slot !== "saudacao" && slot !== "apresentacao" && slot !== "gancho" && slot !== "cta" && slot !== "fecho")
      return;
    const receita = receitaDaLinha(i);
    const indice = receita[slot];
    if (indice === null) return; // diagnostico automatico, ou "curto" sem fecho: nao ha o que favoritar
    const { style, situacao } = chaveDoItem(slot);
    setFavoritosPartes(alternarFavoritoParte(slot, style, situacao, indice));
  }

  const favoritosPartesAplicaveis = favoritosPartes.filter(
    (f) => f.situacao === null || f.situacao === situacaoAtual,
  );

  /** Aplica um favorito de item: prende so aquele item, sem mexer no resto da mensagem. */
  function usarFavoritoParte(fav: FavoritoParte) {
    const estiloMudou = fav.style !== null && fav.style !== msgStyle;
    if (estiloMudou) setMsgStyle(fav.style as MessageStyle);
    setForcados((atual) => {
      // Trocar de estilo invalida os OUTROS itens forcados que dependem de
      // estilo (a lista de frases e outra); a saudacao sobrevive, porque
      // nao depende de estilo.
      const base = estiloMudou ? { saudacao: atual.saudacao } : { ...atual };
      return { ...base, [fav.slot]: fav.indice };
    });
    setEditado(null);
    setMostrarFavoritos(false);
  }
  const [fixarModoBloco, setFixarModoBloco] = useState(
    prefModoBloco?.fixado ?? false,
  );

  /**
   * Alterna um dos tres campos fixaveis. Quando esta fixado, toda mudanca de
   * valor grava junto — senao o usuario mudaria de ideia num lead e a
   * preferencia fixada ficaria desatualizada ate ele mexer de novo.
   */
  function alternarFixavel(
    campo: CampoFixavel,
    fixado: boolean,
    setValor: (fn: (v: boolean) => boolean) => void,
  ) {
    setValor((v) => {
      const novo = !v;
      if (fixado) gravarPref(campo, true, novo);
      return novo;
    });
  }

  /** Liga/desliga o cadeado. Ligar grava o valor de agora; desligar nao apaga o ultimo valor salvo, so para de aplica-lo. */
  function alternarFixar(
    campo: CampoFixavel,
    valorAtual: boolean,
    setFixado: (fn: (v: boolean) => boolean) => void,
  ) {
    setFixado((v) => {
      const novo = !v;
      gravarPref(campo, novo, valorAtual);
      return novo;
    });
  }
  const meuNome = useMeuNome();
  const automacaoAtiva = useAutomacaoAtiva();
  const [editandoContato, setEditandoContato] = useState(false);
  // Ficha em abas: cada lead abre no Resumo.
  const [aba, setAba] = useState<"resumo" | "site" | "abordagem" | "notas">("resumo");
  useEffect(() => setAba("resumo"), [lead.id]);
  const [salvandoContato, setSalvandoContato] = useState(false);
  const [erroContato, setErroContato] = useState<string | null>(null);
  const [form, setForm] = useState({
    ownerName: "",
    phone: "",
    whatsapp: "",
    email: "",
    website: "",
    address: "",
    country: "BR" as "BR" | "PT",
  });
  const [mudandoPais, setMudandoPais] = useState(false);

  // O telefone com código (+351/+55) contradiz o país do lead? Aí a
  // abordagem sairia no idioma errado — vale avisar.
  const paisDoTelefone =
    paisPeloTelefone(lead.phone) ??
    paisPeloTelefone(lead.whatsapp ? `+${lead.whatsapp}` : null);
  const paisDivergente = paisDoTelefone && paisDoTelefone !== lead.country ? paisDoTelefone : null;

  async function mudarPais(pais: "BR" | "PT") {
    setMudandoPais(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country: pais }),
      });
      const data = (await res.json()) as { ok: boolean; lead?: ClientLead };
      if (data.ok && data.lead) onPatched(data.lead);
    } catch {
      /* sem rede — o selo continua mostrando o país antigo */
    } finally {
      setMudandoPais(false);
    }
  }

  function abrirEdicao() {
    setForm({
      ownerName: lead.ownerName ?? "",
      phone: lead.phone ?? "",
      // Mostra com + para ficar claro que o codigo do pais faz parte.
      whatsapp: lead.whatsapp ? `+${lead.whatsapp}` : "",
      email: lead.email ?? "",
      website: lead.website ?? "",
      address: lead.address ?? "",
      country: lead.country === "PT" ? "PT" : "BR",
    });
    setErroContato(null);
    setEditandoContato(true);
  }

  async function salvarContato() {
    setSalvandoContato(true);
    setErroContato(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: form.ownerName,
          phone: form.phone,
          whatsapp: form.whatsapp,
          email: form.email,
          website: form.website,
          address: form.address,
          country: form.country,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        lead?: ClientLead;
        error?: string;
      };
      if (data.ok && data.lead) {
        onPatched(data.lead);
        setEditandoContato(false);
      } else {
        setErroContato(data.error ?? "Não foi possível salvar.");
      }
    } catch {
      setErroContato("Falha de conexão.");
    } finally {
      setSalvandoContato(false);
    }
  }

  useEffect(() => setNotes(lead.notes ?? ""), [lead.id, lead.notes]);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      // Combinacoes com modificador sao atalhos do navegador.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        onClose();
        return;
      }
      // As setas nao podem ser sequestradas enquanto se digita: o cursor
      // dentro das notas ou da mensagem precisa continuar funcionando.
      const alvo = e.target as HTMLElement | null;
      if (
        alvo &&
        (alvo.tagName === "INPUT" ||
          alvo.tagName === "TEXTAREA" ||
          alvo.tagName === "SELECT" ||
          alvo.isContentEditable)
      )
        return;
      if (e.key === "ArrowRight" && onNext) {
        e.preventDefault();
        onNext();
      } else if (e.key === "ArrowLeft" && onPrev) {
        e.preventDefault();
        onPrev();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onClose, onNext, onPrev]);

  const temDiagnostico = (lead.websiteChecks?.length ?? 0) > 0;
  const partesGeradas = buildWhatsappParts(lead, {
    style: msgStyle,
    variant: msgVariant,
    useAnalysis: usarDiagnostico && temDiagnostico,
    includeAbout: incluirSobre,
    includeSignature: incluirAssinatura,
    senderName: meuNome,
    forcarIndices: forcados,
  });
  // Editar uma parte congela todas: senao um clique em "Variar" trocaria as
  // nao editadas e a mensagem viraria uma colcha de retalhos.
  // Uma parte com desvio proprio e buscada de outra variante do gerador. O
  // numero de partes so depende de estilo e opcoes, nunca da variante, entao
  // o indice continua valido.
  const partesVariadas = partesGeradas.map((texto, i) => {
    const d = desvios[i] ?? 0;
    return d === 0 ? texto : (gerarCom(d)[i] ?? texto);
  });
  const partes = editado ?? partesVariadas;
  useEffect(() => {
    partesRefs.current.forEach(ajustarAlturaParte);
  }, [partes]);

  /** Gera a lista de partes para um deslocamento de variante. */
  function gerarCom(
    desvio: number,
    forcarIndicesSobrescrito?: Partial<Record<Slot, number>>,
  ): string[] {
    return buildWhatsappParts(lead, {
      style: msgStyle,
      variant: msgVariant + desvio * 7,
      useAnalysis: usarDiagnostico && temDiagnostico,
      includeAbout: incluirSobre,
      includeSignature: incluirAssinatura,
      senderName: meuNome,
      forcarIndices: forcarIndicesSobrescrito ?? forcados,
    });
  }

  /**
   * Varia so uma parte. Procura o proximo deslocamento que produza um texto
   * DIFERENTE: algumas partes tem poucas redacoes, e o sorteio por hash
   * repetiria a atual — o usuario clicaria e nada mudaria na tela.
   */
  function variarParte(i: number) {
    // Pedir outra redacao e um "nao quero mais esta": solta qualquer item
    // forcado por um favorito aplicado nesta posicao antes de procurar.
    // Sem isso, a busca giraria as 12 tentativas sem achar nada diferente,
    // porque o indice forcado ignora a variante.
    const slot = ordemAtual[i];
    const tinhaForcado =
      (slot === "saudacao" || slot === "apresentacao" || slot === "gancho" || slot === "cta" || slot === "fecho") &&
      forcados[slot] !== undefined;
    const semForcar = { ...forcados };
    if (tinhaForcado) delete semForcar[slot as Slot];

    const atual = partes[i];
    const de = desvios[i] ?? 0;
    for (let k = 1; k <= 12; k++) {
      const candidato = gerarCom(de + k, semForcar)[i];
      if (!candidato || candidato === atual) continue;
      const novos = [...desvios];
      novos[i] = de + k;
      setDesvios(novos);
      if (tinhaForcado) setForcados(semForcar);
      if (editado) setEditado(editado.map((p, j) => (j === i ? candidato : p)));
      return;
    }
    // Nenhuma redacao diferente: ainda assim solta o item forcado, porque o
    // pedido foi "quero outra coisa", nao "mantenha esta".
    if (tinhaForcado) setForcados(semForcar);
  }

  const mensagemFinal = partes.join("\n\n");
  // Dois destinos diferentes de proposito: "Chamar" abre a conversa limpa,
  // para quem quer escrever do zero; "Enviar" leva a abordagem preenchida.
  const waChatLink = lead.whatsapp ? `https://wa.me/${lead.whatsapp}` : null;
  const waLink = waMeLink(lead.whatsapp, mensagemFinal);
  const mailLink = mailtoLink(lead.email, emailSubject(lead), mensagemFinal);
  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lead.companyName} ${lead.address ?? ""} ${lead.city ?? ""}`,
  )}`;
  const phoneDisplay = formatPhone(lead.phone, lead.country);
  const whatsDisplay = formatPhone(lead.whatsapp, lead.country);
  const checks = lead.websiteChecks ?? [];

  async function analyze() {
    setAnalyzing(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/analyze`, { method: "POST" });
      const json = (await res.json()) as { ok: boolean; lead?: ClientLead; error?: string };
      if (json.ok && json.lead) onPatched(json.lead);
      else if (json.error) window.alert(json.error);
    } finally {
      setAnalyzing(false);
    }
  }

  async function enrich() {
    setEnriching(true);
    setEnrichMsg(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/enrich`, { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        lead?: ClientLead;
        error?: string;
        result?: {
          emails: string[];
          whatsapps: string[];
          ownerName: string | null;
          taxId: string | null;
          pagesScanned: string[];
        };
      };
      if (json.ok && json.lead) {
        onPatched(json.lead);
        const r = json.result;
        const bits: string[] = [];
        if (r?.emails.length) bits.push(`${r.emails.length} e-mail(s)`);
        if (r?.whatsapps.length) bits.push(`${r.whatsapps.length} WhatsApp`);
        if (r?.ownerName) bits.push(`responsável: ${r.ownerName}`);
        if (r?.taxId) bits.push("CNPJ/NIF");
        setEnrichMsg(
          bits.length
            ? `Encontrado em ${r?.pagesScanned.length ?? 1} página(s): ${bits.join(", ")}.`
            : "Site varrido, mas nenhum dado novo de contato foi encontrado.",
        );
      } else {
        setEnrichMsg(json.error ?? "Falha ao enriquecer.");
      }
    } finally {
      setEnriching(false);
    }
  }

  async function automate(channel: "whatsapp" | "email") {
    setAutomating(channel);
    setAutomateMsg(null);
    setAutomateOk(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/automate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // As partes daqui sao a Abordagem pronta exibida (com qualquer
        // edicao do usuario) — so faz sentido pro WhatsApp: o e-mail usa
        // o assunto/HTML gerados no servidor.
        body: JSON.stringify({ channel, parts: channel === "whatsapp" ? partes : undefined }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        lead?: ClientLead;
        error?: string;
        channel?: "whatsapp" | "email";
      };
      if (json.lead) onPatched(json.lead);
      setAutomateOk(json.ok);
      setAutomateMsg(
        json.ok
          ? `Mensagem enviada por ${json.channel === "email" ? "e-mail" : "WhatsApp"}.`
          : json.error ?? "Falha ao enviar.",
      );
    } catch {
      setAutomateOk(false);
      setAutomateMsg("Erro de rede ao disparar a automação.");
    } finally {
      setAutomating(null);
    }
  }

  async function fetchIg() {
    setIgBusy(true);
    setIgMsg(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}/instagram`, { method: "POST" });
      const data = (await res.json()) as { ok: boolean; lead?: ClientLead; error?: string };
      if (data.ok && data.lead) onPatched(data.lead);
      else setIgMsg(data.error ?? "Não foi possível consultar o perfil.");
    } catch {
      setIgMsg("Falha de conexão ao consultar a Meta.");
    } finally {
      setIgBusy(false);
    }
  }

  async function saveNotes() {
    setSavingNotes(true);
    try {
      await onUpdate(lead.id, { notes });
    } finally {
      setSavingNotes(false);
    }
  }

  async function copyMessage() {
    try {
      await copiarRico(mensagemFinal, textoParaHtmlEmail(mensagemFinal));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copie a mensagem:", mensagemFinal);
    }
  }

  /**
   * Formato internacional (+351...) — pra colar direto na busca do Beeper
   * (ou qualquer outro app), que não tem link universal pra abrir por fora.
   * Serve pra WhatsApp e fixo igual, qualquer país — o formato é o mesmo.
   */
  async function copyPhone(numero: string, qual: "whatsapp" | "fixo") {
    const formatado = `+${numero.replace(/\D/g, "")}`;
    try {
      await navigator.clipboard.writeText(formatado);
      setCopiedPhone(qual);
      setTimeout(() => setCopiedPhone(null), 1800);
    } catch {
      window.prompt("Copie o número:", formatado);
    }
  }

  const conteudo = (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-[var(--scrim)] backdrop-blur-[3px]"
      />
      <motion.aside
        initial={{ x: 24, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 24, opacity: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="kr-sheet fixed z-[71] flex flex-col bg-sheet"
      >
        {/* Header */}
        <div className="border-b border-white/[0.07] p-5 md:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-volt/25 bg-volt/[0.07] font-display text-lg font-bold text-volt">
              {lead.companyName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-[19px] font-bold text-white">
                {lead.companyName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <StatusPill status={lead.status} />
                <OpportunityBadge opportunity={lead.opportunity} score={lead.websiteScore} />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onPrev}
                disabled={!onPrev}
                title="Lead anterior (←)"
                aria-label="Lead anterior"
                className="rounded-lg border border-white/[0.08] p-2 text-zinc-500 transition-colors hover:border-white/20 hover:text-white disabled:opacity-30 disabled:hover:border-white/[0.08]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={!onNext}
                title="Próximo lead (→)"
                aria-label="Próximo lead"
                className="rounded-lg border border-white/[0.08] p-2 text-zinc-500 transition-colors hover:border-white/20 hover:text-white disabled:opacity-30 disabled:hover:border-white/[0.08]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="ml-1 rounded-lg border border-white/[0.08] p-2 text-zinc-500 transition-colors hover:border-white/20 hover:text-white"
                title="Fechar (Esc)"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-5">
            <JourneyTrail etapa={etapaDoStatus(lead.status, !!clienteId)} />
          </div>

          {/* Ações rápidas */}
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[
              { label: "WhatsApp", href: lead.whatsapp ? `https://wa.me/${lead.whatsapp}` : null, icon: MessageCircle, ext: true },
              { label: "Ligar", href: lead.phone ? `tel:${lead.phone}` : lead.whatsapp ? `tel:+${lead.whatsapp}` : null, icon: Phone, ext: false },
              { label: "E-mail", href: lead.email ? `mailto:${lead.email}` : null, icon: Mail, ext: false },
              { label: "Orçamento", href: clienteId ? `/orcamentos/novo?cliente=${clienteId}` : "/orcamentos/novo", icon: FileText, ext: false },
            ].map((a) =>
              a.href ? (
                <a
                  key={a.label}
                  href={a.href}
                  target={a.ext ? "_blank" : undefined}
                  rel={a.ext ? "noreferrer" : undefined}
                  className="flex flex-col items-center gap-1 rounded-[11px] border border-white/[0.09] bg-panel py-2.5 text-[12px] font-semibold text-zinc-100 hover:border-white/20"
                >
                  <a.icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                  {a.label}
                </a>
              ) : (
                <span
                  key={a.label}
                  title="Sem esse dado no lead"
                  className="flex flex-col items-center gap-1 rounded-[11px] border border-dashed border-white/[0.09] py-2.5 text-[12px] font-semibold text-zinc-600"
                >
                  <a.icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                  {a.label}
                </span>
              ),
            )}
          </div>

          {/* Status switch */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {LEAD_STATUSES.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => onUpdate(lead.id, { status: s.key })}
                className={`rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-all ${
                  lead.status === s.key
                    ? "border-volt bg-volt text-onvolt"
                    : "border-white/[0.09] text-zinc-500 hover:border-volt/40 hover:text-zinc-200"
                }`}
              >
                {s.label}
              </button>
            ))}
            <a
              href={`/agenda?novo=1&lead=${lead.id}&leadNome=${encodeURIComponent(lead.companyName)}&tipo=call&titulo=${encodeURIComponent(`Conversa com ${lead.companyName}`)}${clienteId ? `&cliente=${clienteId}` : ""}`}
              title="Marca uma ligação ou reunião com este lead na agenda"
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] px-3 py-1.5 text-[11.5px] font-semibold text-zinc-300 transition-colors hover:text-white"
            >
              <CalendarPlus className="h-3 w-3" />
              Agendar
            </a>
            {clienteId !== undefined &&
              (clienteId ? (
                <a
                  href={`/clientes?cliente=${clienteId}`}
                  className=" inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 px-3 py-1.5 text-[11.5px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/10"
                >
                  <Briefcase className="h-3 w-3" />
                  Ver cliente
                </a>
              ) : (
                <button
                  type="button"
                  onClick={virarCliente}
                  disabled={virandoCliente}
                  title="Cria o cliente com os dados deste lead e marca como ganho"
                  className="inline-flex items-center gap-1.5 rounded-full border border-volt/40 px-3 py-1.5 text-[11.5px] font-semibold text-volt transition-colors hover:bg-volt/10 disabled:opacity-50"
                >
                  {virandoCliente ? <Loader2 className="h-3 w-3 animate-spin" /> : <Briefcase className="h-3 w-3" />}
                  Virar cliente
                </button>
              ))}
          </div>

          <div role="tablist" aria-label="Seções da ficha" className="-mb-5 mt-4 flex gap-4 md:-mb-6">
            {(
              [
                ["resumo", "Resumo"],
                ["site", "Site"],
                ["abordagem", "Abordagem"],
                ["notas", lead.notes ? "Notas ·" : "Notas"],
              ] as const
            ).map(([k, rotulo]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={aba === k}
                onClick={() => setAba(k)}
                className={`relative pb-2.5 text-[13.5px] ${aba === k ? "font-semibold text-white" : "text-zinc-500 hover:text-zinc-200"}`}
              >
                {rotulo}
                {aba === k && <motion.span layoutId="ficha-aba" className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-white" />}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-7 overflow-y-auto overflow-x-hidden p-5 md:p-6">
          {aba === "resumo" && (
          <section>
            <div className="flex items-center justify-between">
              <SectionTitle>Dados de contato</SectionTitle>
              {!editandoContato && (
                <button
                  type="button"
                  onClick={abrirEdicao}
                  title="Corrigir telefone, WhatsApp, e-mail ou responsável"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-3 py-1 text-[11.5px] font-semibold text-zinc-500 transition-colors hover:border-volt/40 hover:text-volt"
                >
                  <Pencil className="h-3 w-3" />
                  Editar
                </button>
              )}
            </div>

            {editandoContato ? (
              <div className="space-y-2.5">
                {(
                  [
                    ["ownerName", "Responsável", "Nome de quem atende"],
                    ["phone", "Telefone", "+55 43 3322-1234"],
                    ["whatsapp", "WhatsApp", form.country === "PT" ? "+351 912 345 678" : "+55 43 99999-9999"],
                    ["email", "E-mail", "contato@empresa.com"],
                    ["website", "Site", "empresa.com"],
                    ["address", "Endereço", form.country === "PT" ? "Rua Augusta, 100, Lisboa" : "Rua das Flores, 120, Centro"],
                  ] as const
                ).map(([campo, rotulo, exemplo]) => (
                  <label key={campo} className="block">
                    <span className="text-[11.5px] font-medium text-zinc-500">
                      {rotulo}
                    </span>
                    <input
                      value={form[campo]}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [campo]: e.target.value }))
                      }
                      placeholder={exemplo}
                      className="mt-1 w-full rounded-xl border border-white/[0.09] bg-ink px-3.5 py-2.5 text-[13px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-volt/50"
                    />
                  </label>
                ))}
                <div>
                  <span className="text-[11.5px] font-medium text-zinc-500">País</span>
                  <div className="mt-1 flex items-center gap-3">
                    <div className="inline-flex rounded-full border border-white/[0.09] bg-ink p-1">
                      {(["BR", "PT"] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, country: p }))}
                          aria-pressed={form.country === p}
                          className={`rounded-full px-3.5 py-1 text-[12px] font-bold transition-colors ${
                            form.country === p
                              ? "bg-volt text-onvolt"
                              : "text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          {p === "BR" ? "Brasil" : "Portugal"}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11.5px] text-zinc-500">
                      Define o idioma da abordagem ({form.country === "PT" ? "PT-PT" : "PT-BR"}).
                    </span>
                  </div>
                </div>
                <p className="text-[11.5px] leading-relaxed text-zinc-500">
                  O WhatsApp aceita fixo: se você viu o número no site do
                  cliente, ele vale mesmo sem cara de celular. E se a
                  ferramenta disse que a empresa não tem site mas você achou
                  um, corrija aqui: sem &quot;https://&quot; funciona, a
                  gente completa.
                </p>
                {erroContato && (
                  <p className="text-[12px] text-rose-300">{erroContato}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={salvarContato}
                    disabled={salvandoContato}
                    className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2 text-[12.5px] font-bold text-onvolt disabled:opacity-50"
                  >
                    {salvandoContato ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditandoContato(false)}
                    className="rounded-full border border-white/[0.09] px-4 py-2 text-[12.5px] font-semibold text-zinc-400 transition-colors hover:text-zinc-100"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
            <div className="space-y-2.5 text-[13.5px]">
              {paisDivergente && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3.5 py-2.5 text-[12px] text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    O telefone é {paisDivergente === "PT" ? "de Portugal" : "do Brasil"}, mas o lead
                    está marcado como {lead.country === "PT" ? "Portugal" : "Brasil"}: a abordagem
                    sai em {lead.country === "PT" ? "PT-PT" : "PT-BR"}.
                  </span>
                  <button
                    type="button"
                    onClick={() => mudarPais(paisDivergente)}
                    disabled={mudandoPais}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 px-3 py-1 font-semibold hover:bg-amber-400/10 disabled:opacity-50"
                  >
                    {mudandoPais && <Loader2 className="h-3 w-3 animate-spin" />}
                    Mudar para {paisDivergente === "PT" ? "Portugal" : "Brasil"}
                  </button>
                </div>
              )}
              <DrawerRow icon={User2} label="Responsável">
                {lead.ownerName ?? <span className="text-zinc-600">Não identificado</span>}
              </DrawerRow>
              <DrawerRow icon={Phone} label="Telefone">
                {phoneDisplay ?? <span className="text-zinc-600">—</span>}
              </DrawerRow>
              <DrawerRow icon={MessageCircle} label="WhatsApp">
                {whatsDisplay ?? <span className="text-zinc-600">Não identificado</span>}
              </DrawerRow>
              <DrawerRow icon={Mail} label="E-mail">
                {lead.email ? (
                  <a
                    href={`mailto:${lead.email}`}
                    className="break-all text-sky-300 hover:underline"
                  >
                    {lead.email}
                  </a>
                ) : (
                  <span className="text-zinc-600">—</span>
                )}
              </DrawerRow>
              <DrawerRow icon={MapPin} label="Endereço">
                {lead.address ? (
                  <a
                    href={mapsLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                  >
                    {lead.address}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="text-zinc-600">{lead.city ?? "—"}</span>
                )}
              </DrawerRow>
              <DrawerRow icon={Link2} label="Site">
                {lead.website ? (
                  <a
                    href={lead.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1 text-sky-300 hover:underline"
                  >
                    <span className="min-w-0 break-all">
                      {lead.website.replace(/^https?:\/\//, "").slice(0, 42)}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <span className="font-semibold text-rose-300">Não possui site</span>
                )}
              </DrawerRow>
              {lead.phoneAlt && (
                <DrawerRow icon={Phone} label="Tel. 2">
                  {formatPhone(lead.phoneAlt, lead.country) ?? lead.phoneAlt}
                </DrawerRow>
              )}
              {lead.openingHours && (
                <DrawerRow icon={Clock4} label="Horários">
                  {(() => {
                    const aberto = estaAbertoAgora(lead.openingHours, lead.country);
                    return (
                      <div>
                        <button
                          type="button"
                          onClick={() => setHorariosAbertos((v) => !v)}
                          className="inline-flex items-center gap-1.5"
                        >
                          {aberto !== null && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                aberto
                                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                                  : "border-white/10 bg-white/[0.04] text-zinc-400"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${aberto ? "bg-emerald-400" : "bg-zinc-500"}`}
                              />
                              {aberto ? "Aberto agora" : "Fechado agora"}
                            </span>
                          )}
                          <span className="text-[12px] text-zinc-500 hover:text-zinc-300">
                            {horariosAbertos ? "Ocultar horários" : "Ver horários"}
                          </span>
                          <ChevronDown
                            className={`h-3 w-3 text-zinc-600 transition-transform ${
                              horariosAbertos ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {horariosAbertos && (
                          <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-400">
                            {lead.openingHours}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </DrawerRow>
              )}
              {(lead.instagram || lead.facebook || lead.linkedin) && (
                <DrawerRow icon={Share2} label="Redes">
                  <span className="flex flex-wrap gap-2">
                    {[
                      { url: lead.instagram, name: "Instagram" },
                      { url: lead.facebook, name: "Facebook" },
                      { url: lead.linkedin, name: "LinkedIn" },
                    ]
                      .filter((s) => s.url)
                      .map((s) => (
                        <a
                          key={s.name}
                          href={s.url as string}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11.5px] font-semibold text-sky-300 hover:border-volt/40"
                        >
                          {s.name}
                        </a>
                      ))}
                  </span>
                </DrawerRow>
              )}
              {lead.instagram && (
                <DrawerRow icon={AtSign} label="Instagram">
                  {lead.igFollowers != null ? (
                    <span className="text-[12.5px] text-zinc-300">
                      <span className="font-bold text-fuchsia-300 tabular-nums">
                        {lead.igFollowers.toLocaleString("pt-BR")}
                      </span>{" "}
                      seguidores
                      {lead.igMediaCount != null && (
                        <span className="text-zinc-500">
                          {" · "}
                          {lead.igMediaCount.toLocaleString("pt-BR")} publicações
                        </span>
                      )}
                      {lead.igBiography && (
                        <span className="mt-1 block text-[12px] leading-relaxed text-zinc-500">
                          {lead.igBiography}
                        </span>
                      )}
                    </span>
                  ) : lead.igCheckedAt ? (
                    <span className="text-[12.5px] text-zinc-500">
                      Consultado — perfil pessoal ou inexistente (a API da Meta só
                      enxerga contas Business/Creator).
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={fetchIg}
                      disabled={igBusy}
                      className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-400/30 px-3 py-1 text-[11.5px] font-semibold text-fuchsia-300 hover:border-fuchsia-400/60 disabled:opacity-50"
                    >
                      {igBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Users className="h-3 w-3" />
                      )}
                      Buscar seguidores
                    </button>
                  )}
                  {igMsg && (
                    <span className="mt-1 block text-[11.5px] text-amber-300/80">{igMsg}</span>
                  )}
                </DrawerRow>
              )}
              {(lead.rating != null || lead.categoryRaw) && (
                <DrawerRow icon={Star} label="Perfil">
                  <span className="text-[12.5px] text-zinc-400">
                    {lead.rating != null
                      ? `Nota ${lead.rating.toFixed(1)}${lead.reviewsCount ? ` · ${lead.reviewsCount} avaliações` : ""}`
                      : ""}
                    {lead.rating != null && lead.categoryRaw ? " · " : ""}
                    {lead.categoryRaw ?? ""}
                  </span>
                </DrawerRow>
              )}
              {typeof (lead.extra as { taxId?: string } | null)?.taxId === "string" && (
                <DrawerRow icon={Building2} label="CNPJ/NIF">
                  {(lead.extra as { taxId?: string }).taxId}
                </DrawerRow>
              )}
            </div>
            )}

            {/* Deep enrichment */}
            <div className="mt-3.5 rounded-xl border border-white/[0.07] bg-ink/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[12.5px] font-bold text-zinc-100">
                    <Sparkles className="h-3.5 w-3.5 text-volt" />
                    Coleta profunda
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-zinc-500">
                    {lead.enrichedAt
                      ? `Site varrido ${timeAgo(lead.enrichedAt)} — e-mails, WhatsApp, sócios e redes.`
                      : "Varre o site do lead atrás de e-mail, WhatsApp, responsável, CNPJ e redes sociais."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={enrich}
                  disabled={enriching || !lead.website}
                  title={lead.website ? "" : "Lead sem site para varrer"}
                  className="inline-flex items-center gap-2 rounded-full border border-volt/30 bg-volt/[0.08] px-4 py-2 text-[12px] font-bold text-volt transition-colors hover:bg-volt/[0.16] disabled:opacity-40"
                >
                  {enriching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  {lead.enrichedAt ? "Varrer de novo" : "Enriquecer lead"}
                </button>
              </div>
              {enrichMsg && (
                <p className="mt-2.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11.5px] text-zinc-300">
                  {enrichMsg}
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {lead.googleMapsUri && (
                  <a
                    href={lead.googleMapsUri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-volt/40"
                  >
                    <Map className="h-3 w-3" />
                    Google Maps
                  </a>
                )}
                {lead.email && (
                  <a
                    href={`mailto:${lead.email}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-volt/40"
                  >
                    <AtSign className="h-3 w-3" />
                    Enviar e-mail
                  </a>
                )}
                {lead.lat != null && lead.lon != null && (
                  <span className="rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-1 font-mono text-[10.5px] text-zinc-500">
                    {lead.lat.toFixed(4)}, {lead.lon.toFixed(4)}
                  </span>
                )}
              </div>
            </div>

            {/* Automação */}
            {automacaoAtiva && (
            <div className="mt-3.5 rounded-xl border border-white/[0.07] bg-ink/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[12.5px] font-bold text-zinc-100">
                    <Zap className="h-3.5 w-3.5 text-volt" />
                    Automação
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-zinc-500">
                    {lead.automationStatus === "pending"
                      ? "Disparado, aguardando o resultado…"
                      : lead.automationStatus === "done"
                        ? `Concluída por ${lead.automationChannel === "email" ? "e-mail" : "WhatsApp"}${
                            lead.automationAt ? ` · ${timeAgo(lead.automationAt)}` : ""
                          }.`
                        : lead.automationStatus === "failed"
                          ? `Falhou${lead.automationAt ? ` · ${timeAgo(lead.automationAt)}` : ""} — veja o motivo nos logs.`
                          : "Manda a Abordagem pronta pro lead, escolhendo o canal."}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => automate("whatsapp")}
                    disabled={automating !== null || !lead.whatsapp}
                    title={lead.whatsapp ? "Automatizar por WhatsApp" : "Lead sem WhatsApp"}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-300 transition-colors hover:bg-emerald-400/[0.16] disabled:opacity-40"
                  >
                    {automating === "whatsapp" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageCircle className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => automate("email")}
                    disabled={automating !== null || !lead.email}
                    title={lead.email ? "Automatizar por e-mail" : "Lead sem e-mail"}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-sky-400/30 bg-sky-400/[0.08] text-sky-300 transition-colors hover:bg-sky-400/[0.16] disabled:opacity-40"
                  >
                    {automating === "email" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Mail className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
              {automateMsg && (
                <p
                  className={`mt-2.5 rounded-lg border px-3 py-2 text-[11.5px] ${
                    automateOk === true
                      ? "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-300"
                      : automateOk === false
                        ? "border-rose-400/25 bg-rose-400/[0.06] text-rose-300"
                        : "border-white/[0.07] bg-white/[0.03] text-zinc-300"
                  }`}
                >
                  {automateMsg}
                </p>
              )}
            </div>
            )}

            <div className="mt-3.5 flex flex-wrap gap-2">
              {waChatLink && (
                <a
                  href={waChatLink}
                  target="_blank"
                  rel="noreferrer"
                  title="Abre a conversa sem nenhum texto preenchido"
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-[12.5px] font-bold text-[#fff] transition-transform hover:scale-[1.03]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Chamar no WhatsApp
                </a>
              )}
              {lead.phone && (
                <a
                  href={`tel:+${lead.phone.replace(/\D/g, "")}`}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-volt/40 hover:text-volt"
                >
                  <Phone className="h-4 w-4" />
                  Ligar
                </a>
              )}
              {lead.whatsapp && (
                <button
                  type="button"
                  onClick={() => copyPhone(lead.whatsapp!, "whatsapp")}
                  title="Copia o número em formato internacional — cole na busca do Beeper (ou outro app)"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-volt/40 hover:text-volt"
                >
                  {copiedPhone === "whatsapp" ? (
                    <Check className="h-4 w-4 text-volt" />
                  ) : (
                    <ClipboardCopy className="h-4 w-4" />
                  )}
                  {copiedPhone === "whatsapp" ? "Copiado!" : "Copiar número"}
                </button>
              )}
              {lead.phone && lead.phone !== lead.whatsapp && (
                <button
                  type="button"
                  onClick={() => copyPhone(lead.phone!, "fixo")}
                  title="Copia o fixo em formato internacional — cole na busca do Beeper (ou outro app)"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-volt/40 hover:text-volt"
                >
                  {copiedPhone === "fixo" ? (
                    <Check className="h-4 w-4 text-volt" />
                  ) : (
                    <ClipboardCopy className="h-4 w-4" />
                  )}
                  {copiedPhone === "fixo" ? "Copiado!" : "Copiar fixo"}
                </button>
              )}
              {!waChatLink && lead.phone && toWhatsappDigits(lead.phone, lead.country) && (
                <a
                  href={`https://wa.me/${toWhatsappDigits(lead.phone, lead.country)}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Abre o WhatsApp com este fixo. Se o número não tiver conta, o próprio WhatsApp avisa."
                  className="inline-flex items-center gap-2 rounded-full border border-dashed border-emerald-400/40 px-4 py-2.5 text-[12.5px] font-semibold text-emerald-300 transition-colors hover:border-emerald-400/80"
                >
                  <MessageCircle className="h-4 w-4" />
                  Testar fixo no WhatsApp
                </a>
              )}
              {(lead.phone || lead.whatsapp) && (
                <a
                  href={`/api/leads/${lead.id}/vcard`}
                  title="Baixa um .vcf — no iPhone e no Mac abre direto em Adicionar aos contactos"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-volt/40 hover:text-volt"
                >
                  <UserPlus className="h-4 w-4" />
                  Salvar contato
                </a>
              )}
              {lead.whatsapp && (
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  aria-expanded={showQr}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-[12.5px] font-semibold transition-colors ${
                    showQr
                      ? "border-volt/50 bg-volt/10 text-volt"
                      : "border-white/15 text-zinc-200 hover:border-volt/40 hover:text-volt"
                  }`}
                >
                  <QrCode className="h-4 w-4" />
                  QR Code
                </button>
              )}
              <a
                href={`https://www.google.com/search?q=${encodeURIComponent(
                  // Nome + cidade: so o nome traz homonimos de outras regioes.
                  `${lead.companyName} ${lead.city ?? ""}`.trim(),
                )}`}
                target="_blank"
                rel="noreferrer"
                title="Pesquisa a empresa no Google"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-volt/40 hover:text-volt"
              >
                <Search className="h-4 w-4" />
                Pesquisar no Google
              </a>
              <a
                href={
                  // Com o @perfil conhecido, ir direto nele e melhor que
                  // devolver o usuario para uma busca.
                  lead.instagram
                    ? lead.instagram
                    : `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(
                        lead.companyName,
                      )}`
                }
                target="_blank"
                rel="noreferrer"
                title={
                  lead.instagram
                    ? "Abre o perfil já descoberto no enriquecimento"
                    : "Pesquisa a empresa no Instagram"
                }
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-fuchsia-400/50 hover:text-fuchsia-300"
              >
                <AtSign className="h-4 w-4" />
                {lead.instagram ? "Abrir Instagram" : "Buscar no Instagram"}
              </a>
            </div>
            {showQr && lead.whatsapp && (
              <div className="mt-3.5 flex items-center gap-4 rounded-xl border border-white/[0.09] bg-white/[0.03] p-4">
                {/* Fundo branco fixo: QR sobre fundo escuro nao e lido de forma confiavel. */}
                <div className="shrink-0 rounded-lg bg-white p-2.5">
                  <QRCodeSVG
                    value={`https://wa.me/${lead.whatsapp}`}
                    size={132}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#000000"
                  />
                </div>
                <div className="min-w-0 text-[12.5px] leading-relaxed text-zinc-400">
                  <p className="font-semibold text-zinc-200">
                    Escaneie pelo WhatsApp
                  </p>
                  <p className="mt-1">
                    No celular: WhatsApp → <span className="text-zinc-300">Configurações</span> →
                    ícone de QR → <span className="text-zinc-300">Escanear</span>. A conversa
                    com o cliente abre direto, sem precisar salvar o contato.
                  </p>
                  <p className="mt-2 font-mono text-[12px] text-zinc-300">
                    +{lead.whatsapp}
                  </p>
                </div>
              </div>
            )}
          </section>
          )}

          {aba === "site" && (
          <section>
            <SectionTitle>Saúde do site</SectionTitle>
            {!lead.website ? (
              <div className="rounded-xl border border-rose-400/25 bg-rose-400/[0.06] p-4">
                <div className="flex items-center gap-2 text-[13.5px] font-bold text-rose-300">
                  <Globe className="h-4 w-4" />
                  Oportunidade máxima
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-rose-200/70">
                  Esta empresa não tem site próprio. É o lead mais quente do funil —
                  a dor é clara e a proposta é direta.
                </p>
              </div>
            ) : lead.analyzedAt ? (
              <div className="rounded-xl border border-white/[0.07] bg-ink/60 p-4">
                <div className="flex items-center gap-5">
                  <ScoreDial score={lead.websiteScore ?? 0} size={118} />
                  <div className="flex-1">
                    <p className="text-[12.5px] leading-relaxed text-zinc-400">
                      Análise técnica de{" "}
                      <span className="text-zinc-200">
                        {lead.website.replace(/^https?:\/\//, "").slice(0, 40)}
                      </span>{" "}
                      — {timeAgo(lead.analyzedAt)}.
                    </p>
                    <button
                      type="button"
                      onClick={analyze}
                      disabled={analyzing}
                      className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-volt hover:underline disabled:opacity-50"
                    >
                      {analyzing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      Refazer análise
                    </button>
                  </div>
                </div>
                <ul className="mt-4 space-y-2 border-t border-white/[0.06] pt-4">
                  {checks.map((c) => (
                    <li key={c.id} className="flex items-start gap-2.5 text-[12.5px]">
                      {c.status === "pass" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : c.status === "warn" ? (
                        <Stethoscope className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                      ) : (
                        <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                      )}
                      <div>
                        <span className="font-semibold text-zinc-200">{c.label}</span>
                        <span className="text-zinc-500"> — {c.detail}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <button
                type="button"
                onClick={analyze}
                disabled={analyzing}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-white/[0.12] bg-white/[0.02] py-5 text-[13px] font-semibold text-zinc-300 transition-colors hover:border-volt/40 hover:text-volt disabled:opacity-60"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analisando o site ao vivo…
                  </>
                ) : (
                  <>
                    <Stethoscope className="h-4 w-4" />
                    Analisar o site agora
                  </>
                )}
              </button>
            )}
          </section>
          )}

          {aba === "abordagem" && (
          <section>
            <SectionTitle>Abordagem pronta</SectionTitle>
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              {MESSAGE_STYLES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setMsgStyle(s.key);
                    setEditado(null);
                    setDesvios([]);
                  }}
                  className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                    msgStyle === s.key
                      ? "border-volt/50 bg-volt/10 text-volt"
                      : "border-white/[0.09] text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {s.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMsgVariant((v) => v + 1);
                  setEditado(null);
                    setDesvios([]);
                }}
                title="Gera outra redação com o mesmo estilo"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-3 py-1 text-[11.5px] font-semibold text-zinc-500 transition-colors hover:border-volt/40 hover:text-volt"
              >
                <RefreshCw className="h-3 w-3" />
                Variar
              </button>
              <button
                type="button"
                onClick={favoritarAtual}
                title={
                  favoritoAtual
                    ? "Remover dos favoritos"
                    : "Favoritar esta combinação de estilo e redação"
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                  favoritoAtual
                    ? "border-volt/50 bg-volt/10 text-volt"
                    : "border-white/[0.09] text-zinc-500 hover:text-zinc-200"
                }`}
              >
                <Star
                  className="h-3 w-3"
                  fill={favoritoAtual ? "currentColor" : "none"}
                />
                Favoritar
              </button>
              {(favoritos.length > 0 || favoritosPartesAplicaveis.length > 0) && (
                <button
                  type="button"
                  onClick={() => setMostrarFavoritos((v) => !v)}
                  title="Suas combinações e frases favoritas, prontas para aplicar em qualquer lead"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                    mostrarFavoritos
                      ? "border-volt/50 bg-volt/10 text-volt"
                      : "border-white/[0.09] text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  Favoritos
                  <span className="rounded-full bg-white/10 px-1.5 py-px text-[10px] text-zinc-300">
                    {favoritos.length + favoritosPartesAplicaveis.length}
                  </span>
                </button>
              )}
              {temDiagnostico && (
                <button
                  type="button"
                  onClick={() => {
                    setUsarDiagnostico((v) => !v);
                    setEditado(null);
                    setDesvios([]);
                  }}
                  title="Cita no texto os problemas concretos achados na análise do site"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                    usarDiagnostico
                      ? "border-volt/50 bg-volt/10 text-volt"
                      : "border-white/[0.09] text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <Stethoscope className="h-3 w-3" />
                  Usar diagnóstico
                </button>
              )}
              <span
                className={`inline-flex items-center rounded-full border transition-colors ${
                  incluirAssinatura
                    ? "border-volt/50 bg-volt/10 text-volt"
                    : "border-white/[0.09] text-zinc-500"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    alternarFixavel("assinatura", fixarAssinatura, setIncluirAssinatura);
                    setEditado(null);
                    setDesvios([]);
                  }}
                  title="Acrescenta nome, cargo e praças no fim — convenção de e-mail"
                  className="inline-flex items-center gap-1.5 py-1 pl-3 pr-1.5 text-[11.5px] font-semibold hover:text-zinc-200"
                >
                  <Mail className="h-3 w-3" />
                  Assinatura
                </button>
                <button
                  type="button"
                  onClick={() =>
                    alternarFixar("assinatura", incluirAssinatura, setFixarAssinatura)
                  }
                  title={
                    fixarAssinatura
                      ? "Fixado: vale para os próximos leads e sobrevive a um F5. Clique para soltar."
                      : "Fixar este valor para os próximos leads e depois de atualizar a página"
                  }
                  className={`rounded-full p-1 mr-0.5 transition-colors ${
                    fixarAssinatura ? "text-volt" : "text-zinc-600 hover:text-zinc-300"
                  }`}
                >
                  {fixarAssinatura ? (
                    <Pin className="h-3 w-3" />
                  ) : (
                    <PinOff className="h-3 w-3" />
                  )}
                </button>
              </span>
              <span
                className={`inline-flex items-center rounded-full border transition-colors ${
                  incluirSobre
                    ? "border-volt/50 bg-volt/10 text-volt"
                    : "border-white/[0.09] text-zinc-500"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    alternarFixavel("diferenciais", fixarSobre, setIncluirSobre);
                    setEditado(null);
                    setDesvios([]);
                  }}
                  title="Acrescenta um parágrafo com os diferenciais da kreativ.ae"
                  className="inline-flex items-center gap-1.5 py-1 pl-3 pr-1.5 text-[11.5px] font-semibold hover:text-zinc-200"
                >
                  <Sparkles className="h-3 w-3" />
                  Diferenciais
                </button>
                <button
                  type="button"
                  onClick={() =>
                    alternarFixar("diferenciais", incluirSobre, setFixarSobre)
                  }
                  title={
                    fixarSobre
                      ? "Fixado: vale para os próximos leads e sobrevive a um F5. Clique para soltar."
                      : "Fixar este valor para os próximos leads e depois de atualizar a página"
                  }
                  className={`rounded-full p-1 mr-0.5 transition-colors ${
                    fixarSobre ? "text-volt" : "text-zinc-600 hover:text-zinc-300"
                  }`}
                >
                  {fixarSobre ? (
                    <Pin className="h-3 w-3" />
                  ) : (
                    <PinOff className="h-3 w-3" />
                  )}
                </button>
              </span>
              <div className="ml-auto flex items-center gap-2">
                <div className="flex items-center rounded-full border border-white/[0.09] p-0.5">
                  {[
                    { bloco: false, label: "Em partes" },
                    { bloco: true, label: "Bloco único" },
                  ].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      onClick={() => {
                        setModoBloco(o.bloco);
                        if (fixarModoBloco) gravarPref("modoBloco", true, o.bloco);
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        modoBloco === o.bloco
                          ? "bg-volt/15 text-volt"
                          : "text-zinc-500 hover:text-zinc-200"
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      alternarFixar("modoBloco", modoBloco, setFixarModoBloco)
                    }
                    title={
                      fixarModoBloco
                        ? "Fixado: vale para os próximos leads e sobrevive a um F5. Clique para soltar."
                        : "Fixar este modo para os próximos leads e depois de atualizar a página"
                    }
                    className={`ml-0.5 rounded-full p-1 transition-colors ${
                      fixarModoBloco ? "text-volt" : "text-zinc-600 hover:text-zinc-300"
                    }`}
                  >
                    {fixarModoBloco ? (
                      <Pin className="h-3 w-3" />
                    ) : (
                      <PinOff className="h-3 w-3" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => mudarPais(lead.country === "PT" ? "BR" : "PT")}
                  disabled={mudandoPais}
                  title={`A abordagem segue o país do lead (${
                    lead.country === "PT" ? "Portugal" : "Brasil"
                  }). Clique para trocar para ${lead.country === "PT" ? "Brasil (PT-BR)" : "Portugal (PT-PT)"}.`}
                  className="rounded-full px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 underline decoration-dotted underline-offset-2 transition-colors hover:text-volt disabled:opacity-50"
                >
                  {lead.country === "PT" ? "PT-PT" : "PT-BR"}
                </button>
              </div>
            </div>
            {mostrarFavoritos && (
              <div className="mb-2.5 flex flex-col gap-2.5 rounded-xl border border-white/[0.09] bg-white/[0.03] p-3">
                {favoritos.length === 0 && favoritosPartesAplicaveis.length === 0 ? (
                  <p className="text-[12px] text-zinc-500">
                    Nenhum favorito ainda. Clique na estrela ao lado de “Variar”, ou na estrela de
                    um item específico, quando gostar de uma redação.
                  </p>
                ) : (
                  <>
                    {favoritos.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-600">
                          Mensagem completa
                        </p>
                        {favoritos.map((fav) => {
                          // Refaz a receita com os dados DESTE lead: o texto muda
                          // de lead para lead, a combinacao (estilo + variante) e
                          // o que foi favoritado.
                          const preview =
                            buildWhatsappParts(lead, {
                              style: fav.style,
                              variant: fav.variant,
                            })[2] ?? "";
                          return (
                            <div
                              key={fav.id}
                              className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-black/20 px-2.5 py-2"
                            >
                              <span className="shrink-0 rounded-full border border-white/[0.09] px-2 py-0.5 text-[10.5px] font-semibold text-zinc-400">
                                {MESSAGE_STYLES.find((s) => s.key === fav.style)?.label ?? fav.style}
                              </span>
                              <p
                                className="min-w-0 flex-1 truncate text-[12px] text-zinc-400"
                                title={preview}
                              >
                                {preview}
                              </p>
                              <button
                                type="button"
                                onClick={() => usarFavorito(fav)}
                                className="shrink-0 rounded-full border border-volt/40 px-2.5 py-1 text-[11px] font-semibold text-volt transition-colors hover:bg-volt/10"
                              >
                                Usar
                              </button>
                              <button
                                type="button"
                                onClick={() => setFavoritos(removerFavorito(fav.id))}
                                title="Remover favorito"
                                className="shrink-0 text-zinc-600 transition-colors hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {SLOTS_COM_LABEL.map(([slot, label]) => {
                      // So oferece favoritos da MESMA situacao deste lead: aplicar
                      // um gancho de "sem site" a um lead que tem site nao faz
                      // sentido, entao nem aparece na lista.
                      const doSlot = favoritosPartes.filter(
                        (f) => f.slot === slot && (f.situacao === null || f.situacao === situacaoAtual),
                      );
                      if (doSlot.length === 0) return null;
                      return (
                        <div key={slot} className="flex flex-col gap-1.5">
                          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-600">
                            {label}
                          </p>
                          {doSlot.map((fav) => {
                            const style = fav.style ?? msgStyle;
                            const opts = {
                              style,
                              forcarIndices: { [fav.slot]: fav.indice } as Partial<Record<Slot, number>>,
                            };
                            const idx = ordemDasPartes(opts).indexOf(fav.slot);
                            const preview = buildWhatsappParts(lead, opts)[idx] ?? "";
                            return (
                              <div
                                key={fav.id}
                                className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-black/20 px-2.5 py-2"
                              >
                                {fav.style && (
                                  <span className="shrink-0 rounded-full border border-white/[0.09] px-2 py-0.5 text-[10.5px] font-semibold text-zinc-400">
                                    {MESSAGE_STYLES.find((s) => s.key === fav.style)?.label ?? fav.style}
                                  </span>
                                )}
                                <p
                                  className="min-w-0 flex-1 truncate text-[12px] text-zinc-400"
                                  title={preview}
                                >
                                  {preview}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => usarFavoritoParte(fav)}
                                  className="shrink-0 rounded-full border border-volt/40 px-2.5 py-1 text-[11px] font-semibold text-volt transition-colors hover:bg-volt/10"
                                >
                                  Usar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setFavoritosPartes(removerFavoritoParte(fav.id))}
                                  title="Remover favorito"
                                  className="shrink-0 text-zinc-600 transition-colors hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
            {modoBloco ? (
              <textarea
                value={mensagemFinal}
                /* Reparte pela linha em branco: mantem uma unica fonte de
                   verdade, entao voltar para "Em partes" reflete a edicao. */
                onChange={(e) => setEditado(e.target.value.split(/\n{2,}/))}
                rows={mensagemFinal.split("\n").length + 2}
                spellCheck
                className="w-full resize-y rounded-xl border border-white/[0.07] bg-ink/60 p-4 font-sans text-[12.5px] leading-relaxed text-zinc-300 outline-none transition-colors focus:border-volt/40"
              />
            ) : (
              <>
            <p className="mb-2 text-[11.5px] leading-relaxed text-zinc-500">
              Mande uma parte de cada vez: sequência de mensagens curtas soa
              como conversa, bloco único soa como disparo automático.
            </p>
            <ol className="space-y-2">
              {partes.map((parte, i) => (
                <li
                  key={i}
                  className="group flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-ink/60 p-3 transition-colors focus-within:border-volt/40"
                >
                  <span className="mt-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/10 text-[10.5px] font-bold tabular-nums text-zinc-500">
                    {i + 1}
                  </span>
                  <textarea
                    ref={(el) => {
                      partesRefs.current[i] = el;
                      ajustarAlturaParte(el);
                    }}
                    value={parte}
                    onChange={(e) => {
                      setEditado(
                        partes.map((p, j) => (j === i ? e.target.value : p)),
                      );
                      ajustarAlturaParte(e.target);
                    }}
                    rows={2}
                    spellCheck
                    className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent font-sans text-[12.5px] leading-relaxed text-zinc-300 outline-none"
                  />
                  <div className="mt-0.5 flex shrink-0 flex-col gap-1.5">
                    <button
                    type="button"
                    onClick={async () => {
                      try {
                        await copiarRico(parte, textoParaHtmlEmail(parte));
                      } catch {
                        window.prompt("Copie esta parte:", parte);
                        return;
                      }
                      setCopiadoIdx(i);
                      setTimeout(() => setCopiadoIdx((v) => (v === i ? null : v)), 1600);
                    }}
                    title={`Copiar a parte ${i + 1}`}
                    aria-label={`Copiar a parte ${i + 1}`}
                    className="shrink-0 rounded-lg border border-white/[0.08] p-2 text-zinc-500 transition-colors hover:border-volt/40 hover:text-volt"
                    >
                    {copiadoIdx === i ? (
                      <Check className="h-3.5 w-3.5 text-volt" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    </button>
                    <button
                      type="button"
                      onClick={() => variarParte(i)}
                      title={`Outra redação para a parte ${i + 1}`}
                      aria-label={`Variar a parte ${i + 1}`}
                      className="shrink-0 rounded-lg border border-white/[0.08] p-2 text-zinc-500 transition-colors hover:border-volt/40 hover:text-volt"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                    </button>
                    {(() => {
                      const slot = ordemAtual[i];
                      const favoritavel =
                        slot === "saudacao" || slot === "apresentacao" || slot === "gancho" || slot === "cta" || slot === "fecho";
                      if (!favoritavel) return null;
                      const receita = receitaDaLinha(i);
                      const indice = receita[slot];
                      // Diagnostico automatico (gancho) ou estilo "curto" (sem fecho): nao ha indice para favoritar.
                      if (indice === null) return null;
                      // Texto editado a mao pode nao bater mais com o indice: favoritar aqui confundiria "o que foi salvo" com "o que esta na tela".
                      if (editado !== null) return null;
                      const { style, situacao } = chaveDoItem(slot);
                      const favoritado = ehFavoritoParte(favoritosPartes, slot, style, situacao, indice);
                      return (
                        <button
                          type="button"
                          onClick={() => favoritarParte(i)}
                          title={favoritado ? `Remover a parte ${i + 1} dos favoritos` : `Favoritar a redação da parte ${i + 1}`}
                          aria-label={favoritado ? `Remover a parte ${i + 1} dos favoritos` : `Favoritar a parte ${i + 1}`}
                          className={`shrink-0 rounded-lg border p-2 transition-colors ${
                            favoritado
                              ? "border-volt/50 bg-volt/10 text-volt"
                              : "border-white/[0.08] text-zinc-500 hover:border-volt/40 hover:text-volt"
                          }`}
                        >
                          <Star className="h-3.5 w-3.5" fill={favoritado ? "currentColor" : "none"} />
                        </button>
                      );
                    })()}
                  </div>
                </li>
              ))}
            </ol>
              </>
            )}
            {editado !== null && (
              <div className="mt-2 flex items-center gap-2 text-[11.5px] text-zinc-500">
                <span>Texto editado por você.</span>
                <button
                  type="button"
                  onClick={() => setEditado(null)}
                  className="font-semibold text-volt hover:underline"
                >
                  Restaurar o gerado
                </button>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyMessage}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-volt/40 hover:text-volt"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-volt" />
                ) : (
                  <ClipboardCopy className="h-4 w-4" />
                )}
                {copied ? "Copiada!" : "Copiar tudo"}
              </button>
              {waLink && (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  title="Abre a conversa com a abordagem acima já preenchida"
                  className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt transition-transform hover:scale-[1.03]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Enviar por WhatsApp
                </a>
              )}
              {mailLink && (
                <a
                  href={mailLink}
                  title={`Abre seu e-mail já preenchido para ${lead.email}`}
                  className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 px-4 py-2.5 text-[12.5px] font-semibold text-sky-300 transition-colors hover:border-sky-400/80"
                >
                  <Mail className="h-4 w-4" />
                  Enviar por e-mail
                </a>
              )}
            </div>
          </section>
          )}

          {aba === "notas" && (
          <section>
            <SectionTitle>Anotações</SectionTitle>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Ex.: Respondeu no dia 12/09, pediu proposta até sexta…"
              className="w-full resize-none rounded-xl border border-white/[0.09] bg-ink px-4 py-3 text-[13px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-volt/50"
            />
            <button
              type="button"
              onClick={saveNotes}
              disabled={savingNotes}
              className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-[12.5px] font-semibold text-zinc-200 transition-colors hover:border-volt/40 hover:text-volt disabled:opacity-60"
            >
              {savingNotes && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Salvar anotações
            </button>
          </section>
          )}

          <div className="flex items-center justify-between border-t border-white/[0.06] pt-5 text-[11.5px] text-zinc-600">
            <span>Capturado {timeAgo(lead.createdAt)}</span>
            <button
              type="button"
              onClick={() => onDelete(lead.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/25 px-3 py-2 font-semibold text-rose-300 transition-colors hover:bg-rose-400/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir lead
            </button>
          </div>
        </div>
      </motion.aside>
    </>
  );
  return <Portal>{conteudo}</Portal>;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-zinc-500">
      {children}
    </h3>
  );
}

function DrawerRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Phone;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-1 h-3.5 w-3.5 shrink-0 text-zinc-600" />
      <span className="w-20 shrink-0 text-[12px] font-medium text-zinc-500">{label}</span>
      <span className="min-w-0 flex-1 break-words text-zinc-200">{children}</span>
    </div>
  );
}

