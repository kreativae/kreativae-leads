"use client";
/* Kreativ.ae - Digital Agency — Passo 2 do contrato: a folha montada, em que
   cada cláusula se edita no próprio lugar. O que não for mexido continua
   ligado aos campos do passo 1. */
import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { blocos, juntarBlocos, preencher, reaplicarCampos, separarBlocos, textoDoBloco, type Variaveis } from "@/lib/contracts";
import { BlocoContrato, FolhaContrato } from "@/components/contract-document";

interface Edicao {
  antes: string[];
  /** Texto com {{campos}} de quando a edição abriu ("" = cláusula nova). */
  bruto: string;
  depois: string[];
  texto: string;
  /** Corpo antes de abrir, para cancelar e desfazer. */
  corpoAntes: string;
}

const acao =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-sans text-[12px] font-semibold leading-none transition-colors";

export function EditorContrato({
  numero,
  corpo,
  vars,
  moeda,
  onCorpo,
}: {
  numero: number;
  corpo: string;
  vars: Variaveis;
  moeda: string;
  onCorpo: (corpo: string) => void;
}) {
  const [ed, setEd] = useState<Edicao | null>(null);
  const [historico, setHistorico] = useState<string[]>([]);
  const area = useRef<HTMLTextAreaElement>(null);
  const partes = ed ? null : separarBlocos(corpo);

  // A caixa cresce com o texto.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [ed?.texto]);

  function abrir(lista: string[], i: number) {
    setEd({
      antes: lista.slice(0, i),
      bruto: lista[i],
      depois: lista.slice(i + 1),
      texto: textoDoBloco(lista[i], vars, moeda),
      corpoAntes: corpo,
    });
  }
  function adicionar(lista: string[], i: number) {
    setEd({ antes: lista.slice(0, i + 1), bruto: "", depois: lista.slice(i + 1), texto: "", corpoAntes: corpo });
  }
  function digitar(texto: string) {
    if (!ed) return;
    setEd({ ...ed, texto });
    // Já vale enquanto digita: salvar ou avançar não perde a edição aberta.
    const novo = texto.trim() ? [reaplicarCampos(ed.bruto, vars, moeda, texto)] : [];
    onCorpo(juntarBlocos([...ed.antes, ...novo, ...ed.depois]));
  }
  function concluir() {
    if (ed && ed.corpoAntes !== corpo) setHistorico((h) => [...h, ed.corpoAntes]);
    setEd(null);
  }
  function cancelar() {
    if (ed && ed.corpoAntes !== corpo) onCorpo(ed.corpoAntes);
    setEd(null);
  }
  function remover(lista: string[], i: number) {
    setHistorico((h) => [...h, corpo]);
    onCorpo(juntarBlocos(lista.filter((_, j) => j !== i)));
  }
  /** Os mesmos remover / adicionar dentro da caixa, para quem usa o celular. */
  function removerAberta() {
    if (!ed) return;
    if (ed.bruto) setHistorico((h) => [...h, ed.corpoAntes]);
    onCorpo(juntarBlocos([...ed.antes, ...ed.depois]));
    setEd(null);
  }
  function novaAbaixo() {
    if (!ed) return;
    if (ed.corpoAntes !== corpo) setHistorico((h) => [...h, ed.corpoAntes]);
    const atual = separarBlocos(corpo);
    const i = atual.length - ed.depois.length;
    setEd({ antes: atual.slice(0, i), bruto: "", depois: ed.depois, texto: "", corpoAntes: corpo });
  }
  function desfazer() {
    const ultimo = historico[historico.length - 1];
    if (ultimo === undefined) return;
    onCorpo(ultimo);
    setHistorico((h) => h.slice(0, -1));
  }

  function bloco(bruto: string, i: number, lista: string[] | null) {
    const b = blocos(preencher(bruto, vars, moeda))[0];
    if (!b) return null;
    const visto = <BlocoContrato b={b} vars={vars} />;
    if (!lista) return <div key={i}>{visto}</div>;
    if (b.tipo === "assinaturas")
      return (
        <div key={i} title="Os nomes vêm do passo Campos">
          {visto}
        </div>
      );
    const rotulo = b.tipo === "paragrafo" ? "cláusula" : "título";
    return (
      <div
        key={i}
        className="group relative -mx-3 rounded-lg px-3 transition-colors focus-within:bg-[#f3f6e6] hover:bg-[#f3f6e6] [&>:first-child]:cursor-text"
      >
        <div onClick={() => window.getSelection()?.isCollapsed !== false && abrir(lista, i)}>{visto}</div>
        <div className="absolute -top-4 right-2 z-10 flex rounded-[10px] border border-black/10 bg-white p-0.5 text-[#4a4e57] opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <button type="button" onClick={() => abrir(lista, i)} aria-label={`Editar ${rotulo}`} className={`${acao} hover:bg-black/[0.05]`}>
            <Pencil className="h-3.5 w-3.5" /> Editar
          </button>
          <button type="button" onClick={() => adicionar(lista, i)} aria-label="Adicionar cláusula abaixo" title="Adicionar abaixo" className={`${acao} hover:bg-black/[0.05]`}>
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => remover(lista, i)} aria-label={`Remover ${rotulo}`} title="Remover" className={`${acao} hover:bg-[#fdecea] hover:text-[#b42318]`}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mx-auto mb-3 flex min-h-10 max-w-[820px] flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[12.5px] text-zinc-400">
        <p>Clique em qualquer cláusula para alterar. A mudança vale só para este contrato.</p>
        {historico.length > 0 && !ed && (
          <button type="button" onClick={desfazer} className="kr-btn kr-btn-sec">
            <Undo2 className="h-4 w-4" /> Desfazer
          </button>
        )}
      </div>
      <FolhaContrato numero={numero}>
        {ed ? (
          <>
            {ed.antes.map((b, i) => bloco(b, i, null))}
            <div className="-mx-3 mb-4 rounded-xl border border-[#aeca45] bg-[#fbfdf3] p-3">
              <textarea
                ref={area}
                value={ed.texto}
                onChange={(e) => digitar(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") cancelar();
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) concluir();
                }}
                autoFocus
                spellCheck
                lang="pt-BR"
                rows={2}
                aria-label="Texto da cláusula"
                placeholder="Escreva a nova cláusula"
                className="block w-full resize-none overflow-hidden bg-transparent text-[13.5px] leading-[1.65] text-[#1a1c22] outline-none placeholder:text-[#8a8f98]"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] text-[#6b707a]">**texto** fica em negrito</span>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={removerAberta} aria-label="Remover cláusula" title="Remover" className={`${acao} text-[#4a4e57] hover:bg-[#fdecea] hover:text-[#b42318]`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={novaAbaixo} disabled={!ed.texto.trim()} aria-label="Adicionar cláusula abaixo" title="Adicionar abaixo" className={`${acao} text-[#4a4e57] hover:bg-black/[0.05] disabled:opacity-40`}>
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={cancelar} className={`${acao} text-[#4a4e57] hover:bg-black/[0.05]`}>
                    Cancelar
                  </button>
                  <button type="button" onClick={concluir} className={`${acao} bg-[#101206] text-[#d1f64b]`}>
                    <Check className="h-3.5 w-3.5" /> Concluir
                  </button>
                </div>
              </div>
            </div>
            {ed.depois.map((b, i) => bloco(b, ed.antes.length + 1 + i, null))}
          </>
        ) : (
          partes!.map((b, i) => bloco(b, i, partes))
        )}
      </FolhaContrato>
    </div>
  );
}
