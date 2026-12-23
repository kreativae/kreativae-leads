"use client";
/* Kreativ.ae - Digital Agency — Escolher um cliente cadastrado para preencher
   os dados do contratante. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Search } from "lucide-react";
import { formatarDocumento } from "@/lib/clients";
import { Dialog } from "@/components/ui/overlay";

interface Cliente {
  id: string;
  name: string;
  legalName: string | null;
  docType: string | null;
  document: string | null;
  address: string | null;
  city: string | null;
}

const simples = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** O que ainda falta no cadastro para a qualificação sair completa. */
function faltas(c: Cliente): string[] {
  return [!c.document && "documento", !c.address && "endereço", !c.city && "cidade"].filter((x): x is string => !!x);
}

export function EscolherCliente({
  atualId,
  importando,
  erro,
  onEscolher,
  onFechar,
}: {
  atualId: string;
  importando: string | null;
  erro: string | null;
  onEscolher: (id: string) => void;
  onFechar: () => void;
}) {
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [termo, setTermo] = useState("");

  useEffect(() => {
    fetch("/api/clients?status=active", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: { clients?: Cliente[] }) => setClientes(d.clients ?? []))
      .catch(() => setFalhou(true));
  }, []);

  const t = simples(termo.trim());
  const digitos = t.replace(/\D/g, "");
  const lista = (clientes ?? []).filter(
    (c) =>
      !t ||
      simples(`${c.name} ${c.legalName ?? ""} ${c.city ?? ""}`).includes(t) ||
      (digitos.length >= 3 && (c.document ?? "").replace(/\D/g, "").includes(digitos)),
  );

  return (
    <Dialog
      open
      onClose={onFechar}
      title="Importar cliente cadastrado"
      subtitle="Troca nome, qualificação e domínio pelos do cadastro. O contrato passa a ser deste cliente."
      width={560}
    >
      <div className="px-5 py-5 md:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            autoFocus
            placeholder="Nome, razão social, cidade ou documento"
            aria-label="Buscar cliente"
            className="h-11 w-full rounded-[10px] border border-white/[0.14] bg-panel pl-10 pr-3 text-[13.5px] text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-volt/50"
          />
        </div>
        {erro && <p className="mt-3 text-[12.5px] text-red-300">{erro}</p>}
        <div className="mt-3 min-h-[200px]">
          {falhou ? (
            <p className="py-10 text-center text-[13px] text-red-300">Não foi possível carregar os clientes. Feche e tente de novo.</p>
          ) : clientes === null ? (
            <Loader2 className="mx-auto my-16 h-5 w-5 animate-spin text-volt" />
          ) : lista.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-zinc-500">
              {clientes.length ? "Nenhum cliente com essa busca." : "Nenhum cliente cadastrado ainda."}{" "}
              <Link href="/clientes" className="font-semibold text-zinc-200 underline underline-offset-2">
                Abrir clientes
              </Link>
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.07]">
              {lista.map((c) => {
                const falta = faltas(c);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onEscolher(c.id)}
                      disabled={!!importando}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-white/[0.04] disabled:opacity-60"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-white">
                          {c.legalName || c.name}
                          {c.id === atualId && <span className="ml-2 text-[11.5px] font-normal text-zinc-500">cliente atual</span>}
                        </span>
                        <span className="block truncate text-[12.5px] text-zinc-500">
                          {[c.legalName && c.legalName !== c.name ? c.name : null, c.document ? formatarDocumento(c.document, c.docType) : null, c.city]
                            .filter(Boolean)
                            .join(" · ") || "Só o nome cadastrado"}
                        </span>
                        {falta.length > 0 && <span className="block text-[12px] text-amber-300">Falta no cadastro: {falta.join(", ")}</span>}
                      </span>
                      {importando === c.id ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-400" />
                      ) : (
                        <span className="shrink-0 text-[12.5px] font-semibold text-zinc-300">Importar</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
