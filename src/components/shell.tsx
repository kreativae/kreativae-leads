"use client";

/* Kreativ.ae - Digital Agency — Shell v2: 8 destinos, barra superior com
   caminho, ⌘K e "Criar", abas das seções agrupadas. */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Crosshair,
  FilePlus2,
  FileSignature,
  ReceiptText,
  FileText,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  SquareKanban,
  UserPlus,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "./theme";
import { LogoKreativ } from "./logo";
import { Kbd, OverlayProvider, Portal } from "./ui/overlay";

const AUTH_PATHS = ["/login", "/registrar"];
/** Páginas de documento sem menu: as que o cliente abre (orçamento, contrato) e a fatura
 *  para baixar (esta continua exigindo login — o middleware não a lista como pública). */
const PUBLIC_PAGE_PREFIXES = ["/p/", "/c/", "/fatura/"];
function paginaPublica(pathname: string): boolean {
  return PUBLIC_PAGE_PREFIXES.some((p) => pathname.startsWith(p));
}

interface Me {
  id: string;
  name: string;
  email: string;
  role: string;
  mustChangePassword: boolean;
}

function useMe(pathname: string) {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    if (AUTH_PATHS.some((p) => pathname.startsWith(p)) || paginaPublica(pathname)) return;
    let alive = true;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = `/login?next=${encodeURIComponent(pathname)}`;
          return;
        }
        const data = (await res.json()) as { user: (Me & { mustChangePassword: boolean }) | null };
        if (!alive) return;
        setMe(data.user);
        if (data.user?.mustChangePassword && !pathname.startsWith("/conta")) {
          window.location.href = "/conta?forcar=1";
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname]);
  return me;
}

async function doLogout() {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/login";
}

