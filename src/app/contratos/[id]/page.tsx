"use client";

import { useConfirm } from "@/components/ui/overlay";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  Copy,
  ExternalLink,
  FileCheck2,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
  ChevronDown,
} from "lucide-react";
import {
  CAMPOS,
  numeroContrato,
  preencher,
  problemas as listarProblemas,
  type CampoContrato,
  type Variaveis,
} from "@/lib/contracts";
import { formatarMoeda, lerValorEmCentavos, numeroOrcamento } from "@/lib/quotes";
import { CONTRACT_STATUS_UI } from "@/lib/contracts-ui";
import { ContractDocument } from "@/components/contract-document";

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
const ETAPAS = ["Rascunho", "Enviado", "Aceite", "gov.br"] as const;

function quando(d: string | null) {
  return d
    ? new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
}

function centavosParaTexto(v: string): string {
  const n = Number(v);
  return v && Number.isFinite(n) ? (n / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
}

function Campo({
  campo,
  valor,
  onChange,
  disabled,
}: {
  campo: CampoContrato;
  valor: string;
  onChange: (v: string) => void;
  disabled: boolean;
}) {
  // Dinheiro: edita como "5.200,00", grava em centavos ao sair do campo.
  const [texto, setTexto] = useState(() => centavosParaTexto(valor));
  useEffect(() => {
    if (campo.tipo === "dinheiro") setTexto(centavosParaTexto(valor));
  }, [valor, campo.tipo]);

  const larguraCurta = campo.tipo === "inteiro" || campo.tipo === "percentual";
  return (
    <label className={`${labelCls} ${larguraCurta ? "" : "col-span-2"}`}>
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
      {campo.ajuda && <span className="mt-1 block text-[11px] normal-case tracking-normal text-zinc-600">{campo.ajuda}</span>}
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
  const [editarTexto, setEditarTexto] = useState(false);
  const [aba, setAba] = useState<"campos" | "previa">("campos");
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
  const progresso = useMemo(() => {
    const total = CAMPOS.length;
    const feitos = CAMPOS.filter((f) => (vars[f.key] ?? "").trim()).length;
    return { total, feitos };
  }, [vars]);
  const etapaAtual = !k ? 0 : k.status === "signed" ? 3 : k.status === "accepted" ? 2 : k.status === "sent" ? 1 : 0;

  // Abre por padrão os grupos com campo vazio (ou o primeiro, se tudo pronto).
  const [gruposEscolhidos, setGruposEscolhidos] = useState<Set<string> | null>(null);
  const gruposAbertos = useMemo(() => {
    if (gruposEscolhidos) return gruposEscolhidos;
    const comFalta = GRUPOS.filter((g) => CAMPOS.some((f) => f.grupo === g && !(vars[f.key] ?? "").trim()));
    return new Set<string>(comFalta.length ? comFalta : [GRUPOS[0]]);
  }, [gruposEscolhidos, vars]);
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
  if (!dados || !k)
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
            className="mt-1 w-full bg-transparent font-display text-2xl font-bold tracking-tight text-white outline-none disabled:opacity-100 md:text-3xl"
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
            className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt disabled:opacity-40"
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

      <div className="flex rounded-full border border-white/[0.09] p-0.5 text-[12px] font-semibold lg:hidden">
        {(["campos", "previa"] as const).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAba(a)}
            className={`flex-1 rounded-full py-2 ${aba === a ? "bg-volt text-onvolt" : "text-zinc-400"}`}
          >
            {a === "campos" ? "Campos e envio" : "Prévia"}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_280px]">
        <div className={`space-y-3 lg:col-start-1 lg:row-start-1 ${aba === "previa" ? "hidden lg:block" : ""}`}>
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
                {progresso.feitos < progresso.total ? "" : " · tudo pronto"}
              </p>
            </div>
            {GRUPOS.map((g) => {
              const campos = CAMPOS.filter((f) => f.grupo === g);
              const faltam = campos.filter((f) => !(vars[f.key] ?? "").trim()).length;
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
                        <div className="grid grid-cols-2 gap-3 px-5 pb-5">
                          {campos.map((f) => (
                            <Campo
                              key={f.key}
                              campo={f}
                              valor={vars[f.key] ?? ""}
                              onChange={(v) => setVar(f.key, v)}
                              disabled={!editavel}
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

          {editavel && (
            <section className="rounded-2xl border border-white/[0.07] bg-panel p-5">
              <div className="flex items-center justify-between">
                <p className="font-display text-[15px] font-bold text-white">Texto deste contrato</p>
                <button
                  type="button"
                  onClick={() => setEditarTexto((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-zinc-400 hover:text-white"
                >
                  <Pencil className="h-3 w-3" /> {editarTexto ? "Fechar" : "Editar cláusulas"}
                </button>
              </div>
              <p className="mt-1 text-[12px] text-zinc-500">
                Muda só este contrato. Para todos os próximos, edite o{" "}
                <Link href="/contratos/modelo" className="text-zinc-300 underline-offset-2 hover:underline">
                  modelo
                </Link>
                .
              </p>
              {editarTexto && (
                <textarea
                  value={corpo}
                  onChange={(e) => {
                    setCorpo(e.target.value);
                    setSujo(true);
                  }}
                  rows={18}
                  spellCheck
                  lang="pt-BR"
                  className={`${inputCls} mt-3 resize-y font-mono text-[12px] leading-relaxed`}
                />
              )}
            </section>
          )}

        </div>

        <div className={`space-y-3 lg:col-start-1 lg:row-start-2 xl:col-start-3 xl:row-start-1 ${aba === "previa" ? "hidden lg:block" : ""}`}>
          <section className="rounded-2xl border border-white/[0.07] bg-panel p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Assinatura</p>
            <div className="mt-3.5 grid grid-cols-4 gap-1.5">
              {ETAPAS.map((e, i) => (
                <div key={e} className="h-1 overflow-hidden rounded-full bg-white/[0.08]">
                  <motion.div
                    className="h-full rounded-full bg-volt"
                    initial={false}
                    animate={{ width: i <= etapaAtual ? "100%" : "0%" }}
                    transition={{ duration: 0.5, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-[11px]">
              {ETAPAS.map((e, i) => (
                <span key={e} className={i === etapaAtual ? "font-semibold text-volt" : i < etapaAtual ? "text-zinc-300" : "text-zinc-500"}>
                  {e}
                </span>
              ))}
            </div>
            {k.status === "cancelled" && <p className="mt-3 text-[12px] text-red-300">Contrato cancelado.</p>}
          </section>

          {k.status !== "cancelled" && k.status !== "signed" && k.status !== "accepted" && (
            <section className="space-y-2 rounded-2xl border border-white/[0.07] bg-panel p-5">
              <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Enviar para aceite</p>
              <button
                type="button"
                onClick={() => enviar("whatsapp")}
                disabled={!!ocupado || pendencias.length > 0}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-volt px-4 py-2.5 text-[12.5px] font-bold text-onvolt disabled:opacity-40"
              >
                {ocupado === "whatsapp" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
                Mandar pelo WhatsApp
              </button>
              {emailPara === null ? (
                <button
                  type="button"
                  onClick={() => setEmailPara(dados.contact?.email ?? c?.billingEmail ?? c?.email ?? "")}
                  disabled={pendencias.length > 0}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-white/[0.09] px-4 py-2.5 text-[12.5px] font-semibold text-zinc-300 hover:text-white disabled:opacity-40"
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
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-white/[0.09] py-2 text-[12px] font-semibold text-zinc-400 hover:text-white disabled:opacity-40"
              >
                <Copy className="h-3 w-3" /> Copiar link {k.status === "draft" ? "e marcar como enviado" : ""}
              </button>
            </section>
          )}

          <section className="rounded-2xl border border-white/[0.07] bg-panel p-5 text-[12.5px]">
            <p className="mb-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Trilha de auditoria</p>
            <ul className="space-y-1.5 text-zinc-400">
              <li>Criado {quando(k.createdAt)}</li>
              {k.sentAt && <li>Enviado {quando(k.sentAt)}</li>}
              {k.status !== "draft" && (
                <li className={k.viewedAt ? "text-zinc-200" : ""}>
                  {k.viewedAt ? `Cliente abriu ${quando(k.viewedAt)}` : "Cliente ainda não abriu"}
                </li>
              )}
              {aceite && (
                <li className="text-emerald-300">
                  Aceito por {aceite.nome} {quando(k.acceptedAt)}
                  {aceite.ip ? ` · IP ${aceite.ip}` : ""}
                </li>
              )}
              {k.signedAt && (
                <li className="text-volt">
                  Assinado em {new Date(k.signedAt).toLocaleDateString("pt-BR")}
                  {k.signedNote ? ` · ${k.signedNote}` : ""}
                </li>
              )}
            </ul>
            {k.signedFileUrl && (
              <a
                href={k.signedFileUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-volt/30 px-3 py-1.5 text-[12px] font-semibold text-volt"
              >
                <FileCheck2 className="h-3.5 w-3.5" /> PDF assinado
              </a>
            )}

            {k.status !== "draft" && (
              <a
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-white/[0.09] py-2 text-[12px] font-semibold text-zinc-400 hover:text-white"
              >
                <ExternalLink className="h-3 w-3" /> Abrir link / baixar PDF para o gov.br
              </a>
            )}

            {assinando ? (
              <div className="mt-4 space-y-3 rounded-xl border border-white/[0.09] p-3">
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
              <div className="mt-4 flex flex-wrap gap-2">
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
          </section>
        </div>

        <div className={`lg:sticky lg:top-[76px] lg:col-start-2 lg:row-span-2 lg:row-start-1 ${aba === "campos" ? "hidden lg:block" : ""}`}>
          <div className="rounded-2xl bg-[#e9ebe4] p-2 sm:p-4 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <ContractDocument numero={k.number} texto={texto} vars={k.acceptedText ? k.variables : vars} aceite={aceite} />
          </div>
        </div>
      </div>
    </div>
  );
}
