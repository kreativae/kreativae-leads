"use client";

/* Kreativ.ae - Digital Agency — Sistema de sobreposições v2.
 *
 * Seis tipos, uma anatomia só (cabeçalho, corpo que rola, rodapé fixo):
 *   Sheet      painel lateral de 560px — fichas e formulários longos
 *   Dialog     centro, 560px — criar algo curto
 *   confirm()  440px — só o que não tem volta (substitui window.confirm)
 *   toast()    canto inferior — retorno rápido, com Desfazer
 *   Lightbox   tela cheia escura — imagens, com ← → e miniaturas
 *   (⌘K fica no shell)
 *
 * Tudo vai para o <body> via portal: nenhum transform/filter de página
 * consegue prender o modal dentro de uma caixa. Esc fecha, o foco fica
 * preso dentro e volta para quem abriu, a página de trás não rola.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Download, Loader2, X } from "lucide-react";

const EASE = [0.22, 1, 0.36, 1] as const;

export function Portal({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  return el ? createPortal(children, el) : null;
}

let travas = 0;
/** Trava a rolagem da página enquanto houver alguma sobreposição aberta. */
function useTravaRolagem(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    travas += 1;
    const html = document.documentElement;
    const antes = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      travas -= 1;
      if (travas === 0) html.style.overflow = antes;
    };
  }, [ativo]);
}

const FOCAVEIS =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Esc fecha, Tab circula dentro, ⌘↵ confirma; ao fechar o foco volta para quem abriu. */
export function useArmadilhaFoco(
  ref: React.RefObject<HTMLElement | null>,
  ativo: boolean,
  onClose: () => void,
  onSubmit?: () => void,
) {
  const fechar = useRef(onClose);
  const enviar = useRef(onSubmit);
  useEffect(() => {
    fechar.current = onClose;
    enviar.current = onSubmit;
  });
  useEffect(() => {
    if (!ativo) return;
    const anterior = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const box = ref.current;
      if (!box || box.contains(document.activeElement)) return;
      const alvo = box.querySelector<HTMLElement>("[data-autofocus]") ?? box.querySelector<HTMLElement>(FOCAVEIS);
      (alvo ?? box).focus({ preventScroll: true });
    }, 30);
    function onKey(e: KeyboardEvent) {
      const box = ref.current;
      if (!box) return;
      // Só a sobreposição de cima responde (ex.: confirmação aberta sobre um painel).
      const todas = document.querySelectorAll("[data-kr-overlay]");
      if (todas[todas.length - 1] !== box) return;
      if (e.key === "Escape") {
        e.preventDefault();
        // Não deixa o Esc chegar aos painéis de baixo (que escutam no window).
        e.stopPropagation();
        fechar.current();
      } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && enviar.current) {
        e.preventDefault();
        enviar.current();
      } else if (e.key === "Tab") {
        const itens = Array.from(box.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((n) => n.offsetParent !== null);
        if (itens.length === 0) return;
        const primeiro = itens[0];
        const ultimo = itens[itens.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primeiro.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      if (anterior && document.contains(anterior)) anterior.focus({ preventScroll: true });
    };
  }, [ativo, ref]);
}

export function Scrim({ onClick, dark = false, z = "z-[70]" }: { onClick?: () => void; dark?: boolean; z?: string }) {
  return (
    <motion.div
      aria-hidden
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={onClick}
      className={`fixed inset-0 ${z} ${dark ? "bg-[#0b0c09]" : "bg-[var(--scrim)] backdrop-blur-[3px]"}`}
    />
  );
}

export function CloseButton({ onClick, label = "Fechar (Esc)" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-white/[0.1] bg-panel text-zinc-400 hover:border-white/20 hover:text-white"
    >
      <X className="h-4 w-4" strokeWidth={2.2} />
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md border border-white/[0.1] bg-panel px-1.5 py-px font-mono text-[10.5px] text-zinc-500">
      {children}
    </kbd>
  );
}

