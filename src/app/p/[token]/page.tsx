import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { quotes } from "@/db/schema";
import { SESSION_COOKIE } from "@/lib/auth-constants";
import { garantirTabelasOrcamentos } from "@/lib/garantir-colunas";
import { carregarOrcamento } from "@/lib/quotes-db";
import { numeroOrcamento, vencido } from "@/lib/quotes";
import { QuoteDocument, type QuoteDocData } from "@/components/quote-document";
import { QuoteActions } from "./quote-actions";
import { AjusteImpressao } from "@/components/ajuste-impressao";
import { getSetting } from "@/lib/settings-db";
import { lerEmissor } from "@/lib/emissor";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

async function carregar(token: string) {
  // Token tem 24 caracteres base64url; qualquer outra coisa nem consulta.
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  await garantirTabelasOrcamentos();
  const o = await carregarOrcamento({ token });
  // Rascunho ainda não existe pro cliente.
  if (!o || !o.client || o.quote.status === "draft") return null;
  return o;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const o = await carregar((await params).token);
  if (!o) return { title: "Orçamento — kreativ.ae", robots: { index: false } };
  return {
    title: `${numeroOrcamento(o.quote.number, o.quote.code)} · ${o.quote.title} — kreativ.ae`,
    robots: { index: false, follow: false },
  };
}

export default async function OrcamentoPublico({ params }: Props) {
  const { token } = await params;
  const o = await carregar(token);
  if (!o) notFound();
  const { quote: q, items, client: c, contact } = o;

  // Primeira abertura pelo cliente (quem está logado no sistema não conta).
  const logado = !!(await cookies()).get(SESSION_COOKIE)?.value;
  if (!logado && !q.viewedAt)
    await db
      .update(quotes)
      .set({ viewedAt: new Date() })
      .where(and(eq(quotes.id, q.id), isNull(quotes.viewedAt)));

  const data: QuoteDocData = {
    ...q,
    items,
    client: c!,
    contactName: q.contactName || contact?.name || null,
    contactPhone: q.contactPhone || contact?.phone || contact?.whatsapp || null,
    emissor: lerEmissor(await getSetting("issuer_profile")),
  };

  return (
    <main className="doc-publico min-h-screen px-3 py-6 sm:px-6 sm:py-10">
      <QuoteActions
        token={token}
        status={q.status}
        expirado={vencido(q.validUntil)}
        nomeSugerido={contact?.name ?? ""}
        pt={c!.country === "PT"}
        nomeArquivo={`${c!.country === "PT" ? "Proposta" : "Orçamento"} ${numeroOrcamento(q.number, q.code)} - ${q.title}`.slice(0, 120)}
      />
      <AjusteImpressao />
      <QuoteDocument q={data} />
      <p className="no-print mx-auto mt-6 max-w-[820px] text-center text-[12px] text-[#6b707a]">
        Dúvidas? Responda a mensagem em que recebeu este link.
      </p>
    </main>
  );
}