function UserBlock({ me }: { me: Me | null }) {
  if (!me) return null;
  return (
    <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5">
      <Link href="/conta" className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white font-display text-[15px] font-semibold text-volt [html.light_&]:text-[#d1f64b]">
          {me.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-zinc-100">{me.name}</div>
          <div className="truncate text-[11.5px] text-zinc-500">{me.role === "owner" ? "Dono" : "Equipe"}</div>
        </div>
      </Link>
      <button
        type="button"
        onClick={doLogout}
        aria-label="Sair da conta"
        title="Sair da conta"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-400/10 hover:text-rose-300"
      >
        <LogOut className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

type NavItem = { href: string; label: string; icon: LucideIcon; match: string[] };

/** 13 páginas viraram 8 destinos; as páginas irmãs viram abas da seção. */
const NAV: NavItem[] = [
  { href: "/", label: "Início", icon: Home, match: ["/"] },
  { href: "/buscar", label: "Prospectar", icon: Crosshair, match: ["/buscar", "/buscador", "/comandos", "/ia", "/pesquisas"] },
  { href: "/leads", label: "Pipeline", icon: SquareKanban, match: ["/leads", "/crm"] },
  { href: "/clientes", label: "Clientes", icon: Briefcase, match: ["/clientes"] },
  { href: "/orcamentos", label: "Propostas", icon: FileText, match: ["/orcamentos", "/contratos", "/faturas"] },
  { href: "/agenda", label: "Agenda", icon: CalendarDays, match: ["/agenda"] },
  { href: "/conversas", label: "Conversas", icon: MessageSquare, match: ["/conversas"] },
];
const AJUSTES: NavItem = { href: "/configuracoes", label: "Ajustes", icon: Settings2, match: ["/configuracoes", "/conta"] };

type Aba = { href: string; label: string; exact?: boolean };
const ABAS: Record<string, Aba[]> = {
  Prospectar: [
    { href: "/buscar", label: "Nova busca" },
    { href: "/buscador", label: "Buscador" },
    { href: "/comandos", label: "Comandos" },
    { href: "/ia", label: "IA" },
    { href: "/pesquisas", label: "Histórico" },
  ],
  Pipeline: [
    { href: "/leads", label: "Lista" },
    { href: "/crm", label: "Quadro" },
  ],
  Propostas: [
    { href: "/orcamentos", label: "Orçamentos" },
    { href: "/contratos", label: "Contratos" },
    { href: "/faturas", label: "Faturas" },
  ],
  Ajustes: [
    { href: "/configuracoes", label: "Geral", exact: true },
    { href: "/configuracoes/logs", label: "Registros" },
    { href: "/conta", label: "Minha conta" },
  ],
};

function casa(prefixo: string, pathname: string, exato = false): boolean {
  if (prefixo === "/" || exato) return pathname === prefixo;
  return pathname === prefixo || pathname.startsWith(prefixo + "/");
}
function secaoAtual(pathname: string): NavItem | null {
  return [...NAV, AJUSTES].find((n) => n.match.some((m) => casa(m, pathname))) ?? null;
}
function abaAtual(secao: NavItem | null, pathname: string): Aba | null {
  const abas = secao ? ABAS[secao.label] : undefined;
  if (!abas) return null;
  // A aba mais específica ganha (Registros antes de Geral).
  return [...abas].sort((a, b) => b.href.length - a.href.length).find((a) => casa(a.href, pathname, a.exact)) ?? null;
}

const CRIAR: { href: string; label: string; desc: string; icon: LucideIcon }[] = [
  { href: "/leads?novo=1", label: "Lead", desc: "Cadastrar uma empresa", icon: UserPlus },
  { href: "/agenda?novo=1", label: "Compromisso", desc: "Ligação, reunião, entrega", icon: CalendarPlus },
  { href: "/orcamentos/novo", label: "Orçamento", desc: "Proposta com itens e valores", icon: FilePlus2 },
  { href: "/contratos?novo=1", label: "Contrato", desc: "A partir de uma proposta", icon: FileSignature },
  { href: "/faturas?novo=1", label: "Fatura", desc: "Original e Cópia em PDF", icon: ReceiptText },
  { href: "/buscar", label: "Busca de leads", desc: "Encontrar empresas no mapa", icon: Crosshair },
];

function semAcento(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

type Resultado = { key: string; tipo: "Ações" | "Leads" | "Clientes" | "Propostas" | "Ir para"; label: string; sub?: string; href: string; icon: LucideIcon };
const FILTROS = ["Tudo", "Leads", "Clientes", "Propostas", "Ações"] as const;

/** ⌘K: ir, achar e fazer. Busca leads, clientes e propostas de verdade. */
function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>("Tudo");
  const [remotos, setRemotos] = useState<Resultado[]>([]);
  const [buscando, setBuscando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setSel(0);
    setFiltro("Tudo");
    setRemotos([]);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const soAcoes = q.startsWith(">");
  const termo = semAcento(soAcoes ? q.slice(1) : q);

  useEffect(() => {
    if (!open || soAcoes || termo.length < 2) {
      setRemotos([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBuscando(true);
      const qs = encodeURIComponent(termo);
      const pegar = (url: string) => fetch(url, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      const [l, c, o] = await Promise.all([
        pegar(`/api/leads?q=${qs}&limit=6`),
        pegar(`/api/clients?q=${qs}`),
        pegar(`/api/quotes?q=${qs}`),
      ]);
      if (ctrl.signal.aborted) return;
      const lista: Resultado[] = [];
      for (const x of ((l as { leads?: { id: string; companyName: string; city?: string | null; segment?: string | null }[] }).leads ?? []).slice(0, 6))
        lista.push({ key: "l" + x.id, tipo: "Leads", label: x.companyName, sub: [x.segment, x.city].filter(Boolean).join(" · "), href: `/leads?lead=${x.id}`, icon: Users });
      for (const x of ((c as { clients?: { id: string; name: string; city?: string | null }[] }).clients ?? []).slice(0, 4))
        lista.push({ key: "c" + x.id, tipo: "Clientes", label: x.name, sub: x.city ?? undefined, href: `/clientes?cliente=${x.id}`, icon: Briefcase });
      for (const x of ((o as { quotes?: { id: string; number: number; code?: string | null; title: string; clientName: string }[] }).quotes ?? []).slice(0, 4))
        lista.push({ key: "o" + x.id, tipo: "Propostas", label: `${x.code ? `#${x.code}` : `ORC-${String(x.number).padStart(4, "0")}`} · ${x.title}`, sub: x.clientName, href: `/orcamentos/${x.id}`, icon: FileText });
      setRemotos(lista);
      setBuscando(false);
    }, 180);
    return () => {
      ctrl.abort();
      clearTimeout(t);
      setBuscando(false);
    };
  }, [open, termo, soAcoes]);

  const locais = useMemo<Resultado[]>(
    () => [
      ...CRIAR.map((c) => ({ key: "a" + c.href, tipo: "Ações" as const, label: `Criar ${c.label.toLowerCase()}`, sub: c.desc, href: c.href, icon: Plus })),
      ...[...NAV, AJUSTES].flatMap((n) => {
        const abas = ABAS[n.label];
        return abas
          ? abas.map((a) => ({ key: "g" + a.href, tipo: "Ir para" as const, label: `${n.label} · ${a.label}`, href: a.href, icon: n.icon }))
          : [{ key: "g" + n.href, tipo: "Ir para" as const, label: n.label, href: n.href, icon: n.icon }];
      }),
    ],
    [],
  );

  const itens = useMemo(() => {
    const loc = termo ? locais.filter((a) => semAcento(`${a.label} ${a.sub ?? ""}`).includes(termo)) : locais;
    let todos = soAcoes ? loc.filter((x) => x.tipo === "Ações") : [...loc.filter((x) => x.tipo === "Ações"), ...remotos, ...loc.filter((x) => x.tipo === "Ir para")];
    if (filtro !== "Tudo") todos = todos.filter((x) => x.tipo === filtro);
    return todos;
  }, [termo, locais, remotos, soAcoes, filtro]);

  useEffect(() => setSel(0), [itens.length, filtro]);
  useEffect(() => {
    listaRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  function ir(href: string) {
    onClose();
    router.push(href);
  }

  let ultimoTipo = "";
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[75] flex items-start justify-center bg-[var(--scrim)] px-3 pt-[9vh] backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Buscar e comandar"
              data-kr-overlay
              initial={{ opacity: 0, y: -8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.985 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[660px] overflow-hidden rounded-[18px] bg-panel shadow-[var(--shadow-float)]"
            >
              <div className="flex items-center gap-3 border-b border-white/[0.07] px-[18px]">
                <Search className="h-[18px] w-[18px] shrink-0 text-zinc-100" strokeWidth={2} />
                <input
                  ref={inputRef}
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setSel((v) => Math.min(v + 1, itens.length - 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setSel((v) => Math.max(v - 1, 0));
                    } else if (e.key === "Enter" && itens[sel]) {
                      e.preventDefault();
                      ir(itens[sel].href);
                    } else if (e.key === "Escape") {
                      e.stopPropagation();
                      onClose();
                    } else if (e.key === "Tab") {
                      e.preventDefault();
                      const n = FILTROS.indexOf(filtro);
                      setFiltro(FILTROS[(n + (e.shiftKey ? FILTROS.length - 1 : 1)) % FILTROS.length]);
                    }
                  }}
                  placeholder="Buscar lead, cliente, proposta ou ação…"
                  aria-label="Buscar"
                  className="h-[58px] flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-zinc-600"
                />
                <Kbd>Esc</Kbd>
              </div>
              <div className="flex gap-1.5 overflow-x-auto border-b border-white/[0.07] px-3.5 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {FILTROS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFiltro(f)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] ${
                      filtro === f ? "bg-white font-semibold text-ink" : "border border-white/[0.1] text-zinc-400 hover:text-white"
                    }`}
                  >
                    {f}
                  </button>
                ))}
                {buscando && <span className="ml-auto self-center text-[11.5px] text-zinc-500">buscando…</span>}
              </div>
              <ul ref={listaRef} className="max-h-[min(420px,55vh)] overflow-y-auto py-1.5">
                {itens.length === 0 && (
                  <li className="px-4 py-8 text-center text-[13px] text-zinc-500">
                    {termo.length >= 2 && buscando ? "Procurando…" : "Nada encontrado."}
                  </li>
                )}
                {itens.map((a, i) => {
                  const titulo = a.tipo !== ultimoTipo ? a.tipo : null;
                  ultimoTipo = a.tipo;
                  const on = i === sel;
                  return (
                    <li key={a.key}>
                      {titulo && (
                        <div className="px-4 pb-1 pt-2.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-zinc-500">{titulo}</div>
                      )}
                      <button
                        type="button"
                        data-i={i}
                        onMouseMove={() => setSel(i)}
                        onClick={() => ir(a.href)}
                        className={`mx-1.5 flex w-[calc(100%-12px)] items-center gap-3 rounded-[10px] px-2.5 py-2 text-left ${on ? "bg-volt/[0.14]" : ""}`}
                      >
                        <span
                          className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg ${
                            on ? "bg-white text-[#d1f64b] [html:not(.light)_&]:text-ink" : "bg-raised text-zinc-400"
                          }`}
                        >
                          <a.icon className="h-[15px] w-[15px]" strokeWidth={1.9} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[14px] ${on ? "font-semibold text-white" : "font-medium text-zinc-200"}`}>{a.label}</span>
                          {a.sub && <span className="block truncate text-[12px] text-zinc-500">{a.sub}</span>}
                        </span>
                        {on && <Kbd>↵</Kbd>}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden gap-4 border-t border-white/[0.07] bg-sheet px-[18px] py-2.5 text-[12px] text-zinc-500 sm:flex">
                <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> navegar</span>
                <span><Kbd>↵</Kbd> abrir</span>
                <span><Kbd>Tab</Kbd> filtrar tipo</span>
                <span className="ml-auto">
                  Digite <b className="text-zinc-100">&gt;</b> para só ações
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/** Botão "Criar" com o menu de tudo que dá para criar. */
function CriarMenu({ compacto = false }: { compacto?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => setAberto(false), [pathname]);
  useEffect(() => {
    if (!aberto) return;
    function fora(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setAberto(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        className={compacto ? "flex h-9 w-9 items-center justify-center rounded-[10px] bg-white text-ink" : "kr-btn kr-btn-ink h-9 px-3.5"}
        aria-label="Criar"
      >
        <Plus className="h-4 w-4" strokeWidth={2.4} />
        {!compacto && (
          <>
            Criar
            <ChevronDown className={`h-3.5 w-3.5 opacity-60 transition-transform ${aberto ? "rotate-180" : ""}`} />
          </>
        )}
      </button>
      <AnimatePresence>
        {aberto && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 top-[calc(100%+8px)] z-50 w-[260px] origin-top-right overflow-hidden rounded-[14px] bg-panel p-1.5 shadow-[var(--shadow-float)]"
          >
            {CRIAR.map((c) => (
              <Link
                key={c.href}
                href={c.href}
                role="menuitem"
                onClick={() => setAberto(false)}
                className="flex items-center gap-3 rounded-[10px] px-2.5 py-2 hover:bg-raised"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-zinc-300">
                  <c.icon className="h-4 w-4" strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-white">{c.label}</span>
                  <span className="block text-[11.5px] text-zinc-500">{c.desc}</span>
                </span>
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function useMinuto(): number | null {
  const [m, setM] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setM(Math.floor(Date.now() / 60_000));
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);
  return m;
}

/** Relógios de Brasília e Lisboa, discretos, na barra superior. */
function Relogios() {
  const m = useMinuto();
  if (m === null) return null;
  const h = (zona: string) =>
    new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: zona }).format(new Date(m * 60_000));
  return (
    <div className="hidden items-center gap-3 font-mono text-[11.5px] text-zinc-500 xl:flex" aria-label="Relógios">
      <span>
        BSB <span className="text-zinc-200">{h("America/Sao_Paulo")}</span>
      </span>
      <span>
        LIS <span className="text-zinc-200">{h("Europe/Lisbon")}</span>
      </span>
    </div>
  );
}

function NavLink({ item, ativo, badge }: { item: NavItem; ativo: boolean; badge?: number }) {
  return (
    <Link
      href={item.href}
      aria-current={ativo ? "page" : undefined}
      className={`group relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14px] ${
        ativo ? "font-semibold text-white" : "font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
      }`}
    >
      {ativo && (
        <motion.span
          layoutId="nav-pill"
          className="absolute inset-0 rounded-[10px] bg-panel shadow-[0_1px_2px_rgb(15_16_12/0.08),inset_0_0_0_1px_color-mix(in_oklab,var(--color-white)_9%,transparent)]"
          transition={{ type: "spring", stiffness: 460, damping: 36 }}
        />
      )}
      <item.icon className={`relative h-[17px] w-[17px] shrink-0 ${ativo ? "text-white" : "text-zinc-500 group-hover:text-zinc-300"}`} strokeWidth={1.8} />
      <span className="relative truncate">{item.label}</span>
      {ativo && <span className="relative ml-auto h-1.5 w-1.5 rounded-full bg-[#d1f64b] ring-1 ring-[#0f100c]/20" aria-hidden />}
      {!!badge && (
        <span
          className={`relative ${ativo ? "ml-2" : "ml-auto"} flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#d1f64b] px-1.5 font-mono text-[10.5px] font-medium tabular-nums text-[#0f100c]`}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
}

/** Abas das seções que juntam várias páginas (Prospectar, Pipeline, Propostas, Ajustes). */
function SectionTabs({ secao, pathname }: { secao: NavItem | null; pathname: string }) {
  const abas = secao ? ABAS[secao.label] : undefined;
  const atual = abaAtual(secao, pathname);
  if (!abas || !atual) return null;
  return (
    <nav aria-label={`Seções de ${secao!.label}`} className="-mx-1 mb-5 flex gap-1 overflow-x-auto border-b border-white/[0.08] px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {abas.map((a) => {
        const on = a.href === atual.href;
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={on ? "page" : undefined}
            className={`relative shrink-0 px-2.5 pb-2.5 pt-1 text-[14px] ${on ? "font-semibold text-white" : "text-zinc-500 hover:text-zinc-200"}`}
          >
            {a.label}
            {on && (
              <motion.span
                layoutId={`aba-${secao!.label}`}
                className="absolute inset-x-1.5 -bottom-px h-[2px] rounded-full bg-white"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function useConversationsState(ativo: boolean) {
  const [unread, setUnread] = useState(0);
  // Comeca ligado: se comecasse desligado, "Conversas" piscaria entrando no
  // menu a cada carregamento de pagina.
  const [waEnabled, setWaEnabled] = useState(true);
  useEffect(() => {
    if (!ativo) return;
    let alive = true;
    async function load() {
      try {
        const res = await fetch("/api/conversations?summary=1");
        if (!res.ok) return;
        const data = (await res.json()) as {
          unread?: number;
          wa_enabled?: boolean;
        };
        if (!alive) return;
        if (typeof data.unread === "number") setUnread(data.unread);
        if (typeof data.wa_enabled === "boolean") setWaEnabled(data.wa_enabled);
      } catch {
        /* offline */
      }
    }
    load();
    const t = setInterval(load, 15_000);
    const onRead = () => load();
    window.addEventListener("kreatae:conversations-read", onRead);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("kreatae:conversations-read", onRead);
    };
  }, [ativo]);
  return { unread, waEnabled };
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const publica = paginaPublica(pathname);
  const { unread, waEnabled } = useConversationsState(!publica);
  const me = useMe(pathname);
  const [menuAberto, setMenuAberto] = useState(false);
  const [paletaAberta, setPaletaAberta] = useState(false);

  useEffect(() => setMenuAberto(false), [pathname]);

  // ⌘K / Ctrl+K abre a paleta de comandos em qualquer página interna.
  useEffect(() => {
    if (publica) return;
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletaAberta((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [publica]);

  // Omnichannel desligado em Configurações some do menu.
  const nav = useMemo(() => (waEnabled ? NAV : NAV.filter((i) => i.href !== "/conversas")), [waEnabled]);

  if (AUTH_PATHS.some((p) => pathname.startsWith(p)) || publica) {
    return <OverlayProvider>{children}</OverlayProvider>;
  }

  const forceBanner = me?.mustChangePassword;
  const secao = secaoAtual(pathname);
  const aba = abaAtual(secao, pathname);
  const ativo = (n: NavItem) => secao?.href === n.href;
  const barraCelular = [NAV[0], NAV[2], null, NAV[5], NAV[6]];

  return (
    <OverlayProvider>
      <div className="min-h-screen">
        <CommandPalette open={paletaAberta} onClose={() => setPaletaAberta(false)} />

        {/* Barra lateral (computador) */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-white/[0.08] bg-sheet lg:flex">
          <div className="px-4 pb-5 pt-[22px]">
            <Link href="/" className="flex items-center gap-2.5 px-1.5" aria-label="kreativ.ae — início">
              <LogoKreativ className="h-[20px] w-auto text-white" />
              <span className="ml-auto rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">OS</span>
            </Link>
          </div>
          <nav aria-label="Menu principal" className="flex-1 space-y-0.5 overflow-y-auto px-3">
            {nav.map((item) => (
              <NavLink key={item.href} item={item} ativo={ativo(item)} badge={item.href === "/conversas" ? unread : 0} />
            ))}
          </nav>
          <div className="space-y-1 border-t border-white/[0.08] px-3 py-3">
            <NavLink item={AJUSTES} ativo={ativo(AJUSTES)} />
            <ThemeToggle />
            <UserBlock me={me} />
          </div>
        </aside>

        {/* Topo (celular) */}
        <header className="app-header-mobile fixed inset-x-0 top-0 z-40 flex items-center gap-2 border-b border-white/[0.08] bg-ink/90 px-4 backdrop-blur-xl lg:hidden">
          <Link href="/" aria-label="Início" className="shrink-0">
            <LogoKreativ markOnly className="h-7 w-auto text-white" />
          </Link>
          <div className="min-w-0 flex-1 truncate pl-1 text-[14px] font-semibold text-white">
            {secao?.label ?? "kreativ.ae"}
            {aba && <span className="font-normal text-zinc-500"> · {aba.label}</span>}
          </div>
          <button
            type="button"
            onClick={() => setPaletaAberta(true)}
            aria-label="Buscar"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/[0.1] bg-panel text-zinc-300"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMenuAberto((v) => !v)}
            aria-expanded={menuAberto}
            aria-label="Menu"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/[0.1] bg-panel text-zinc-300"
          >
            <Menu className="h-4 w-4" />
          </button>
        </header>

        {/* Menu completo no celular: folha que sobe de baixo. */}
        <Portal>
          <AnimatePresence>
            {menuAberto && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setMenuAberto(false)}
                  className="fixed inset-0 z-[60] bg-[var(--scrim)] lg:hidden"
                />
                <motion.div
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", stiffness: 420, damping: 40 }}
                  className="fixed inset-x-0 bottom-0 z-[61] max-h-[88dvh] overflow-y-auto rounded-t-[24px] bg-sheet px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2.5 lg:hidden"
                >
                  <div className="mx-auto mb-3 h-[5px] w-10 rounded-full bg-white/20" />
                  <div className="space-y-0.5">
                    {[...nav, AJUSTES].map((item) => (
                      <NavLink key={item.href} item={item} ativo={ativo(item)} badge={item.href === "/conversas" ? unread : 0} />
                    ))}
                  </div>
                  <div className="mt-3 space-y-1 border-t border-white/[0.08] pt-3">
                    <ThemeToggle />
                    <UserBlock me={me} />
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </Portal>

        {/* Barra de baixo (celular) com o "+" no centro. */}
        <nav
          aria-label="Atalhos"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[0.08] bg-ink/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl lg:hidden"
        >
          {barraCelular.map((item, i) =>
            item ? (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] ${ativo(item) ? "font-semibold text-white" : "text-zinc-500"}`}
              >
                <item.icon className="h-[21px] w-[21px]" strokeWidth={ativo(item) ? 2.1 : 1.7} />
                {item.label}
                {item.href === "/conversas" && unread > 0 && (
                  <span className="absolute right-[22%] top-0.5 h-2 w-2 rounded-full bg-[#d1f64b] ring-2 ring-ink" />
                )}
              </Link>
            ) : (
              <div key={i} className="flex items-start justify-center">
                <BotaoCriarCelular />
              </div>
            ),
          )}
        </nav>

        <div className="app-content-offset relative pb-20 lg:pb-0 lg:pl-[232px]">
          {/* Topo (computador): caminho, busca, relógios e Criar. */}
          <div className="sticky top-0 z-40 hidden h-16 items-center gap-4 border-b border-white/[0.08] bg-ink/85 px-8 backdrop-blur-xl lg:flex">
            <div className="flex min-w-0 items-center text-[13.5px] text-zinc-500">
              <span className={aba ? "" : "font-semibold text-white"}>{secao?.label ?? "kreativ.ae"}</span>
              {aba && (
                <>
                  <span className="mx-2 text-zinc-700">/</span>
                  <span className="font-semibold text-white">{aba.label}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPaletaAberta(true)}
              className="ml-auto flex h-9 w-full max-w-[340px] items-center gap-2.5 rounded-[10px] border border-white/[0.1] bg-panel px-3 text-[13px] text-zinc-500 hover:border-white/20 hover:text-zinc-300"
            >
              <Search className="h-[15px] w-[15px]" strokeWidth={1.9} />
              Buscar lead, cliente, proposta…
              <span className="ml-auto">
                <Kbd>⌘K</Kbd>
              </span>
            </button>
            <Relogios />
            <CriarMenu />
          </div>
          {forceBanner && (
            <div className="flex items-center gap-2.5 border-b border-amber-300/25 bg-amber-300/[0.08] px-4 py-2.5 text-[12.5px] text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
              Defina uma nova senha em Conta para continuar usando o sistema.
            </div>
          )}
          <main className="mx-auto w-full max-w-[2200px] px-4 pb-16 pt-5 md:px-6 md:pt-7 xl:px-9">
            <SectionTabs secao={secao} pathname={pathname} />
            {/* Sem filter na troca de página: um filter prende modais "fixed". */}
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="page-rise"
            >
              {children}
            </motion.div>
          </main>
        </div>
      </div>
    </OverlayProvider>
  );
}

/** "+" central da barra do celular: abre a folha com tudo que dá para criar. */
function BotaoCriarCelular() {
  const [aberto, setAberto] = useState(false);
  const pathname = usePathname();
  useEffect(() => setAberto(false), [pathname]);
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Criar"
        className="-mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#d1f64b] text-[#0f100c] shadow-[0_10px_24px_-8px_rgb(15_16_12/0.5)]"
      >
        <Plus className="h-6 w-6" strokeWidth={2.4} />
      </button>
      <Portal>
        <AnimatePresence>
          {aberto && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setAberto(false)}
                className="fixed inset-0 z-[60] bg-[var(--scrim)]"
              />
              <motion.div
                role="menu"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", stiffness: 420, damping: 40 }}
                className="fixed inset-x-0 bottom-0 z-[61] rounded-t-[24px] bg-sheet px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2.5"
              >
                <div className="mx-auto mb-3 h-[5px] w-10 rounded-full bg-white/20" />
                <h2 className="mb-2 px-1 font-display text-[23px] font-semibold leading-none text-white">Criar</h2>
                {CRIAR.map((c) => (
                  <Link key={c.href} href={c.href} role="menuitem" className="flex min-h-[52px] items-center gap-3 rounded-xl px-1">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-panel text-zinc-200 ring-1 ring-white/[0.08]">
                      <c.icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-white">{c.label}</span>
                      <span className="block text-[12.5px] text-zinc-500">{c.desc}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-zinc-600" />
                  </Link>
                ))}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </Portal>
    </>
  );
}