interface CascaProps {
  open: boolean;
  onClose: () => void;
  /** ⌘↵ chama isto (a ação principal do rodapé). */
  onSubmit?: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Substitui o cabeçalho padrão (título + X). */
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  width?: number;
  /** Clicar fora não fecha (ex.: formulário com algo digitado). */
  dirty?: boolean;
  label?: string;
}

function Cabecalho({ title, subtitle, onClose }: { title?: ReactNode; subtitle?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start gap-3 border-b border-white/[0.08] bg-panel px-5 py-4 md:px-6">
      <div className="min-w-0 flex-1">
        {title && <h2 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.01em] text-white">{title}</h2>}
        {subtitle && <div className="mt-1.5 text-[12.5px] text-zinc-500">{subtitle}</div>}
      </div>
      <CloseButton onClick={onClose} />
    </div>
  );
}

export function SheetFooter({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-t border-white/[0.08] bg-panel px-5 py-3.5 md:px-6 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
      {hint !== undefined && <span className="mr-auto text-[12px] text-zinc-500">{hint}</span>}
      {hint === undefined && <span className="mr-auto" />}
      {children}
    </div>
  );
}

/** Painel lateral (à direita no computador; folha de baixo no celular). */
export function Sheet({ open, onClose, onSubmit, title, subtitle, header, footer, children, width = 560, dirty, label }: CascaProps) {
  const ref = useRef<HTMLDivElement>(null);
  useTravaRolagem(open);
  useArmadilhaFoco(ref, open, onClose, onSubmit);
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <>
            <Scrim onClick={dirty ? undefined : onClose} />
            <motion.aside
              ref={ref}
              data-kr-overlay
              role="dialog"
              aria-modal="true"
              aria-label={label ?? (typeof title === "string" ? title : undefined)}
              tabIndex={-1}
              initial={{ x: 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 24, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE }}
              style={{ ["--sheet-w" as string]: `${width}px` }}
              className="kr-sheet fixed z-[71] flex flex-col bg-sheet outline-none"
            >
              <div className="kr-sheet-handle" aria-hidden />
              {header ?? <Cabecalho title={title} subtitle={subtitle} onClose={onClose} />}
              <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">{children}</div>
              {footer}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/** Diálogo no centro: criar algo curto. */
export function Dialog({ open, onClose, onSubmit, title, subtitle, header, footer, children, width = 560, dirty, label }: CascaProps) {
  const ref = useRef<HTMLDivElement>(null);
  useTravaRolagem(open);
  useArmadilhaFoco(ref, open, onClose, onSubmit);
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <>
            <Scrim onClick={dirty ? undefined : onClose} />
            <div className="pointer-events-none fixed inset-0 z-[71] flex items-end justify-center sm:items-center sm:p-6">
              <motion.div
                ref={ref}
                data-kr-overlay
                role="dialog"
                aria-modal="true"
                aria-label={label ?? (typeof title === "string" ? title : undefined)}
                tabIndex={-1}
                initial={{ opacity: 0, scale: 0.98, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: 8 }}
                transition={{ duration: 0.2, ease: EASE }}
                style={{ maxWidth: width }}
                className="kr-dialog pointer-events-auto flex max-h-[min(88vh,860px)] w-full flex-col overflow-hidden bg-sheet shadow-[var(--shadow-float)] outline-none"
              >
                <div className="kr-sheet-handle" aria-hidden />
                {header ?? <Cabecalho title={title} subtitle={subtitle} onClose={onClose} />}
                <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
                {footer}
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/* ---------------- Confirmação ---------------- */

export interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  /** Linhas "o que vai junto" (rótulo, valor). */
  details?: [string, ReactNode][];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  /** Saída mais branda, ex.: "Arquivar em vez de excluir". Resolve como "alt". */
  alt?: string;
}
type ConfirmResult = boolean | "alt";
type Pedido = ConfirmOptions & { resolve: (r: ConfirmResult) => void };

const ConfirmCtx = createContext<((o: ConfirmOptions) => Promise<ConfirmResult>) | null>(null);

/** const confirmar = useConfirm(); if (!(await confirmar({ title: "Excluir…?" }))) return; */
export function useConfirm() {
  const fn = useContext(ConfirmCtx);
  return useCallback(
    (o: ConfirmOptions) => (fn ? fn(o) : Promise.resolve<ConfirmResult>(window.confirm(o.title))),
    [fn],
  );
}

function ConfirmBox({ pedido, fechar }: { pedido: Pedido | null; fechar: (r: ConfirmResult) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const tituloId = useId();
  const aberto = !!pedido;
  useTravaRolagem(aberto);
  useArmadilhaFoco(ref, aberto, () => fechar(false), () => fechar(true));
  const perigo = pedido?.tone !== "default";
  return (
    <Portal>
      <AnimatePresence>
        {pedido && (
          <>
            <Scrim z="z-[85]" onClick={() => fechar(false)} />
            <div className="pointer-events-none fixed inset-0 z-[86] flex items-center justify-center p-4">
              <motion.div
                ref={ref}
                data-kr-overlay
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={tituloId}
                tabIndex={-1}
                initial={{ opacity: 0, scale: 0.98, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: 6 }}
                transition={{ duration: 0.18, ease: EASE }}
                className="pointer-events-auto w-full max-w-[440px] overflow-hidden rounded-[20px] bg-panel shadow-[var(--shadow-float)] outline-none"
              >
                <div className="space-y-3.5 px-6 pb-5 pt-6">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      perigo ? "bg-rose-400/[0.12] text-rose-300" : "bg-volt/[0.12] text-volt"
                    }`}
                  >
                    <AlertTriangle className="h-5 w-5" strokeWidth={2} />
                  </div>
                  <h2 id={tituloId} className="text-[19px] font-semibold leading-snug tracking-[-0.01em] text-white">
                    {pedido.title}
                  </h2>
                  {pedido.body && <div className="text-[13.5px] leading-relaxed text-zinc-400">{pedido.body}</div>}
                  {pedido.details && pedido.details.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-sheet px-3.5 py-3 text-[13px]">
                      {pedido.details.map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-4">
                          <span className="text-zinc-500">{k}</span>
                          <b className="font-semibold text-zinc-100">{v}</b>
                        </div>
                      ))}
                    </div>
                  )}
                  {pedido.alt && (
                    <div className="text-[12.5px] text-zinc-500">
                      Prefere só tirar da frente?{" "}
                      <button type="button" onClick={() => fechar("alt")} className="font-semibold text-volt underline-offset-2 hover:underline">
                        {pedido.alt}
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2.5 border-t border-white/[0.07] bg-sheet px-6 py-3.5">
                  <button type="button" onClick={() => fechar(false)} className="kr-btn kr-btn-sec">
                    {pedido.cancelLabel ?? "Cancelar"}
                  </button>
                  <button
                    type="button"
                    data-autofocus
                    onClick={() => fechar(true)}
                    className={`kr-btn ${perigo ? "kr-btn-danger" : "kr-btn-pri"}`}
                  >
                    {pedido.confirmLabel ?? (perigo ? "Excluir" : "Confirmar")}
                  </button>
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/* ---------------- Avisos (toast) ---------------- */

export interface ToastOptions {
  message: ReactNode;
  tone?: "ok" | "erro" | "info";
  /** Mostra "Desfazer"; o aviso fica 6 s. */
  undo?: () => void | Promise<void>;
  duration?: number;
}
type Aviso = ToastOptions & { id: number };
const ToastCtx = createContext<((o: ToastOptions | string) => void) | null>(null);

export function useToast() {
  const fn = useContext(ToastCtx);
  return useCallback((o: ToastOptions | string) => fn?.(o), [fn]);
}

function Avisos({ avisos, tirar }: { avisos: Aviso[]; tirar: (id: number) => void }) {
  return (
    <Portal>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[90] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:items-end"
      >
        <AnimatePresence initial={false}>
          {avisos.map((a) => (
            <motion.div
              key={a.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE }}
              className="pointer-events-auto flex max-w-[min(440px,100%)] items-center gap-3 rounded-[14px] bg-[#0f100c] py-2.5 pl-3.5 pr-2.5 text-[13.5px] text-[#f2f2ec] shadow-[0_20px_40px_-16px_rgb(15_16_12/0.6)] ring-1 ring-white/[0.06]"
            >
              <span
                className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full ${
                  a.tone === "erro" ? "bg-[#c8321f] text-white" : "bg-[#d1f64b] text-[#0f100c]"
                }`}
              >
                {a.tone === "erro" ? <X className="h-3 w-3" strokeWidth={3} /> : <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">{a.message}</span>
              {a.undo && (
                <button
                  type="button"
                  onClick={async () => {
                    tirar(a.id);
                    await a.undo?.();
                  }}
                  className="h-8 shrink-0 rounded-[9px] border border-[#3a3d35] px-3 text-[13px] font-semibold text-[#d1f64b] hover:bg-white/[0.06]"
                >
                  Desfazer
                </button>
              )}
              <button
                type="button"
                onClick={() => tirar(a.id)}
                aria-label="Fechar aviso"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9ea195] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Portal>
  );
}

/** Coloca confirmação e avisos à disposição de qualquer página. */
export function OverlayProvider({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const confirmar = useCallback(
    (o: ConfirmOptions) =>
      new Promise<ConfirmResult>((resolve) => {
        setPedido({ ...o, resolve });
      }),
    [],
  );
  const fechar = useCallback(
    (r: ConfirmResult) => {
      setPedido((p) => {
        p?.resolve(r);
        return null;
      });
    },
    [],
  );

  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const seq = useRef(0);
  const tirar = useCallback((id: number) => setAvisos((l) => l.filter((a) => a.id !== id)), []);
  const avisar = useCallback(
    (o: ToastOptions | string) => {
      const op = typeof o === "string" ? { message: o } : o;
      const id = ++seq.current;
      setAvisos((l) => [...l.slice(-2), { ...op, id }]);
      setTimeout(() => tirar(id), op.duration ?? (op.undo ? 6000 : 4000));
    },
    [tirar],
  );

  return (
    <ConfirmCtx.Provider value={confirmar}>
      <ToastCtx.Provider value={avisar}>
        {children}
        <ConfirmBox pedido={pedido} fechar={fechar} />
        <Avisos avisos={avisos} tirar={tirar} />
      </ToastCtx.Provider>
    </ConfirmCtx.Provider>
  );
}

/* ---------------- Lightbox ---------------- */

export interface LightboxImage {
  src: string;
  alt?: string;
  /** Linha de contexto no topo (de onde veio, quando). */
  caption?: ReactNode;
}

export function Lightbox({
  images,
  index,
  onIndex,
  onClose,
  title,
  actions,
  aside,
}: {
  images: LightboxImage[];
  /** null = fechado */
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  title?: ReactNode;
  /** Botões extras no topo (ex.: "Abrir conversa"). */
  actions?: ReactNode;
  /** Painel à direita (ex.: "O que a IA leu"). */
  aside?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const aberto = index !== null && images.length > 0;
  const [zoom, setZoom] = useState(1);
  useTravaRolagem(aberto);
  useArmadilhaFoco(ref, aberto, onClose);
  const i = index ?? 0;
  const atual = images[Math.min(i, images.length - 1)];

  useEffect(() => setZoom(1), [index]);
  useEffect(() => {
    if (!aberto) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" && i < images.length - 1) onIndex(i + 1);
      else if (e.key === "ArrowLeft" && i > 0) onIndex(i - 1);
      else if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(3, z + 0.5));
      else if (e.key === "-") setZoom((z) => Math.max(1, z - 0.5));
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [aberto, i, images.length, onIndex]);

  const btn =
    "inline-flex h-[38px] items-center gap-2 rounded-[10px] border border-[#2a2b30] bg-[#15161b] px-3 text-[13px] font-semibold text-[#f2f2ec] hover:border-[#3a3d35]";
  return (
    <Portal>
      <AnimatePresence>
        {aberto && atual && (
          <motion.div
            ref={ref}
            data-kr-overlay
            role="dialog"
            aria-modal="true"
            aria-label="Visualizar imagem"
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[80] flex flex-col bg-[#0b0c09] text-[#f2f2ec] outline-none"
          >
            <div className="flex flex-wrap items-center gap-2.5 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] md:px-6">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-semibold">{title ?? atual.alt ?? "Imagem"}</div>
                {atual.caption && <div className="truncate text-[12px] text-[#9ea195]">{atual.caption}</div>}
              </div>
              {images.length > 1 && (
                <span className="mr-1 font-mono text-[12px] text-[#9ea195]">
                  {i + 1} / {images.length}
                </span>
              )}
              <a href={atual.src} download target="_blank" rel="noreferrer" className={btn}>
                <Download className="h-4 w-4" /> <span className="hidden sm:inline">Baixar</span>
              </a>
              {actions}
              <button type="button" onClick={onClose} aria-label="Fechar (Esc)" className={`${btn} w-[38px] justify-center px-0`}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1">
              <div className="relative flex min-w-0 flex-1 items-center justify-center gap-4 px-2 md:gap-8 md:px-6">
                <button
                  type="button"
                  aria-label="Anterior (←)"
                  disabled={i === 0}
                  onClick={() => onIndex(i - 1)}
                  className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#2a2b30] bg-[#15161b] disabled:opacity-30 sm:flex"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="flex h-full min-w-0 flex-1 items-center justify-center overflow-auto">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.img
                      key={atual.src}
                      src={atual.src}
                      alt={atual.alt ?? ""}
                      initial={{ opacity: 0, scale: 0.985 }}
                      animate={{ opacity: 1, scale: zoom }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18, ease: EASE }}
                      onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
                      className={`max-h-[calc(100dvh-210px)] max-w-full rounded-md object-contain shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] ${
                        zoom > 1 ? "cursor-zoom-out" : "cursor-zoom-in"
                      }`}
                    />
                  </AnimatePresence>
                </div>
                <button
                  type="button"
                  aria-label="Próxima (→)"
                  disabled={i >= images.length - 1}
                  onClick={() => onIndex(i + 1)}
                  className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#2a2b30] bg-[#15161b] disabled:opacity-30 sm:flex"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <div className="absolute bottom-0 left-4 hidden items-center gap-1.5 font-mono text-[11px] text-[#9ea195] md:flex">
                  <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className="rounded-md border border-[#2a2b30] px-1.5" aria-label="Diminuir zoom">−</button>
                  <span className="w-10 text-center">{Math.round(zoom * 100)}%</span>
                  <button type="button" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} className="rounded-md border border-[#2a2b30] px-1.5" aria-label="Aumentar zoom">+</button>
                </div>
              </div>
              {aside && (
                <aside className="hidden w-[340px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-[#23242a] bg-[#121318] px-5 py-[18px] lg:flex">
                  {aside}
                </aside>
              )}
            </div>
            {images.length > 1 ? (
              <div className="flex justify-center gap-2.5 overflow-x-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
                {images.map((im, n) => (
                  <button
                    key={im.src + n}
                    type="button"
                    onClick={() => onIndex(n)}
                    aria-label={`Imagem ${n + 1}`}
                    className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg ${n === i ? "ring-2 ring-[#d1f64b]" : "opacity-55 hover:opacity-90"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de URL dinâmica */}
                    <img src={im.src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="h-6" />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

export function Spinner() {
  return <Loader2 className="h-3.5 w-3.5 animate-spin" />;
}
