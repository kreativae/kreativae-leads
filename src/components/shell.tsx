"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, Reorder } from "framer-motion";
import {
  Briefcase,
  FileSignature,
  FileText,
  CalendarDays,
  Crosshair,
  History,
  LogOut,
  MessageSquare,
  Plus,
  Radar,
  Search,
  Settings2,
  Sparkles,
  Terminal,
  SquareKanban,
  ShieldAlert,
  UserRound,
  Users,
} from "lucide-react";
import { ThemeToggle } from "./theme";
import { WorldClock } from "./world-clock";
import { LogoKreativ } from "./logo";

const AUTH_PATHS = ["/login", "/registrar"];
/** Páginas abertas por quem está de fora (cliente vendo orçamento): sem menu nem chamadas internas. */
const PUBLIC_PAGE_PREFIXES = ["/p/", "/c/"];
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
    <div className="group flex items-center gap-2.5 rounded-xl px-1.5 py-1.5">
      <Link href="/conta" className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-volt font-display text-[13px] font-bold text-onvolt">
          {me.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-zinc-100">{me.name}</div>
          <div className="flex items-center gap-1.5 truncate text-[11.5px] text-zinc-500">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
            Sistema online
          </div>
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

type NavItem = { href: string; label: string; icon: typeof Radar };

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Prospecção",
    items: [
      { href: "/", label: "Radar", icon: Radar },
      { href: "/buscar", label: "Nova busca", icon: Crosshair },
      { href: "/buscador", label: "Buscador", icon: Search },
      { href: "/comandos", label: "Comandos", icon: Terminal },
      { href: "/ia", label: "IA", icon: Sparkles },
    ],
  },
  {
    label: "Comercial",
    items: [
      { href: "/leads", label: "Leads", icon: Users },
      { href: "/crm", label: "CRM", icon: SquareKanban },
      { href: "/clientes", label: "Clientes", icon: Briefcase },
      { href: "/orcamentos", label: "Orçamentos", icon: FileText },
      { href: "/contratos", label: "Contratos", icon: FileSignature },
    ],
  },
  {
    label: "Operação",
    items: [
      { href: "/agenda", label: "Agenda", icon: CalendarDays },
      { href: "/conversas", label: "Conversas", icon: MessageSquare },
    ],
  },
  {
    label: "Sistema",
    items: [{ href: "/pesquisas", label: "Pesquisas", icon: History }],
  },
];

const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

const EXTRA_PAGES: { href: string; label: string; group: string }[] = [
  { href: "/configuracoes", label: "Configurações", group: "Sistema" },
  { href: "/conta", label: "Conta", group: "Sistema" },
];

/** Grupo e nome da página atual, para o caminho no topo. */
function paginaAtual(pathname: string): { group: string; label: string } | null {
  for (const g of NAV_GROUPS) {
    for (const i of g.items) {
      if (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)) {
        return { group: g.label, label: i.label };
      }
    }
  }
  const extra = EXTRA_PAGES.find((e) => pathname.startsWith(e.href));
  return extra ? { group: extra.group, label: extra.label } : null;
}

function itemAtivo(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

async function lerOrdemNavSalva(): Promise<string[] | null> {
  try {
    const res = await fetch("/api/settings/nav-order");
    const data = (await res.json()) as { ok: boolean; order?: string[] | null };
    return data.ok ? (data.order ?? null) : null;
  } catch {
    return null;
  }
}

/** Aplica a ordem salva aos itens ainda existentes; o que não estava salvo (item novo, ou reapareceu) vai pro fim, na ordem padrão. */
function ordenarNav(itens: NavItem[], ordemSalva: string[] | null): NavItem[] {
  if (!ordemSalva) return itens;
  const porHref = new Map(itens.map((i) => [i.href, i]));
  const ordenados = ordemSalva.map((h) => porHref.get(h)).filter((i): i is NavItem => !!i);
  const faltando = itens.filter((i) => !ordemSalva.includes(i.href));
  return [...ordenados, ...faltando];
}

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2" aria-label="kreativ.ae — início">
      {/* text-white = claro no escuro e tinta no claro: a mesma marca serve aos dois. */}
      <LogoKreativ className="h-[21px] w-auto text-white" />
      <span className="ml-auto rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
        OS
      </span>
    </Link>
  );
}

