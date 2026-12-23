"use client";

import { useConfirm } from "@/components/ui/overlay";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Loader2,
  Mail,
  MessageCircle,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserRoundSearch,
  X,
  ChevronDown,
} from "lucide-react";
import {
  CAMPOS,
  camposUsados,
  numeroContrato,
  preencher,
  problemas as listarProblemas,
  trilha,
  type CampoContrato,
  type Variaveis,
} from "@/lib/contracts";
import { formatarMoeda, lerValorEmCentavos, numeroOrcamento } from "@/lib/quotes";
import { CONTRACT_STATUS_UI } from "@/lib/contracts-ui";
import { ContractDocument } from "@/components/contract-document";
import { EscolherCliente } from "@/components/contract-client-picker";
import { EditorContrato } from "@/components/contract-editor";
import { horarioTrilha, TrilhaDocumento } from "@/components/contract-trail";
import { baixarPdfPaginado } from "@/lib/pdf-paginado";

interface Contrato {
  id: string;
  number: number;
  title: string;
  status: string;
  currency: string;
  body: string;
  variables: Variaveis;
  publicToken: string;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedName: string | null;
  acceptedDocument: string | null;
  acceptedIp: string | null;
  acceptedUserAgent: string | null;
  acceptedHash: string | null;
  acceptedText: string | null;
  signedAt: string | null;
  signedFileUrl: string | null;
  signedNote: string | null;
  createdAt: string;
  clientId: string;
  quoteId: string | null;
}
interface Dados {
  contract: Contrato;
  client: { id: string; name: string; email: string | null; billingEmail: string | null; whatsapp: string | null } | null;
  contact: { name: string; email: string | null; whatsapp: string | null } | null;
  quote: { id: string; number: number; code?: string | null; title: string } | null;
}

const inputCls =
  "w-full rounded-xl border border-white/[0.09] bg-ink px-3 py-2.5 text-[13.5px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-volt/50 disabled:opacity-60";
const labelCls = "block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500";
const GRUPOS = ["Partes", "Objeto", "Prazos", "Valores", "Assinatura"] as const;
/* Kreativ.ae - Digital Agency — O contrato em três passos. */
type Passo = 1 | 2 | 3;
const PASSOS = [
  { n: 1, nome: "Campos", dica: "Partes, prazos e valores" },
  { n: 2, nome: "Contrato", dica: "Ler e ajustar cláusulas" },
  { n: 3, nome: "Enviar", dica: "Aceite, PDF e auditoria" },
] as const;

/** Assina só a empresa: estes só aparecem se o texto do contrato citar a pessoa. */
const SO_SE_USADO = new Set(["contratante_representante", "contratada_representante"]);

/** Campos que só entram no texto pelas parcelas calculadas. */
const DAS_PARCELAS = ["valor_total", "pct_assinatura", "pct_layout", "pct_entrega"];

