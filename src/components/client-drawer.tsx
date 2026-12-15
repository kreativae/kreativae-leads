"use client";

import { Portal, useConfirm } from "./ui/overlay";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Building2,
  Check,
  Globe,
  AtSign,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Star,
  Trash2,
  User,
  X,
  FileSignature,
  FileText,
  CalendarPlus,
} from "lucide-react";
import { formatPhone } from "@/lib/phone";
import { CLIENT_STATUSES, DOC_TYPES, formatarDocumento } from "@/lib/clients";

export interface Client {
  id: string;
  leadId: string | null;
  name: string;
  legalName: string | null;
  docType: string | null;
  document: string | null;
  email: string | null;
  billingEmail: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  instagram: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string;
  segment: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  contactCount?: number;
}

export interface ClientContact {
  id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  isPrimary: number;
}

const DOC_LABEL: Record<string, string> = { cnpj: "CNPJ", cpf: "CPF", nif: "NIF", vat: "VAT", other: "Outro" };

type FormCliente = Record<
  | "name"
  | "legalName"
  | "docType"
  | "document"
  | "email"
  | "billingEmail"
  | "phone"
  | "whatsapp"
  | "website"
  | "instagram"
  | "address"
  | "neighborhood"
  | "city"
  | "state"
  | "postcode"
  | "country"
  | "segment"
  | "status"
  | "notes",
  string
>;

function formDe(c: Client | null): FormCliente {
  return {
    name: c?.name ?? "",
    legalName: c?.legalName ?? "",
    docType: c?.docType ?? "",
    document: c ? formatarDocumento(c.document, c.docType) : "",
    email: c?.email ?? "",
    billingEmail: c?.billingEmail ?? "",
    phone: c?.phone ?? "",
    whatsapp: c?.whatsapp ? (formatPhone(c.whatsapp, c.country) ?? c.whatsapp) : "",
    website: c?.website ?? "",
    instagram: c?.instagram ?? "",
    address: c?.address ?? "",
    neighborhood: c?.neighborhood ?? "",
    city: c?.city ?? "",
    state: c?.state ?? "",
    postcode: c?.postcode ?? "",
    country: c?.country ?? "BR",
    segment: c?.segment ?? "",
    status: c?.status ?? "active",
    notes: c?.notes ?? "",
  };
}

const inputCls =
  "w-full rounded-lg border border-white/[0.09] bg-ink px-3.5 py-2.5 text-[12.5px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-volt/50";

function Campo({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[11.5px] font-semibold text-zinc-500">{label}</span>
      {children}
    </label>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">{children}</h3>
  );
}