/** Paleta de comandos (⌘K): vai para qualquer página ou atalho digitando. */
function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const acoes = useMemo(
    () => [
      ...NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label, group: g.label, icon: i.icon }))),
      { href: "/configuracoes", label: "Configurações", group: "Sistema", icon: Settings2 },
      { href: "/conta", label: "Minha conta", group: "Sistema", icon: UserRound },
      { href: "/contratos?novo=1", label: "Novo contrato", group: "Atalhos", icon: Plus },
      { href: "/agenda?novo=1", label: "Novo compromisso", group: "Atalhos", icon: Plus },
      { href: "/buscar", label: "Iniciar nova busca", group: "Atalhos", icon: Plus },
    ],
    [],
  );
  const termo = q
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const filtradas = termo
    ? acoes.filter((a) =>
        `${a.label} ${a.group}`
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .includes(termo),
      )
    : acoes;

  function ir(href: string) {
    onClose();
    router.push(href);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-start justify-center bg-black/50 px-4 pt-[14vh] backdrop-blur-sm"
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
            aria-label="Buscar ou comandar"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 520, damping: 38 }}
            onAnimationStart={() => inputRef.current?.focus()}
            className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-white/[0.08] bg-panel shadow-[0_40px_120px_-30px_rgba(0,0,0,0.7)]"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.06] px-4">
              <Search className="h-4 w-4 shrink-0 text-zinc-500" />
              <input
                ref={inputRef}
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSel((v) => Math.min(v + 1, filtradas.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSel((v) => Math.max(v - 1, 0));
                  } else if (e.key === "Enter" && filtradas[sel]) {
                    ir(filtradas[sel].href);
                  } else if (e.key === "Escape") {
                    onClose();
                  }
                }}
                placeholder="Ir para página ou ação…"
                aria-label="Ir para página ou ação"
                className="h-14 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-zinc-600"
              />
              <kbd className="rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-500">esc</kbd>
            </div>
            <ul className="max-h-[360px] overflow-y-auto p-2">
              {filtradas.length === 0 && (
                <li className="px-3 py-6 text-center text-[13px] text-zinc-500">Nada encontrado.</li>
              )}
              {filtradas.map((a, i) => (
                <li key={a.href + a.label}>
                  <button
                    type="button"
                    onMouseEnter={() => setSel(i)}
                    onClick={() => ir(a.href)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] ${
                      i === sel ? "bg-white/[0.06] text-white" : "text-zinc-300"
                    }`}
                  >
                    <a.icon className={`h-4 w-4 shrink-0 ${i === sel ? "text-volt" : "text-zinc-500"}`} strokeWidth={1.8} />
                    <span className="flex-1">{a.label}</span>
                    <span className="text-[11.5px] text-zinc-500">{a.group}</span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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

  // Ordem compartilhada entre aparelhos: vem do banco, não do localStorage.
  const [ordemSalva, setOrdemSalva] = useState<string[] | null>(null);
  useEffect(() => {
    if (publica) return;
    lerOrdemNavSalva().then(setOrdemSalva);
  }, [publica]);

  // Omnichannel desligado em Configurações some do menu.
  const grupos = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        label: g.label,
        items: ordenarNav(
          waEnabled ? g.items : g.items.filter((i) => i.href !== "/conversas"),
          ordemSalva,
        ),
      })).filter((g) => g.items.length > 0),
    [waEnabled, ordemSalva],
  );
  const navItemsOrdenados = useMemo(() => grupos.flatMap((g) => g.items), [grupos]);

  // Segura e arrasta para reordenar dentro do grupo. Grava no banco só
  // depois de um instante parado, para não disparar um PUT por posição.
  const salvarOrdemTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function aoReordenar(grupo: string, novaOrdem: NavItem[]) {
    const hrefs = grupos.flatMap((g) => (g.label === grupo ? novaOrdem : g.items)).map((i) => i.href);
    setOrdemSalva(hrefs);
    if (salvarOrdemTimer.current) clearTimeout(salvarOrdemTimer.current);
    salvarOrdemTimer.current = setTimeout(() => {
      fetch("/api/settings/nav-order", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: hrefs }),
      }).catch(() => {
        /* falhou salvar — a ordem local já mudou, só não persiste dessa vez */
      });
    }, 500);
  }

  if (AUTH_PATHS.some((p) => pathname.startsWith(p)) || publica) {
    return <>{children}</>;
  }

  const forceBanner = me?.mustChangePassword;
  const atual = paginaAtual(pathname);
  const configAtiva = pathname.startsWith("/configuracoes");

  return (
    <div className="min-h-screen">
      <CommandPalette open={paletaAberta} onClose={() => setPaletaAberta(false)} />

      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-white/[0.06] bg-ink lg:flex">
        <div className="px-3.5 pb-4 pt-5">
          <Wordmark />
          <button
            type="button"
            onClick={() => setPaletaAberta(true)}
            className="mt-5 flex h-10 w-full items-center gap-2.5 rounded-[10px] border border-white/[0.08] bg-panel px-3 text-[13px] text-zinc-500 hover:border-white/[0.14] hover:text-zinc-300"
          >
            <Search className="h-[15px] w-[15px]" strokeWidth={1.8} />
            Buscar ou comandar
            <kbd className="ml-auto font-mono text-[11px] text-zinc-500">⌘K</kbd>
          </button>
        </div>

        <nav aria-label="Menu principal" className="flex-1 space-y-4 overflow-y-auto px-3.5 pb-4">
          {grupos.map((g) => (
            <div key={g.label}>
              <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                {g.label}
              </div>
              <Reorder.Group
                as="div"
                axis="y"
                values={g.items}
                onReorder={(nova) => aoReordenar(g.label, nova)}
                className="space-y-0.5"
              >
                {g.items.map((item) => {
                  const active = itemAtivo(item.href, pathname);
                  const showBadge = item.href === "/conversas" && unread > 0;
                  return (
                    <Reorder.Item
                      key={item.href}
                      value={item}
                      as="div"
                      style={{ touchAction: "none" }}
                      whileDrag={{
                        scale: 1.03,
                        zIndex: 10,
                        backgroundColor: "var(--color-panel)",
                        boxShadow: "0 10px 28px rgba(0,0,0,0.35)",
                        cursor: "grabbing",
                      }}
                      className={`group relative flex cursor-grab items-center rounded-[9px] active:cursor-grabbing ${
                        active ? "text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-pill"
                          className="absolute inset-0 rounded-[9px] bg-volt/[0.08] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-volt)_22%,transparent)]"
                          transition={{ type: "spring", stiffness: 460, damping: 36 }}
                        />
                      )}
                      <Link
                        href={item.href}
                        draggable={false}
                        onDragStart={(e) => e.preventDefault()}
                        className={`relative flex h-9 min-w-0 flex-1 select-none items-center gap-[11px] px-2.5 text-[13.5px] ${
                          active ? "font-semibold" : "font-medium"
                        }`}
                      >
                        <item.icon
                          className={`h-4 w-4 shrink-0 transition-colors ${active ? "text-volt" : "text-zinc-500 group-hover:text-zinc-300"}`}
                          strokeWidth={1.7}
                        />
                        <span className="truncate">{item.label}</span>
                        {showBadge && (
                          <span
                            className={`ml-auto flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1.5 font-mono text-[10.5px] tabular-nums ${
                              active ? "bg-volt text-onvolt" : "bg-white/[0.07] text-zinc-300"
                            }`}
                          >
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </Link>
                    </Reorder.Item>
                  );
                })}
              </Reorder.Group>
            </div>
          ))}
          <Link
            href="/configuracoes"
            className={`relative -mt-3.5 flex h-9 items-center gap-[11px] rounded-[9px] px-2.5 text-[13.5px] ${
              configAtiva ? "font-semibold text-white" : "font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
            }`}
          >
            {configAtiva && (
              <motion.span
                layoutId="nav-pill"
                className="absolute inset-0 rounded-[9px] bg-volt/[0.08] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-volt)_22%,transparent)]"
                transition={{ type: "spring", stiffness: 460, damping: 36 }}
              />
            )}
            <Settings2 className={`relative h-4 w-4 ${configAtiva ? "text-volt" : "text-zinc-500"}`} strokeWidth={1.7} />
            <span className="relative">Configurações</span>
          </Link>
        </nav>

        <div className="space-y-2 border-t border-white/[0.06] px-3.5 py-3">
          <div className="rounded-xl border border-white/[0.06] bg-panel px-1 py-1">
            <WorldClock />
          </div>
          <ThemeToggle />
          <UserBlock me={me} />
        </div>
      </aside>

      {/* Mobile top bar */}
      {/* fixed, nao sticky: sticky depende de nenhum ancestral ter overflow,
          e qualquer overflow futuro o quebraria em silencio. */}
      <header className="app-header-mobile fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 border-b border-white/[0.07] bg-ink/90 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/" aria-label="Início" className="shrink-0">
          <LogoKreativ markOnly className="h-7 w-auto text-white" />
        </Link>
        <nav className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
          {navItemsOrdenados.map((item) => {
            const active = itemAtivo(item.href, pathname);
            const showBadge = item.href === "/conversas" && unread > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                className={`relative shrink-0 rounded-lg p-2 ${active ? "bg-volt/10 text-volt" : "text-zinc-500"}`}
              >
                <item.icon className="h-[18px] w-[18px]" />
                {showBadge && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-volt" />}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuAberto((v) => !v)}
            aria-expanded={menuAberto}
            aria-label="Conta e preferências"
            className={`ml-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
              menuAberto ? "bg-volt text-onvolt" : "bg-volt/[0.12] text-volt"
            }`}
          >
            {me ? me.name.slice(0, 1).toUpperCase() : <UserRound className="h-4 w-4" />}
          </button>
        </nav>
      </header>

      {/* Conta, tema e relógios no celular. */}
      <AnimatePresence>
        {menuAberto && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuAberto(false)}
              className="fixed inset-0 z-30 bg-black/50 lg:hidden"
            />
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ type: "spring", stiffness: 480, damping: 38 }}
              className="app-menu-mobile fixed inset-x-0 z-40 space-y-1 border-b border-white/[0.08] bg-ink px-3 pb-4 pt-2 shadow-2xl lg:hidden"
            >
              {me && (
                <Link
                  href="/conta"
                  onClick={() => setMenuAberto(false)}
                  className="group mb-2 flex items-center gap-3 rounded-xl px-3.5 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-bold text-zinc-100">{me.name}</div>
                    <div className="truncate text-[11.5px] text-zinc-500">{me.email}</div>
                  </div>
                  <UserRound className="h-4 w-4 shrink-0 text-zinc-600 group-hover:text-volt" />
                </Link>
              )}
              <Link
                href="/configuracoes"
                onClick={() => setMenuAberto(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium text-zinc-300"
              >
                <Settings2 className="h-4 w-4 text-zinc-600" strokeWidth={2} />
                Configurações
              </Link>
              <ThemeToggle />
              <WorldClock />
              <button
                type="button"
                onClick={doLogout}
                className="mt-1 flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                Sair da conta
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="app-content-offset relative lg:pl-[248px]">
        {/* Topo (desktop): caminho da página e atalhos. */}
        <div className="sticky top-0 z-30 hidden h-[60px] items-center gap-3 border-b border-white/[0.06] bg-ink/80 px-8 backdrop-blur-xl lg:flex">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={atual ? `${atual.group}/${atual.label}` : pathname}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="text-[13px] text-zinc-500"
            >
              {atual ? (
                <>
                  {atual.group}
                  <span className="mx-2 text-zinc-700">/</span>
                  <span className="text-zinc-200">{atual.label}</span>
                </>
              ) : (
                <span className="text-zinc-200">kreativ.ae</span>
              )}
            </motion.div>
          </AnimatePresence>
          <button
            type="button"
            onClick={() => setPaletaAberta(true)}
            className="ml-auto flex h-9 items-center gap-2 rounded-full border border-white/10 px-3.5 text-[12.5px] text-zinc-400 hover:border-white/20 hover:text-zinc-100"
          >
            <Search className="h-3.5 w-3.5" />
            Ir para…
            <kbd className="font-mono text-[10.5px] text-zinc-500">⌘K</kbd>
          </button>
        </div>
        {forceBanner && (
          <div className="flex items-center gap-2.5 border-b border-amber-300/25 bg-amber-300/[0.08] px-4 py-2.5 text-[12.5px] text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
            Defina uma nova senha em Conta para continuar usando o sistema.
          </div>
        )}
        <main className="mx-auto w-full max-w-[2200px] px-4 pb-16 pt-6 md:px-6 md:pt-7 xl:px-8">
          {/* Troca de página: o conteúdo novo entra subindo (sem filter: um filter,
              mesmo blur(0), prende modais "fixed" dentro desta caixa),
              e os blocos de primeiro nível aparecem em cascata (.page-rise). */}
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="page-rise"
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