function centavosParaTexto(v: string): string {
  const n = Number(v);
  return v && Number.isFinite(n) ? (n / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
}

function Campo({
  campo,
  valor,
  onChange,
  disabled,
  fora,
}: {
  campo: CampoContrato;
  valor: string;
  onChange: (v: string) => void;
  disabled: boolean;
  /** O texto deste contrato não usa mais o campo. */
  fora: boolean;
}) {
  // Dinheiro: edita como "5.200,00", grava em centavos ao sair do campo.
  const [texto, setTexto] = useState(() => centavosParaTexto(valor));
  useEffect(() => {
    if (campo.tipo === "dinheiro") setTexto(centavosParaTexto(valor));
  }, [valor, campo.tipo]);

  const larguraCurta = campo.tipo === "inteiro" || campo.tipo === "percentual";
  return (
    <label className={`${labelCls} ${larguraCurta ? "" : campo.tipo === "textoLongo" ? "col-span-2 md:col-span-4" : "col-span-2"}`}>
      {campo.label}
      {campo.tipo === "textoLongo" ? (
        <textarea
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          rows={4}
          className={`${inputCls} mt-1.5 resize-y normal-case tracking-normal`}
        />
      ) : campo.tipo === "dinheiro" ? (
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={() => {
            const c = lerValorEmCentavos(texto);
            onChange(c != null && c > 0 ? String(c) : "");
          }}
          disabled={disabled}
          inputMode="decimal"
          placeholder="0,00"
          className={`${inputCls} mt-1.5 normal-case tracking-normal`}
        />
      ) : (
        <input
          type={campo.tipo === "data" ? "date" : "text"}
          value={valor}
          onChange={(e) =>
            onChange(larguraCurta ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value)
          }
          disabled={disabled}
          inputMode={larguraCurta ? "numeric" : undefined}
          className={`${inputCls} mt-1.5 normal-case tracking-normal`}
        />
      )}
      {fora && (
        <span className="mt-1 block text-[11.5px] font-normal normal-case tracking-normal text-zinc-500">
          Fora do texto deste contrato: mudar aqui não altera nada.
        </span>
      )}
      {campo.ajuda && !fora && <span className="mt-1 block text-[11px] normal-case tracking-normal text-zinc-600">{campo.ajuda}</span>}
    </label>
  );
}

export default function ContratoPage({ params }: { params: Promise<{ id: string }> }) {
  const confirmar = useConfirm();
  const { id } = use(params);
  const router = useRouter();
  const [dados, setDados] = useState<Dados | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [titulo, setTitulo] = useState("");
  const [vars, setVars] = useState<Variaveis>({});
  const [corpo, setCorpo] = useState("");
  const [sujo, setSujo] = useState(false);
  const [passo, setPasso] = useState<Passo | null>(null);
  const [geradoEm, setGeradoEm] = useState("");
  const [importar, setImportar] = useState(false);
  const [importando, setImportando] = useState<string | null>(null);
  const [erroImportar, setErroImportar] = useState<string | null>(null);
  const folhaRef = useRef<HTMLDivElement>(null);
  const trilhaRef = useRef<HTMLDivElement>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [emailPara, setEmailPara] = useState<string | null>(null);
  const [assinando, setAssinando] = useState<{ data: string; url: string; nota: string; arquivo: string } | null>(null);

  const carregar = useCallback(async () => {
    const res = await fetch(`/api/contracts/${id}`, { cache: "no-store" });
    const d = (await res.json()) as Dados & { ok: boolean; error?: string };
    if (!d.ok) {
      setErroCarga(d.error ?? "Não foi possível abrir.");
      return;
    }
    setDados(d);
    setTitulo(d.contract.title);
    setVars(d.contract.variables);
    setCorpo(d.contract.body);
    setSujo(false);
    // Rascunho começa nos campos; o que já saiu abre no acompanhamento.
    const pedido = Number(new URLSearchParams(window.location.search).get("passo"));
    setPasso(
      (atual) => atual ?? (pedido === 1 || pedido === 2 || pedido === 3 ? pedido : d.contract.status === "draft" ? 1 : 3),
    );
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Aviso de saída com alteração não salva.
  useEffect(() => {
    if (!sujo) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [sujo]);

  const k = dados?.contract ?? null;
  const editavel = !!k && (k.status === "draft" || k.status === "sent");
  // Moeda escolhida aqui (antes de salvar); senão a do contrato.
  const [moedaEscolhida, setMoedaEscolhida] = useState<"BRL" | "EUR" | null>(null);
  const moeda = moedaEscolhida ?? (k?.currency === "EUR" ? "EUR" : "BRL");
  const texto = useMemo(
    () => (k?.acceptedText ? k.acceptedText : preencher(corpo, vars, moeda)),
    [k, corpo, vars, moeda],
  );
  const pendencias = useMemo(() => (editavel ? listarProblemas(vars, corpo) : []), [editavel, vars, corpo]);
  const emUso = useMemo(() => {
    const usados = camposUsados(corpo);
    if ([...usados].some((u) => u.startsWith("parcela_"))) DAS_PARCELAS.forEach((u) => usados.add(u));
    return usados;
  }, [corpo]);
  // Vazio ou com um dado do cadastro ainda marcado como faltando (⟦NIF⟧).
  const vazio = useCallback(
    (f: CampoContrato) => {
      const v = (vars[f.key] ?? "").trim();
      return emUso.has(f.key) && (!v || v.includes("⟦"));
    },
    [emUso, vars],
  );
  const progresso = useMemo(() => {
    const usados = CAMPOS.filter((f) => emUso.has(f.key));
    return { total: usados.length, feitos: usados.filter((f) => !vazio(f)).length };
  }, [emUso, vazio]);

  // Abre por padrão os grupos com campo vazio (ou o primeiro, se tudo pronto).
  const [gruposEscolhidos, setGruposEscolhidos] = useState<Set<string> | null>(null);
  const gruposAbertos = useMemo(() => {
    if (gruposEscolhidos) return gruposEscolhidos;
    const comFalta = GRUPOS.filter((g) => CAMPOS.some((f) => f.grupo === g && vazio(f)));
    return new Set<string>(comFalta.length ? comFalta : [GRUPOS[0]]);
  }, [gruposEscolhidos, vazio]);
  function alternarGrupo(g: string) {
    const novo = new Set(gruposAbertos);
    if (novo.has(g)) novo.delete(g);
    else novo.add(g);
    setGruposEscolhidos(novo);
  }

  const publicUrl = k && typeof window !== "undefined" ? `${window.location.origin}/c/${k.publicToken}` : "";

  function setVar(key: string, v: string) {
    setVars((atual) => ({ ...atual, [key]: v }));
    setSujo(true);
  }

  async function salvar(silencioso = false): Promise<boolean> {
    if (!k) return false;
    setOcupado("salvar");
    try {
      const res = await fetch(`/api/contracts/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: titulo, variables: vars, body: corpo, currency: moeda }),
      });
      const d = (await res.json()) as { ok: boolean; error?: string; contract?: Contrato };
      if (!d.ok || !d.contract) {
        setAviso({ tipo: "erro", texto: d.error ?? "Não foi possível salvar." });
        return false;
      }
      setDados((atual) => (atual ? { ...atual, contract: d.contract! } : atual));
      setSujo(false);
      if (!silencioso) setAviso({ tipo: "ok", texto: "Salvo." });
      return true;
    } finally {
      setOcupado(null);
    }
  }

  async function importarCliente(clientId: string) {
    setImportando(clientId);
    setErroImportar(null);
    try {
      if (sujo && !(await salvar(true))) {
        setErroImportar("Não deu para salvar o que já estava preenchido. Confira os campos e tente de novo.");
        return;
      }
      const res = await fetch(`/api/contracts/${id}/client`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId }),
      });
      const d = (await res.json()) as { ok: boolean; error?: string; name?: string; quoteRemoved?: boolean };
      if (!d.ok) {
        setErroImportar(d.error ?? "Não foi possível importar.");
        return;
      }
      await carregar();
      setImportar(false);
      setAviso({
        tipo: "ok",
        texto: `Dados de ${d.name} importados.${d.quoteRemoved ? " O orçamento ligado era de outro cliente e foi desvinculado; confira o valor." : ""}`,
      });
    } catch {
      setErroImportar("Sem conexão. Tente de novo.");
    } finally {
      setImportando(null);
    }
  }

  /** Troca de passo sempre com o contrato salvo. */
  async function irPara(n: Passo) {
    if (n === passo) return;
    if (sujo && editavel && !(await salvar(true))) return;
    setAviso(null);
    setPasso(n);
    const url = new URL(window.location.href);
    url.searchParams.set("passo", String(n));
    window.history.replaceState(window.history.state, "", url);
    window.scrollTo({ top: 0 });
  }

  async function baixar(qual: "contrato" | "trilha") {
    if (!k) return;
    setOcupado(`pdf-${qual}`);
    setAviso(null);
    try {
      if (qual === "trilha") {
        setGeradoEm(new Date().toISOString());
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      }
      const folha = (qual === "contrato" ? folhaRef : trilhaRef).current?.querySelector<HTMLElement>(".doc-folha");
      if (!folha) throw new Error("folha");
      const numero = numeroContrato(k.number);
      await baixarPdfPaginado(
        folha,
        qual === "contrato" ? `${numero} ${k.title}` : `${numero} Trilha de auditoria`,
        qual === "contrato" ? numero : `${numero} · Trilha de auditoria`,
      );
    } catch {
      setAviso({ tipo: "erro", texto: "Não foi possível gerar o PDF. Tente de novo." });
    } finally {
      setOcupado(null);
    }
  }

  async function enviar(channel: "whatsapp" | "email" | "link") {
    if (sujo && !(await salvar(true))) return;
    setOcupado(channel);
    setAviso(null);
    try {
      const res = await fetch(`/api/contracts/${id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(channel === "email" ? { channel, to: emailPara } : { channel }),
      });
      const d = (await res.json()) as { ok: boolean; error?: string; waUrl?: string; to?: string; link?: string };
      if (!d.ok) {
        setAviso({ tipo: "erro", texto: d.error ?? "Não foi possível enviar." });
        return;
      }
      if (channel === "whatsapp" && d.waUrl) window.open(d.waUrl, "_blank", "noopener");
      if (channel === "link" && d.link) {
        await navigator.clipboard.writeText(d.link).catch(() => {});
        setAviso({ tipo: "ok", texto: "Link copiado. O contrato está marcado como enviado." });
      }
      if (channel === "email") {
        setEmailPara(null);
        setAviso({ tipo: "ok", texto: `Enviado para ${d.to}.` });
      }
      await carregar();
    } finally {
      setOcupado(null);
    }
  }

  async function status(action: "signed" | "unsign" | "cancel" | "draft", extra: Record<string, string> = {}) {
    if (action === "cancel" && !(await confirmar({ title: "Cancelar este contrato?", body: "O link para de aceitar assinatura e o contrato fica no histórico.", confirmLabel: "Cancelar contrato", cancelLabel: "Voltar" }))) return;
    setOcupado(action);
    try {
      const res = await fetch(`/api/contracts/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const d = (await res.json()) as { ok: boolean; error?: string };
      if (!d.ok) {
        setAviso({ tipo: "erro", texto: d.error ?? "Não foi possível mudar o status." });
        return;
      }
      setAssinando(null);
      await carregar();
    } finally {
      setOcupado(null);
    }
  }

  async function excluir() {
    if (!(await confirmar({ title: "Excluir este rascunho de contrato?", body: "Não dá para desfazer.", confirmLabel: "Excluir rascunho" }))) return;
    setOcupado("excluir");
    const res = await fetch(`/api/contracts/${id}`, { method: "DELETE" });
    const d = (await res.json()) as { ok: boolean; error?: string };
    setOcupado(null);
    if (!d.ok) {
      setAviso({ tipo: "erro", texto: d.error ?? "Não foi possível excluir." });
      return;
    }
    setSujo(false);
    router.push("/contratos");
  }

  async function subirAssinado(file: File) {
    if (file.type !== "application/pdf") {
      setAviso({ tipo: "erro", texto: "Envie o PDF assinado." });
      return;
    }
    setOcupado("upload");
    try {
      const nome = `contratos/${numeroContrato(k!.number)}-assinado.pdf`;
      const blob = await upload(nome, file, { access: "public", handleUploadUrl: "/api/blob-upload" });
      setAssinando((a) => (a ? { ...a, url: blob.url, arquivo: file.name } : a));
    } catch (err) {
      setAviso({ tipo: "erro", texto: err instanceof Error ? err.message : "Falha no upload." });
    } finally {
      setOcupado(null);
    }
  }

  if (erroCarga)
    return (
      <div className="py-20 text-center text-zinc-400">
        {erroCarga}{" "}
        <Link href="/contratos" className="text-volt">
          Voltar
        </Link>
      </div>
    );
  if (!dados || !k || !passo)
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-volt" />
      </div>
    );

  const st = CONTRACT_STATUS_UI[k.status] ?? CONTRACT_STATUS_UI.draft;
  const c = dados.client;
  const aceite =
    k.acceptedAt && k.acceptedName && k.acceptedDocument
      ? { nome: k.acceptedName, cpf: k.acceptedDocument, em: k.acceptedAt, ip: k.acceptedIp, hash: k.acceptedHash }
      : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href="/contratos" className="inline-flex items-center gap-1.5 text-[12.5px] text-zinc-500 hover:text-zinc-200">
            <ArrowLeft className="h-3.5 w-3.5" /> Contratos
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12.5px] text-zinc-500">{numeroContrato(k.number)}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
            {sujo && <span className="text-[11.5px] text-amber-300">alterações não salvas</span>}
          </div>
          <input
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value);
              setSujo(true);
            }}
            disabled={!editavel}
            aria-label="Título do contrato"
            className="mt-1 w-full bg-transparent font-display !text-[26px] font-semibold leading-[1.1] tracking-[-0.02em] text-white outline-none disabled:opacity-100 md:!text-[34px]"
          />
          <p className="mt-1 text-[13px] text-zinc-500">
            {c?.name}
            {dados.quote && (
              <>
                {" · "}
                <Link href={`/orcamentos/${dados.quote.id}`} className="text-zinc-400 underline-offset-2 hover:underline">
                  {numeroOrcamento(dados.quote.number, dados.quote.code)}
                </Link>
              </>
            )}
          </p>
        </div>
        {editavel && (
          <button
            type="button"
            onClick={() => salvar()}
            disabled={!sujo || !!ocupado}
            className="kr-btn kr-btn-sec"
          >
            {ocupado === "salvar" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Salvar
          </button>
        )}
      </div>

      {aviso && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-2.5 text-[13px] ${
            aviso.tipo === "ok" ? "border-volt/30 text-volt" : "border-red-400/30 text-red-300"
          }`}
        >
          {aviso.texto}
          <button type="button" onClick={() => setAviso(null)} aria-label="Fechar aviso">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <nav aria-label="Passos do contrato" className="grid grid-cols-3 overflow-hidden rounded-2xl border border-white/[0.07] bg-panel">
        {PASSOS.map((p) => {
          const atual = p.n === passo;
          const pronto = p.n === 1 ? pendencias.length === 0 : p.n === 2 ? k.status !== "draft" : k.status === "accepted" || k.status === "signed";
          return (
            <button
              key={p.n}
              type="button"
              onClick={() => irPara(p.n)}
              disabled={!!ocupado}
              aria-current={atual ? "step" : undefined}
              className={`relative flex items-center gap-2 border-l border-white/[0.07] px-3 py-3.5 text-left first:border-l-0 sm:gap-3 sm:px-5 ${atual ? "" : "hover:bg-white/[0.02]"}`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12.5px] font-semibold ${
                  atual ? "bg-volt text-onvolt" : pronto ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.07] text-zinc-400"
                }`}
              >
                {pronto && !atual ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : p.n}
              </span>
              <span className="min-w-0">
                <span className={`block text-[13.5px] font-semibold ${atual ? "text-white" : "text-zinc-400"}`}>{p.nome}</span>
                <span className="hidden text-[12px] text-zinc-500 md:block">{p.dica}</span>
              </span>
              {atual && <motion.span layoutId="passo-contrato" className="absolute inset-x-0 bottom-0 h-[3px] bg-volt" />}
            </button>
          );
        })}
      </nav>

      {k.status === "sent" && passo !== 3 && (
        <p className="text-[12.5px] text-amber-300">
          Este contrato já foi enviado. O que você salvar aqui aparece na hora no link do cliente.
        </p>
      )}
      {!editavel && passo !== 3 && (
        <p className="text-[12.5px] text-zinc-400">
          {k.status === "cancelled" ? "Contrato cancelado: só leitura." : "O texto foi travado no aceite. Para mudar uma cláusula, cancele e gere um novo contrato."}
        </p>
      )}

      {passo === 1 && (
        <div className="mx-auto max-w-[920px] space-y-3">
          <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-panel">
            <div className="p-5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Campos do contrato</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div
                  className="h-full rounded-full bg-volt"
                  initial={false}
                  animate={{ width: `${Math.round((progresso.feitos / Math.max(1, progresso.total)) * 100)}%` }}
                  transition={{ type: "spring", stiffness: 160, damping: 26 }}
                />
              </div>
              <p className="mt-2 text-[12px] text-zinc-500">
                {progresso.feitos} de {progresso.total} preenchidos
                
              </p>
            </div>
            {GRUPOS.map((g) => {
              const campos = CAMPOS.filter((f) => f.grupo === g && (emUso.has(f.key) || !SO_SE_USADO.has(f.key)));
              const faltam = campos.filter(vazio).length;
              const aberto = gruposAbertos.has(g);
              return (
                <div key={g} className="border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => alternarGrupo(g)}
                    aria-expanded={aberto}
                    className="flex w-full items-center gap-2.5 px-5 py-3.5 text-left hover:bg-white/[0.02]"
                  >
                    {faltam === 0 ? (
                      <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-300/15 px-1 font-mono text-[10px] text-amber-300">
                        {faltam}
                      </span>
                    )}
                    <span className="flex-1 font-display text-[14px] font-semibold text-white">{g}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-zinc-500 transition-transform duration-300 ${aberto ? "rotate-180" : ""}`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {aberto && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        {g === "Partes" && k.status === "draft" && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 pb-4">
                            <button
                              type="button"
                              onClick={() => {
                                setErroImportar(null);
                                setImportar(true);
                              }}
                              disabled={!!ocupado}
                              className="kr-btn kr-btn-sec"
                            >
                              <UserRoundSearch className="h-4 w-4" /> Importar cliente cadastrado
                            </button>
                            {c && <span className="text-[12.5px] text-zinc-500">Agora: {c.name}</span>}
                          </div>
                        )}
                        {g === "Valores" && (
                          <div className="flex flex-wrap items-center gap-3 px-5 pb-3">
                            <span className="text-[12.5px] font-semibold text-zinc-200">Moeda</span>
                            <div role="radiogroup" aria-label="Moeda do contrato" className="inline-flex rounded-[10px] border border-white/[0.12] bg-panel p-0.5">
                              {(
                                [
                                  ["BRL", "Real (R$)"],
                                  ["EUR", "Euro (€)"],
                                ] as const
                              ).map(([m, rotulo]) => (
                                <button
                                  key={m}
                                  type="button"
                                  role="radio"
                                  aria-checked={moeda === m}
                                  disabled={!editavel}
                                  onClick={() => {
                                    setMoedaEscolhida(m);
                                    setSujo(true);
                                  }}
                                  className={`h-8 rounded-[8px] px-3 text-[12.5px] font-semibold ${
                                    moeda === m ? "bg-white text-ink" : "text-zinc-400 hover:text-white"
                                  }`}
                                >
                                  {rotulo}
                                </button>
                              ))}
                            </div>
                            <span className="text-[11.5px] text-zinc-500">Muda os valores e o valor por extenso no texto.</span>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-x-3 gap-y-4 px-5 pb-5 md:grid-cols-4">
                          {campos.map((f) => (
                            <Campo
                              key={f.key}
                              campo={f}
                              valor={vars[f.key] ?? ""}
                              onChange={(v) => setVar(f.key, v)}
                              disabled={!editavel}
                              fora={!emUso.has(f.key)}
                            />
                          ))}
                        </div>
                        {g === "Valores" && vars.valor_total && (
                          <p className="-mt-2 px-5 pb-5 text-[12px] text-zinc-500">
                            Etapas: {["pct_assinatura", "pct_layout", "pct_entrega"].map((p) => `${vars[p] || 0}%`).join(" + ")} ={" "}
                            {["pct_assinatura", "pct_layout", "pct_entrega"].reduce((s, p) => s + (Number(vars[p]) || 0), 0)}% de{" "}
                            {formatarMoeda(Number(vars.valor_total), moeda)}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {passo === 2 && (
        <div className="rounded-2xl lg:bg-white/[0.02] lg:p-6">
          {editavel ? (
            <EditorContrato
              numero={k.number}
              corpo={corpo}
              vars={vars}
              moeda={moeda}
              onCorpo={(novo) => {
                setCorpo(novo);
                setSujo(true);
              }}
            />
          ) : (
            <ContractDocument numero={k.number} texto={texto} vars={k.variables} aceite={aceite} />
          )}
        </div>
      )}

      {passo === 3 && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
          {pendencias.length > 0 && (
            <section className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.05] p-4 text-[12.5px] text-amber-200">
              <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" /> Antes de enviar
              </p>
              <ul className="list-disc space-y-0.5 pl-5">
                {pendencias.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <button type="button" onClick={() => irPara(1)} className="mt-2 font-semibold underline underline-offset-2">
                Voltar aos campos
              </button>
              {pendencias.some((p) => /faltando/.test(p)) && c && (
                <p className="mt-2 text-amber-200/70">
                  Complete o{" "}
                  <Link href={`/clientes?cliente=${c.id}`} className="underline">
                    cadastro do cliente
                  </Link>{" "}
                  ou escreva direto na qualificação.
                </p>
              )}
            </section>
          )}

          {k.status !== "cancelled" && k.status !== "signed" && k.status !== "accepted" && (
            <section className="space-y-2 rounded-2xl border border-white/[0.07] bg-panel p-5">
              <h2 className="font-display text-[17px] font-semibold text-white">Enviar para aceite</h2>
              <p className="pb-2 text-[12.5px] text-zinc-500">O cliente lê, baixa e aceita pelo link, com nome e CPF.</p>
              <button
                type="button"
                onClick={() => enviar("whatsapp")}
                disabled={!!ocupado || pendencias.length > 0}
                className="kr-btn kr-btn-pri w-full"
              >
                {ocupado === "whatsapp" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
                Mandar pelo WhatsApp
              </button>
              {emailPara === null ? (
                <button
                  type="button"
                  onClick={() => setEmailPara(dados.contact?.email ?? c?.billingEmail ?? c?.email ?? "")}
                  disabled={pendencias.length > 0}
                  className="kr-btn kr-btn-sec w-full"
                >
                  <Mail className="h-3.5 w-3.5" /> Mandar por e-mail
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-white/[0.09] p-2">
                  <input
                    type="email"
                    value={emailPara}
                    onChange={(e) => setEmailPara(e.target.value)}
                    placeholder="email@cliente.com"
                    aria-label="E-mail do destinatário"
                    autoFocus
                    className={inputCls}
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setEmailPara(null)} className="flex-1 rounded-full border border-white/[0.09] py-2 text-[12px] text-zinc-400">
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => enviar("email")}
                      disabled={!!ocupado}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-volt py-2 text-[12px] font-bold text-onvolt disabled:opacity-60"
                    >
                      {ocupado === "email" && <Loader2 className="h-3 w-3 animate-spin" />}
                      Enviar
                    </button>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => enviar("link")}
                disabled={!!ocupado || pendencias.length > 0}
                className="kr-btn kr-btn-sec w-full"
              >
                <Copy className="h-4 w-4" /> Copiar link {k.status === "draft" ? "e marcar como enviado" : ""}
              </button>
              {k.status === "sent" && (
                <a href={publicUrl} target="_blank" rel="noreferrer" className="kr-btn kr-btn-ghost w-full">
                  <ExternalLink className="h-4 w-4" /> Ver como o cliente vê
                </a>
              )}
            </section>
          )}

            <section className="rounded-2xl border border-white/[0.07] bg-panel p-5">
              <h2 className="font-display text-[17px] font-semibold text-white">Baixar</h2>
              <p className="mt-1 text-[12.5px] text-zinc-500">
                {k.status === "draft"
                  ? "O contrato sai como está agora, mesmo em rascunho."
                  : aceite
                    ? "O contrato sai com o aceite do cliente registrado."
                    : "O contrato ainda sai sem o aceite do cliente."}
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["contrato", "Contrato em PDF"],
                    ["trilha", "Trilha de auditoria"],
                  ] as const
                ).map(([qual, rotulo]) => (
                  <button key={qual} type="button" onClick={() => baixar(qual)} disabled={!!ocupado} className="kr-btn kr-btn-sec">
                    {ocupado === `pdf-${qual}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    {rotulo}
                  </button>
                ))}
                {k.signedFileUrl && (
                  <a href={k.signedFileUrl} target="_blank" rel="noreferrer" className="kr-btn kr-btn-sec sm:col-span-2">
                    <FileCheck2 className="h-4 w-4" /> PDF assinado
                  </a>
                )}
              </div>
            </section>
          </div>

          <section className="rounded-2xl border border-white/[0.07] bg-panel p-5 text-[13px]">
            <h2 className="font-display text-[17px] font-semibold text-white">Trilha de auditoria</h2>
            <p className="mt-1 text-[12.5px] text-zinc-500">Horário de Brasília.</p>
            <ol className="mt-5">
              {trilha(k).map((e, i, todos) => (
                <li key={e.titulo} className="relative pb-5 pl-6 last:pb-0">
                  {i < todos.length - 1 && <span className="absolute bottom-0 left-[4.5px] top-3 w-px bg-white/[0.12]" />}
                  <span className="absolute left-0 top-[5px] h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <p className="font-semibold text-zinc-100">{e.titulo}</p>
                  <p className="font-mono text-[12px] text-zinc-500">{horarioTrilha(e.em, "America/Sao_Paulo", e.soData)}</p>
                  {e.detalhes.map((d) => (
                    <p key={d} className="mt-0.5 break-words text-[12.5px] text-zinc-400">
                      {d}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
            {k.status === "sent" && (
              <p className="mt-4 text-[12.5px] text-zinc-500">
                {k.viewedAt ? "Aguardando o aceite do cliente." : "O cliente ainda não abriu o link."}
              </p>
            )}
            {k.status === "cancelled" && <p className="mt-4 text-[12.5px] text-red-300">Contrato cancelado.</p>}
            {k.acceptedHash && (
              <p className="mt-4 text-[12px] text-zinc-500">
                Código do texto aceito (SHA-256): <span className="break-all font-mono">{k.acceptedHash}</span>
              </p>
            )}
            {k.status !== "cancelled" && (
              <div className="mt-5 border-t border-white/[0.07] pt-5">
            {assinando ? (
              <div className="space-y-3 rounded-xl border border-white/[0.09] p-3">
                <p className="font-semibold text-zinc-200">Assinado no gov.br</p>
                <label className={labelCls}>
                  Data da assinatura
                  <input
                    type="date"
                    value={assinando.data}
                    onChange={(e) => setAssinando({ ...assinando, data: e.target.value })}
                    className={`${inputCls} mt-1.5`}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-white/15 py-2.5 text-[12px] font-semibold text-zinc-300 hover:border-volt/40">
                  {ocupado === "upload" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  {assinando.arquivo || "Anexar PDF assinado (opcional)"}
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && subirAssinado(e.target.files[0])}
                  />
                </label>
                <input
                  value={assinando.nota}
                  onChange={(e) => setAssinando({ ...assinando, nota: e.target.value })}
                  placeholder="Observação (opcional)"
                  className={inputCls}
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setAssinando(null)} className="flex-1 rounded-full border border-white/[0.09] py-2 text-[12px] text-zinc-400">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!!ocupado}
                    onClick={() =>
                      status("signed", { signedAt: assinando.data, signedFileUrl: assinando.url, signedNote: assinando.nota })
                    }
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-volt py-2 text-[12px] font-bold text-onvolt disabled:opacity-60"
                  >
                    <Check className="h-3 w-3" /> Confirmar
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(k.status === "sent" || k.status === "accepted") && (
                  <button
                    type="button"
                    onClick={() =>
                      setAssinando({ data: new Date().toISOString().slice(0, 10), url: "", nota: "", arquivo: "" })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-volt/30 px-3 py-1.5 text-[12px] text-volt"
                  >
                    <FileCheck2 className="h-3 w-3" /> Marcar como assinado
                  </button>
                )}
                {k.status === "signed" && (
                  <button type="button" onClick={() => status("unsign")} disabled={!!ocupado} className="inline-flex items-center gap-1 rounded-full border border-white/[0.09] px-3 py-1.5 text-[12px] text-zinc-400 hover:text-white">
                    <RotateCcw className="h-3 w-3" /> Desfazer assinatura
                  </button>
                )}
                {k.status === "sent" && (
                  <button type="button" onClick={() => status("draft")} disabled={!!ocupado} className="rounded-full border border-white/[0.09] px-3 py-1.5 text-[12px] text-zinc-400 hover:text-white">
                    Voltar a rascunho
                  </button>
                )}
                {(k.status === "sent" || k.status === "accepted") && (
                  <button type="button" onClick={() => status("cancel")} disabled={!!ocupado} className="inline-flex items-center gap-1 rounded-full border border-white/[0.09] px-3 py-1.5 text-[12px] text-zinc-500 hover:border-red-400/40 hover:text-red-300">
                    <Ban className="h-3 w-3" /> Cancelar
                  </button>
                )}
                {k.status === "draft" && (
                  <button type="button" onClick={excluir} disabled={!!ocupado} className="inline-flex items-center gap-1 rounded-full border border-white/[0.09] px-3 py-1.5 text-[12px] text-zinc-500 hover:border-red-400/40 hover:text-red-300">
                    <Trash2 className="h-3 w-3" /> Excluir rascunho
                  </button>
                )}
              </div>
            )}
            {k.status === "accepted" && (
              <p className="mt-3 text-[11.5px] text-zinc-500">
                Texto travado no aceite. Para mudar alguma cláusula agora, cancele e gere um novo.
              </p>
            )}
              </div>
            )}
          </section>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        {passo > 1 ? (
          <button type="button" onClick={() => irPara((passo - 1) as Passo)} disabled={!!ocupado} className="kr-btn kr-btn-sec">
            <ArrowLeft className="h-4 w-4" /> {PASSOS[passo - 2].nome}
          </button>
        ) : (
          <span />
        )}
        {passo < 3 && (
          <button type="button" onClick={() => irPara((passo + 1) as Passo)} disabled={!!ocupado} className="kr-btn kr-btn-pri">
            {passo === 1 ? "Ver o contrato" : "Seguir para o envio"} <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {importar && (
        <EscolherCliente
          atualId={k.clientId}
          importando={importando}
          erro={erroImportar}
          onEscolher={importarCliente}
          onFechar={() => setImportar(false)}
        />
      )}

      {/* Folhas que viram PDF: fora da tela, sempre com os dados salvos. */}
      {passo === 3 && (
        <div aria-hidden className="pointer-events-none fixed left-[-20000px] top-0 w-[820px]">
          <div ref={folhaRef}>
            <ContractDocument numero={k.number} texto={texto} vars={k.acceptedText ? k.variables : vars} aceite={aceite} />
          </div>
          <div ref={trilhaRef}>
            <TrilhaDocumento k={k} geradoEm={geradoEm || k.createdAt} />
          </div>
        </div>
      )}
    </div>
  );
}