function Linha({ icon: Icon, children }: { icon: typeof Phone; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-[13px] text-zinc-300">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

const CONTATO_VAZIO = { name: "", role: "", email: "", phone: "", whatsapp: "", isPrimary: false };

/**
 * Ficha do cliente: dados, contatos e vínculo com o lead de origem.
 * `clientId = null` abre o formulário de cliente novo.
 */
export function ClientDrawer({
  clientId,
  onClose,
  onSaved,
  onDeleted,
  inline = false,
}: {
  clientId: string | null;
  onClose: () => void;
  onSaved: (c: Client) => void;
  onDeleted: (id: string) => void;
  /** Ficha ao lado da lista (telas largas), em vez de painel por cima. */
  inline?: boolean;
}) {
  const confirmar = useConfirm();
  const novo = clientId === null;
  const [cliente, setCliente] = useState<Client | null>(null);
  const [contatos, setContatos] = useState<ClientContact[]>([]);
  const [lead, setLead] = useState<{ id: string; companyName: string; status: string } | null>(null);
  const [carregando, setCarregando] = useState(!novo);
  const [editando, setEditando] = useState(novo);
  const [form, setForm] = useState<FormCliente>(formDe(null));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [proximos, setProximos] = useState<{ id: string; title: string; startsAt: string; status: string; endsAt: string }[]>([]);
  const [contatoEdit, setContatoEdit] = useState<string | "novo" | null>(null);
  const [contatoForm, setContatoForm] = useState(CONTATO_VAZIO);
  const [contatoErro, setContatoErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!clientId) return;
    const res = await fetch(`/api/clients/${clientId}`, { cache: "no-store" });
    const data = (await res.json()) as {
      ok: boolean;
      client?: Client;
      contacts?: ClientContact[];
      lead?: { id: string; companyName: string; status: string } | null;
    };
    if (data.ok && data.client) {
      setCliente(data.client);
      setContatos(data.contacts ?? []);
      setLead(data.lead ?? null);
      setForm(formDe(data.client));
    }
    setCarregando(false);
  }, [clientId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Próximos compromissos com este cliente.
  useEffect(() => {
    if (!clientId) return;
    fetch(`/api/appointments?clientId=${clientId}&upcoming=1`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { appointments?: typeof proximos }) => setProximos((d.appointments ?? []).slice(0, 5)))
      .catch(() => {});
  }, [clientId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (k: keyof FormCliente) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function salvar() {
    setSalvando(true);
    setErro(null);
    try {
      const payload = { ...form, docType: form.docType || null };
      const res = await fetch(novo ? "/api/clients" : `/api/clients/${clientId}`, {
        method: novo ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; client?: Client };
      if (!data.ok || !data.client) {
        setErro(data.error ?? "Não foi possível salvar.");
        return;
      }
      setCliente(data.client);
      setForm(formDe(data.client));
      setEditando(false);
      onSaved(data.client);
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!cliente) return;
    if (!(await confirmar({ title: `Excluir o cliente "${cliente.name}"?`, body: "Os contatos dele também são apagados. O lead de origem continua no pipeline.", confirmLabel: "Excluir cliente" })))
      return;
    const res = await fetch(`/api/clients/${cliente.id}`, { method: "DELETE" });
    if (res.ok) onDeleted(cliente.id);
    else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setErro(data.error ?? "Não foi possível excluir.");
    }
  }

  function abrirContato(c: ClientContact | null) {
    setContatoErro(null);
    setContatoEdit(c ? c.id : "novo");
    setContatoForm(
      c
        ? {
            name: c.name,
            role: c.role ?? "",
            email: c.email ?? "",
            phone: c.phone ?? "",
            whatsapp: c.whatsapp ?? "",
            isPrimary: c.isPrimary === 1,
          }
        : { ...CONTATO_VAZIO, isPrimary: contatos.length === 0 },
    );
  }

  async function salvarContato() {
    if (!cliente || !contatoEdit) return;
    setContatoErro(null);
    const novoContato = contatoEdit === "novo";
    const res = await fetch(
      novoContato
        ? `/api/clients/${cliente.id}/contacts`
        : `/api/clients/${cliente.id}/contacts/${contatoEdit}`,
      {
        method: novoContato ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contatoForm),
      },
    );
    const data = (await res.json()) as { ok: boolean; error?: string };
    if (!data.ok) {
      setContatoErro(data.error ?? "Não foi possível salvar o contato.");
      return;
    }
    setContatoEdit(null);
    await carregar();
    onSaved({ ...cliente, contactCount: contatos.length + (novoContato ? 1 : 0) });
  }

  async function removerContato(id: string) {
    if (!cliente || !(await confirmar({ title: "Remover este contato?", confirmLabel: "Remover contato" }))) return;
    await fetch(`/api/clients/${cliente.id}/contacts/${id}`, { method: "DELETE" });
    await carregar();
    onSaved({ ...cliente, contactCount: Math.max(0, contatos.length - 1) });
  }

  const titulo = novo ? "Novo cliente" : (cliente?.name ?? "");
  const local = cliente
    ? [cliente.address, cliente.neighborhood, [cliente.city, cliente.state].filter(Boolean).join(" - "), cliente.postcode]
        .filter(Boolean)
        .join(", ")
    : "";

  const conteudo = (
    <>
      {!inline && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-[var(--scrim)] backdrop-blur-[3px]"
        />
      )}
      <motion.aside
        initial={inline ? { opacity: 0, x: 16 } : { opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={inline ? { opacity: 0, x: 16 } : { opacity: 0, x: 24 }}
        transition={{ duration: inline ? 0.32 : 0.22, ease: [0.22, 1, 0.36, 1] }}
        className={
          inline
            ? "sticky top-[76px] flex max-h-[calc(100vh-6rem)] w-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-panel"
            : "kr-sheet fixed z-[71] flex flex-col bg-sheet"
        }
      >
        <div className="border-b border-white/[0.07] p-5 md:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-volt/25 bg-volt/[0.07] font-display text-lg font-bold text-volt">
              {novo ? <Building2 className="h-5 w-5" /> : (cliente?.name.slice(0, 1).toUpperCase() ?? "")}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-[19px] font-bold text-white">{titulo}</h2>
              {cliente && (
                <p className="mt-1 truncate text-[12.5px] text-zinc-500">
                  {[cliente.legalName, cliente.document && `${DOC_LABEL[cliente.docType ?? "other"]} ${formatarDocumento(cliente.document, cliente.docType)}`]
                    .filter(Boolean)
                    .join(" · ") || cliente.segment || " "}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {cliente && !editando && (
                <button
                  type="button"
                  onClick={() => setEditando(true)}
                  title="Editar"
                  className="rounded-lg border border-white/[0.08] p-2 text-zinc-500 transition-colors hover:border-volt/40 hover:text-volt"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                title="Fechar (Esc)"
                aria-label="Fechar"
                className="rounded-lg border border-white/[0.08] p-2 text-zinc-500 transition-colors hover:border-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-7 overflow-y-auto p-5 md:p-6">
          {carregando ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-5 w-5 animate-spin text-volt" />
            </div>
          ) : editando ? (
            <section className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Nome *" className="col-span-2">
                  <input value={form.name} onChange={set("name")} placeholder="Nome fantasia" className={inputCls} />
                </Campo>
                <Campo label="Razão social / nome completo" className="col-span-2">
                  <input value={form.legalName} onChange={set("legalName")} className={inputCls} />
                </Campo>
                <Campo label="Documento">
                  <select value={form.docType} onChange={set("docType")} className={inputCls}>
                    <option value="">Detectar</option>
                    {DOC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {DOC_LABEL[t]}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo label="Número">
                  <input value={form.document} onChange={set("document")} className={`${inputCls} font-mono`} />
                </Campo>
                <Campo label="País">
                  <select value={form.country} onChange={set("country")} className={inputCls}>
                    <option value="BR">Brasil</option>
                    <option value="PT">Portugal</option>
                  </select>
                </Campo>
                <Campo label="Status">
                  <select value={form.status} onChange={set("status")} className={inputCls}>
                    {CLIENT_STATUSES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo label="WhatsApp">
                  <input value={form.whatsapp} onChange={set("whatsapp")} className={inputCls} />
                </Campo>
                <Campo label="Telefone">
                  <input value={form.phone} onChange={set("phone")} className={inputCls} />
                </Campo>
                <Campo label="E-mail">
                  <input value={form.email} onChange={set("email")} type="email" className={inputCls} />
                </Campo>
                <Campo label="E-mail de cobrança">
                  <input value={form.billingEmail} onChange={set("billingEmail")} type="email" className={inputCls} />
                </Campo>
                <Campo label="Site">
                  <input value={form.website} onChange={set("website")} className={inputCls} />
                </Campo>
                <Campo label="Instagram">
                  <input value={form.instagram} onChange={set("instagram")} placeholder="@perfil" className={inputCls} />
                </Campo>
                <Campo label="Segmento" className="col-span-2">
                  <input value={form.segment} onChange={set("segment")} className={inputCls} />
                </Campo>
                <Campo label="Endereço" className="col-span-2">
                  <input value={form.address} onChange={set("address")} className={inputCls} />
                </Campo>
                <Campo label="Bairro">
                  <input value={form.neighborhood} onChange={set("neighborhood")} className={inputCls} />
                </Campo>
                <Campo label={form.country === "PT" ? "Código postal" : "CEP"}>
                  <input value={form.postcode} onChange={set("postcode")} className={inputCls} />
                </Campo>
                <Campo label="Cidade">
                  <input value={form.city} onChange={set("city")} className={inputCls} />
                </Campo>
                <Campo label={form.country === "PT" ? "Distrito" : "UF"}>
                  <input value={form.state} onChange={set("state")} className={inputCls} />
                </Campo>
                <Campo label="Observações" className="col-span-2">
                  <textarea value={form.notes} onChange={set("notes")} rows={4} className={inputCls} />
                </Campo>
              </div>
              {erro && <p className="text-[12px] text-rose-300">{erro}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={salvar}
                  disabled={salvando}
                  className="inline-flex items-center gap-1.5 rounded-full bg-volt px-4 py-2 text-[12.5px] font-bold text-onvolt disabled:opacity-50"
                >
                  {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  {novo ? "Criar cliente" : "Salvar"}
                </button>
                <button
                  type="button"
                  onClick={() => (novo ? onClose() : (setEditando(false), setForm(formDe(cliente)), setErro(null)))}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-4 py-2 text-[12.5px] font-semibold text-zinc-400 hover:text-zinc-100"
                >
                  Cancelar
                </button>
                {!novo && (
                  <button
                    type="button"
                    onClick={excluir}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-4 py-2 text-[12.5px] font-semibold text-zinc-500 hover:border-rose-400/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir
                  </button>
                )}
              </div>
            </section>
          ) : cliente ? (
            <>
              <section className="space-y-2.5">
                <SectionTitle>Contato</SectionTitle>
                {cliente.whatsapp && (
                  <Linha icon={MessageCircle}>
                    <a
                      href={`https://wa.me/${cliente.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-volt"
                    >
                      {formatPhone(cliente.whatsapp, cliente.country) ?? cliente.whatsapp}
                    </a>
                  </Linha>
                )}
                {cliente.phone && <Linha icon={Phone}>{formatPhone(cliente.phone, cliente.country) ?? cliente.phone}</Linha>}
                {cliente.email && (
                  <Linha icon={Mail}>
                    <a href={`mailto:${cliente.email}`} className="hover:text-volt">
                      {cliente.email}
                    </a>
                    {cliente.billingEmail && cliente.billingEmail !== cliente.email && (
                      <span className="block text-[12px] text-zinc-500">Cobrança: {cliente.billingEmail}</span>
                    )}
                  </Linha>
                )}
                {cliente.website && (
                  <Linha icon={Globe}>
                    <a href={cliente.website} target="_blank" rel="noreferrer" className="hover:text-volt">
                      {cliente.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </a>
                  </Linha>
                )}
                {cliente.instagram && (
                  <Linha icon={AtSign}>
                    <a
                      href={`https://instagram.com/${cliente.instagram}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-volt"
                    >
                      @{cliente.instagram}
                    </a>
                  </Linha>
                )}
                {local && <Linha icon={MapPin}>{local}</Linha>}
                {!cliente.whatsapp && !cliente.phone && !cliente.email && !local && (
                  <p className="text-[12.5px] text-zinc-600">Sem dados de contato ainda.</p>
                )}
              </section>

              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <SectionTitle>Pessoas</SectionTitle>
                  {contatoEdit === null && (
                    <button
                      type="button"
                      onClick={() => abrirContato(null)}
                      className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-volt hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      Adicionar
                    </button>
                  )}
                </div>
                {contatos.length === 0 && contatoEdit === null && (
                  <p className="text-[12.5px] text-zinc-600">Nenhuma pessoa de contato cadastrada.</p>
                )}
                {contatos.map((c) =>
                  contatoEdit === c.id ? null : (
                    <div
                      key={c.id}
                      className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-ink/60 px-3.5 py-3"
                    >
                      <User className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                      <div className="min-w-0 flex-1 text-[12.5px]">
                        <p className="font-semibold text-zinc-100">
                          {c.name}
                          {c.isPrimary === 1 && (
                            <Star className="ml-1.5 inline h-3 w-3 -translate-y-px fill-volt text-volt" />
                          )}
                          {c.role && <span className="ml-1.5 font-normal text-zinc-500">· {c.role}</span>}
                        </p>
                        <p className="mt-0.5 truncate text-zinc-500">
                          {[
                            c.whatsapp && (formatPhone(c.whatsapp, cliente.country) ?? c.whatsapp),
                            c.phone && c.phone !== c.whatsapp ? c.phone : null,
                            c.email,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => abrirContato(c)}
                        title="Editar contato"
                        className="rounded-lg p-1.5 text-zinc-500 hover:text-volt"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removerContato(c.id)}
                        title="Remover contato"
                        className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ),
                )}
                {contatoEdit !== null && (
                  <div className="space-y-2.5 rounded-xl border border-volt/25 bg-volt/[0.04] p-3.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        value={contatoForm.name}
                        onChange={(e) => setContatoForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="Nome *"
                        className={inputCls}
                      />
                      <input
                        value={contatoForm.role}
                        onChange={(e) => setContatoForm((f) => ({ ...f, role: e.target.value }))}
                        placeholder="Cargo (ex.: Financeiro)"
                        className={inputCls}
                      />
                      <input
                        value={contatoForm.whatsapp}
                        onChange={(e) => setContatoForm((f) => ({ ...f, whatsapp: e.target.value }))}
                        placeholder="WhatsApp"
                        className={inputCls}
                      />
                      <input
                        value={contatoForm.phone}
                        onChange={(e) => setContatoForm((f) => ({ ...f, phone: e.target.value }))}
                        placeholder="Telefone"
                        className={inputCls}
                      />
                      <input
                        value={contatoForm.email}
                        onChange={(e) => setContatoForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="E-mail"
                        className={`${inputCls} col-span-2`}
                      />
                    </div>
                    <label className="flex items-center gap-2 text-[12px] text-zinc-400">
                      <input
                        type="checkbox"
                        checked={contatoForm.isPrimary}
                        onChange={(e) => setContatoForm((f) => ({ ...f, isPrimary: e.target.checked }))}
                        className="accent-volt"
                      />
                      Contato principal
                    </label>
                    {contatoErro && <p className="text-[12px] text-rose-300">{contatoErro}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={salvarContato}
                        className="inline-flex items-center gap-1.5 rounded-full bg-volt px-3.5 py-1.5 text-[12px] font-bold text-onvolt"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => setContatoEdit(null)}
                        className="rounded-full border border-white/[0.09] px-3.5 py-1.5 text-[12px] font-semibold text-zinc-400 hover:text-zinc-100"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {cliente.notes && (
                <section className="space-y-2">
                  <SectionTitle>Observações</SectionTitle>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-zinc-300">{cliente.notes}</p>
                </section>
              )}

              <section className="space-y-2">
                <SectionTitle>Agenda</SectionTitle>
                {proximos.length > 0 && (
                  <ul className="space-y-1">
                    {proximos.map((a) => (
                      <li key={a.id}>
                        <Link href={`/agenda?c=${a.id}`} className="flex items-center gap-2 text-[13px] text-zinc-300 hover:text-volt">
                          <span className="tabular-nums text-zinc-500">
                            {new Date(a.startsAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="truncate">{a.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <Link
                  href={`/agenda?novo=1&cliente=${cliente.id}&titulo=${encodeURIComponent(`Reunião com ${cliente.name}`)}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-3.5 py-2 text-[12px] font-semibold text-zinc-300 hover:text-white"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Agendar
                </Link>
              </section>

              <section className="space-y-2">
                <SectionTitle>Orçamentos</SectionTitle>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/orcamentos/novo?cliente=${cliente.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-volt px-3.5 py-2 text-[12px] font-bold text-onvolt"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Novo orçamento
                  </Link>
                  <Link
                    href={`/orcamentos?cliente=${cliente.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-3.5 py-2 text-[12px] font-semibold text-zinc-300 hover:text-white"
                  >
                    Ver orçamentos
                  </Link>
                </div>
              </section>

              <section className="space-y-2">
                <SectionTitle>Contratos</SectionTitle>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/contratos?novo=1&cliente=${cliente.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-3.5 py-2 text-[12px] font-semibold text-zinc-300 hover:text-white"
                  >
                    <FileSignature className="h-3.5 w-3.5" />
                    Novo contrato
                  </Link>
                  <Link
                    href={`/contratos?cliente=${cliente.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-3.5 py-2 text-[12px] font-semibold text-zinc-300 hover:text-white"
                  >
                    Ver contratos
                  </Link>
                </div>
              </section>

              <section className="space-y-2">
                <SectionTitle>Origem</SectionTitle>
                {lead ? (
                  <Link
                    href={`/leads?lead=${lead.id}`}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-zinc-300 hover:text-volt"
                  >
                    Lead “{lead.companyName}”
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <p className="text-[12.5px] text-zinc-600">Cadastrado direto, sem lead de origem.</p>
                )}
                <p className="text-[11.5px] text-zinc-600">
                  Cliente desde {new Date(cliente.createdAt).toLocaleDateString("pt-BR")}
                </p>
              </section>
            </>
          ) : (
            <p className="text-[13px] text-zinc-500">Cliente não encontrado.</p>
          )}
        </div>
      </motion.aside>
    </>
  );
  return inline ? conteudo : <Portal>{conteudo}</Portal>;
}
