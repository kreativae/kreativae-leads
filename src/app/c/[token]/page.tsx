import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { contracts } from "@/db/schema";
import { SESSION_COOKIE } from "@/lib/auth-constants";
import { garantirTabelasContratos } from "@/lib/garantir-colunas";
import { numeroContrato } from "@/lib/contracts";
import { carregarContrato, hashTexto, textoDoContrato } from "@/lib/contracts-db";
import { ContractDocument } from "@/components/contract-document";
import { ContractAccept } from "./contract-accept";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

async function carregar(token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  await garantirTabelasContratos();
  const o = await carregarContrato({ token });
  // Rascunho ainda não existe pro cliente.
  if (!o || !o.client || o.contract.status === "draft") return null;
  return o;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const o = await carregar((await params).token);
  if (!o) return { title: "Contrato — kreativ.ae", robots: { index: false } };
  return {
    title: `${numeroContrato(o.contract.number)} · ${o.contract.title} — kreativ.ae`,
    robots: { index: false, follow: false },
  };
}

export default async function ContratoPublico({ params }: Props) {
  const { token } = await params;
  const o = await carregar(token);
  if (!o) notFound();
  const { contract: k, contact } = o;

  const logado = !!(await cookies()).get(SESSION_COOKIE)?.value;
  if (!logado && !k.viewedAt)
    await db
      .update(contracts)
      .set({ viewedAt: new Date() })
      .where(and(eq(contracts.id, k.id), isNull(contracts.viewedAt)));

  const texto = textoDoContrato(k);
  const aceite =
    k.acceptedAt && k.acceptedName && k.acceptedDocument
      ? { nome: k.acceptedName, cpf: k.acceptedDocument, em: k.acceptedAt, ip: k.acceptedIp, hash: k.acceptedHash }
      : null;

  return (
    <main className="doc-publico min-h-screen px-3 py-6 sm:px-6 sm:py-10">
      <ContractAccept
        token={token}
        status={k.status}
        hash={hashTexto(texto, k.variables)}
        nomeSugerido={contact?.name ?? k.variables.contratante_representante ?? ""}
      />
      <ContractDocument numero={k.number} texto={texto} vars={k.variables} aceite={aceite} />
      <p className="no-print mx-auto mt-6 max-w-[820px] text-center text-[12px] text-[#6b707a]">
        Dúvidas? Responda a mensagem em que recebeu este link.
      </p>
    </main>
  );
}
