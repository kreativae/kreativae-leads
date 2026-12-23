"use client";

import { useConfirm, useToast } from "@/components/ui/overlay";
import { ASSINATURA_PADRAO, EMISSOR_VAZIO, desmembrarMorada, formatarIban, type Emissor } from "@/lib/emissor";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AtSign,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Database,
  Globe2,
  Info,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  Palette,
  Landmark,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Unplug,
  Receipt,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Webhook,
  Zap,
  X,
} from "lucide-react";
import { ThemeSelector } from "@/components/theme";
import { TeamSection } from "@/components/team-section";
import { SecretDebugTrigger, DebugFab } from "@/components/secret-debug-trigger";
import { SecretInput } from "@/components/secret-input";
import { formatDate } from "@/lib/format";
import { MESSAGE_STYLES } from "@/lib/messages";
import { ANTHROPIC_MODELS } from "@/lib/anthropic-models";

interface MeRole {
  role: string;
}

function useIsOwner(): boolean {
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { user: MeRole } | null) => setOwner(d?.user?.role === "owner"))
      .catch(() => undefined);
  }, []);
  return owner;
}

/** Controlados em Conta → só o proprietário liga/desliga; padrão ligado. */
function useDebugToggles(): {
  panelEnabled: boolean;
  easterEggEnabled: boolean;
} {
  const [state, setState] = useState({
    panelEnabled: true,
    easterEggEnabled: true,
  });
  useEffect(() => {
    fetch("/api/settings/debug-toggle")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { panelEnabled?: boolean; easterEggEnabled?: boolean } | null) => {
        if (!d) return;
        setState({
          panelEnabled: d.panelEnabled ?? true,
          easterEggEnabled: d.easterEggEnabled ?? true,
        });
      })
      .catch(() => undefined);
  }, []);
  return state;
}

interface SecretMeta {
  set?: boolean;
  masked?: string | null;
  fromEnv?: boolean;
}
interface PlainMeta {
  value?: string;
  fromEnv?: boolean;
}
interface CustoPlaces {
  requisicoes: number;
  desde: string | null;
  precoPorRequisicao: number;
  custoUsd: number;
}
interface CustoSerper {
  consultas: number;
  desde: string | null;
  precoPorConsulta: number;
  custoUsd: number;
}
interface CustoAnthropicModelo {
  modelId: string;
  label: string;
  noCacheInputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  calls: number;
  custoUsd: number;
}
interface CustoAnthropic {
  desde: string | null;
  modelos: CustoAnthropicModelo[];
  custoUsd: number;
}
type GastoMensalAnthropic =
  | { ok: true; totalUsd: number; desde: string; ate: string }
  | { ok: false; error: string };
interface AutomationDefaults {
  style: string | null;
  includeAbout: boolean;
  waPauseMs: number;
  templates: Record<"BR" | "PT", { bodyTemplate: string }>;
}

type SettingsMeta = Record<string, SecretMeta & PlainMeta> & {
  wa_configured?: boolean;
  wa_connected?: boolean;
  ig_configured?: boolean;
  resend_configured?: boolean;
  places_cost?: CustoPlaces;
  serper_cost?: CustoSerper;
  anthropic_cost?: CustoAnthropic;
  automation_defaults?: AutomationDefaults;
};

/** Interruptor simples. Salva na hora — nao espera o botao Salvar. */
function Toggle({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-ink/60 px-4 py-3">
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-zinc-100">{label}</div>
        <div className="mt-0.5 text-[11.5px] leading-relaxed text-zinc-500">{hint}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          on ? "bg-volt" : "bg-white/25"
        }`}
      >
        <span
          className={`absolute left-1 top-1 h-4 w-4 rounded-full bg-[#fff] shadow transition-transform ${
            on ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

/**
 * Nota/limitação que so aparece quando clicada — os avisos amarelos fixos
 * (Meta, Instagram, WhatsApp) pareciam alertas de algo errado por estarem
 * sempre abertos, quando so sao informativos.
 */
function NotaInfo({ children }: { children: React.ReactNode }) {
  const [aberta, setAberta] = useState(false);
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setAberta((v) => !v)}
        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-zinc-500 transition-colors hover:text-zinc-300"
      >
        <Info className="h-3.5 w-3.5" />
        Nota
      </button>
      {aberta && (
        <p className="mt-2 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-200/80">
          {children}
        </p>
      )}
    </div>
  );
}

/**
 * Painel de instruções ("Como conectar"/"Como funciona") — fechado por
 * padrão. Igual à NotaInfo: quando fechado, some por completo (só o
 * botãozinho fica), em vez de deixar uma caixa vazia sempre visível.
 */
function InstrucoesPanel({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Webhook;
  title: string;
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-zinc-500 transition-colors hover:text-zinc-300"
      >
        <Icon className="h-3.5 w-3.5" />
        {title}
      </button>
      {aberto && (
        <div className="mt-2 rounded-xl border border-white/[0.07] bg-ink/60 p-5">{children}</div>
      )}
    </div>
  );
}

/** Primeira mensagem do WhatsApp por idioma (contato frio) + qual conta usar. */
function WaTemplateEditor({
  titulo,
  corpo,
  contaId,
  contas,
  onCorpo,
  onConta,
}: {
  titulo: string;
  corpo: string;
  contaId: string;
  contas: { id: string; label: string }[];
  onCorpo: (v: string) => void;
  onConta: (v: string) => void;
}) {
  return (
    <div className="space-y-3.5 rounded-xl border border-white/[0.07] bg-ink/60 p-5">
      <p className="text-[13px] font-bold text-zinc-100">{titulo}</p>
      <div>
        <label className="text-[12px] font-semibold text-zinc-400">Primeira mensagem</label>
        <textarea
          value={corpo}
          onChange={(e) => onCorpo(e.target.value)}
          rows={4}
          className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-ink px-4 py-3 text-[12.5px] leading-relaxed text-zinc-100 outline-none focus:border-volt/50"
        />
        <p className="mt-1 text-[11.5px] text-zinc-600">
          Vai antes da abordagem quando ainda não existe conversa com o lead. Use{" "}
          {"{{empresa}}"} onde entra o nome da empresa.
        </p>
      </div>
      <div>
        <label className="text-[12px] font-semibold text-zinc-400">Conta de WhatsApp</label>
        <select
          value={contaId}
          onChange={(e) => onConta(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-ink px-4 py-3 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50"
        >
          <option value="">Detectar automaticamente</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

const SECRET_FIELDS = [
  "google_places_key",
  "serper_api_key",
  "evolution_api_key",
  "ig_access_token",
  "resend_api_key",
  "anthropic_api_key",
  "anthropic_admin_api_key",
];
const PLAIN_FIELDS = [
  "wa_verify_token",
  "evolution_url",
  "anthropic_model",
  "data_source",
  "ig_user_id",
  "resend_from_email",
  "automation_style",
  "automation_include_about",
  "automation_wa_pause_ms",
  "automation_wa_template_br_body",
  "automation_wa_template_pt_body",
  "automation_wa_account_br",
  "automation_wa_account_pt",
];

export default function ConfiguracoesPage() {
  const confirmar = useConfirm();
  const [meta, setMeta] = useState<SettingsMeta>({});
  const [values, setValues] = useState<Record<string, string>>({
    google_places_key: "",
    serper_api_key: "",
    anthropic_api_key: "",
    anthropic_admin_api_key: "",
    anthropic_model: ANTHROPIC_MODELS[0].id,
    data_source: "auto",
    wa_verify_token: "",
    evolution_url: "",
    evolution_api_key: "",
    ig_access_token: "",
    ig_user_id: "",
    wa_enabled: "yes",
    resend_api_key: "",
    resend_from_email: "",
    automation_enabled: "yes",
    automation_style: "",
    automation_include_about: "no",
    automation_wa_pause_ms: "15000",
    automation_wa_template_br_body: "",
    automation_wa_template_pt_body: "",
    automation_wa_account_br: "",
    automation_wa_account_pt: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [salvandoToken, setSalvandoToken] = useState(false);
  const [origin, setOrigin] = useState("");
  const [gastoAnthropic, setGastoAnthropic] = useState<GastoMensalAnthropic | null>(null);
  const [gastoAnthropicCarregando, setGastoAnthropicCarregando] = useState(true);
  const [mostrarCustoIa, setMostrarCustoIa] = useState(false);

  useEffect(() => {
    try {
      setMostrarCustoIa(localStorage.getItem("configuracoes_mostrar_custo_ia") === "1");
    } catch {
      /* localStorage indisponível — fica oculto por padrão, sem quebrar nada */
    }
  }, []);

  function alternarMostrarCustoIa(v: boolean) {
    setMostrarCustoIa(v);
    try {
      localStorage.setItem("configuracoes_mostrar_custo_ia", v ? "1" : "0");
    } catch {
      /* localStorage indisponível — o toggle só não persiste */
    }
  }
  const [waAccountsList, setWaAccountsList] = useState<{ id: string; label: string }[]>([]);
  const isOwner = useIsOwner();
  const { panelEnabled, easterEggEnabled } = useDebugToggles();

  const carregarGastoAnthropic = useCallback(async () => {
    setGastoAnthropicCarregando(true);
    try {
      const res = await fetch("/api/settings/anthropic-cost");
      setGastoAnthropic((await res.json()) as GastoMensalAnthropic);
    } catch {
      setGastoAnthropic({ ok: false, error: "Erro de rede ao consultar a Anthropic." });
    } finally {
      setGastoAnthropicCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarGastoAnthropic();
  }, [carregarGastoAnthropic]);

  const [zerandoCusto, setZerandoCusto] = useState<"places" | "serper" | "anthropic" | null>(
    null,
  );

  async function zerarCusto(which: "places" | "serper" | "anthropic") {
    const nome =
      which === "places" ? "do Google Places" : which === "serper" ? "das buscas no Google (Serper)" : "da IA";
    if (
      !(await confirmar({
        title: `Zerar o custo acumulado ${nome}?`,
        body: "A contagem recomeça do zero. Isso não mexe na fatura real.",
        confirmLabel: "Zerar custo",
      }))
    )
      return;
    setZerandoCusto(which);
    try {
      const res = await fetch("/api/settings/cost-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ which }),
      });
      if (!res.ok) throw new Error();
      const data = (await (await fetch("/api/settings")).json()) as SettingsMeta;
      setMeta(data);
    } catch {
      window.alert("Não foi possível zerar o custo agora.");
    } finally {
      setZerandoCusto(null);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings");
      const data = (await res.json()) as SettingsMeta;
      setMeta(data);
      const auto = data.automation_defaults;
      setValues((v) => ({
        ...v,
        data_source: data.data_source?.value || "auto",
        anthropic_model: data.anthropic_model?.value || ANTHROPIC_MODELS[0].id,
        wa_verify_token: data.wa_verify_token?.value ?? "",
        evolution_url: data.evolution_url?.value ?? "",
        ig_user_id: data.ig_user_id?.value ?? "",
        resend_from_email: data.resend_from_email?.value ?? "",
        wa_enabled: data.wa_enabled?.value === "no" ? "no" : "yes",
        automation_enabled: data.automation_enabled?.value === "no" ? "no" : "yes",
        automation_style: data.automation_style?.value ?? "",
        automation_include_about: data.automation_include_about?.value === "yes" ? "yes" : "no",
        automation_wa_pause_ms:
          data.automation_wa_pause_ms?.value || String(auto?.waPauseMs ?? 15_000),
        automation_wa_template_br_body:
          data.automation_wa_template_br_body?.value || auto?.templates.BR.bodyTemplate || "",
        automation_wa_template_pt_body:
          data.automation_wa_template_pt_body?.value || auto?.templates.PT.bodyTemplate || "",
        automation_wa_account_br: data.automation_wa_account_br?.value ?? "",
        automation_wa_account_pt: data.automation_wa_account_pt?.value ?? "",
      }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    setOrigin(window.location.origin);
  }, [load]);

  useEffect(() => {
    fetch("/api/wa-accounts")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { accounts: { id: string; label: string }[] } | null) =>
        setWaAccountsList(d?.accounts ?? []),
      )
      .catch(() => undefined);
  }, []);

  async function save() {
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      for (const k of SECRET_FIELDS) if (values[k]) payload[k] = values[k];
      for (const k of PLAIN_FIELDS) payload[k] = values[k] ?? "";
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setValues((v) => ({
        ...v,
        google_places_key: "",
        serper_api_key: "",
        anthropic_api_key: "",
        anthropic_admin_api_key: "",
        evolution_api_key: "",
        ig_access_token: "",
      }));
      setSavedAt(Date.now());
      setTimeout(() => setSavedAt(null), 2500);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function setWaEnabled(on: boolean) {
    setValues((s) => ({ ...s, wa_enabled: on ? "yes" : "no" }));
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wa_enabled: on ? "yes" : "no" }),
    });
    await load();
    // O menu lateral so recarrega o estado a cada 15s; recarregar a pagina
    // faz a aba Conversas aparecer/sumir na hora.
    window.location.reload();
  }

  async function setAutomationEnabled(on: boolean) {
    setValues((s) => ({ ...s, automation_enabled: on ? "yes" : "no" }));
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ automation_enabled: on ? "yes" : "no" }),
    });
    await load();
  }

  async function removeSecret(key: string) {
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: "__DELETE__" }),
    });
    await load();
  }

  async function copy(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt("Copie:", text);
    }
  }

  /**
   * Gera E grava o token do webhook. Trocar o token invalida a URL que as
   * instâncias já têm — depois disso, "Reapontar webhook" em cada número.
   */
  async function generateVerifyToken() {
    const t = `kreatae-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    setValues((v) => ({ ...v, wa_verify_token: t }));
    setSalvandoToken(true);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wa_verify_token: t }),
      });
      await load();
    } finally {
      setSalvandoToken(false);
    }
  }

  const webhookUrl = `${origin}/api/webhooks/whatsapp?token=${encodeURIComponent(values.wa_verify_token || "…")}`;

  return (
    <div className="space-y-6">
      {panelEnabled && easterEggEnabled && <SecretDebugTrigger />}
      <DebugFab visible={isOwner && panelEnabled} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.02em] text-white md:text-[38px]">
            Configurações
          </h1>
          <p className="mt-2 max-w-2xl text-[14.5px] text-zinc-400">
            APIs, tokens e aparência. Tudo fica salvo no banco local da ferramenta —
            variáveis de ambiente, quando existem, continuam valendo como padrão.
          </p>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-full bg-volt px-6 py-3 text-[13.5px] font-bold text-onvolt transition-transform hover:scale-[1.03] disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : savedAt ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {savedAt ? "Salvo!" : "Salvar alterações"}
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-volt" />
        </div>
      ) : (
        <div className="flex gap-8">
        <IndiceSecoes />
        {/* Colunas (não grade): cada seção encaixa logo abaixo da anterior, sem o
            buraco que a grade deixava ao lado da seção mais alta da linha. */}
        <div className="min-w-0 flex-1 gap-4 min-[1600px]:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid">
          {/* Aparência */}
          <Section
            icon={Palette}
            title="Aparência"
            desc="Tema da interface para toda a equipe deste navegador."
            className="min-[1600px]:[column-span:all]"
          >
            <ThemeSelector />
          </Section>

          {/* Dados de faturação */}
          <Section
            icon={Landmark}
            title="Dados de faturação"
            desc="Saem nos orçamentos e faturas: o bloco “De”, o texto abaixo do logo e os dados para pagamento (IBAN/BIC em euro, Pix em real)."
          >
            <DadosFaturacao />
          </Section>

          {/* Fonte de dados */}
          <Section
            icon={Database}
            title="Fonte de dados dos leads"
            desc="De onde vêm as empresas nas varreduras."
          >
            <label className="text-[12px] font-semibold text-zinc-400">
              Prioridade de busca
            </label>
            <select
              value={values.data_source}
              onChange={(e) => setValues((v) => ({ ...v, data_source: e.target.value }))}
              className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-ink px-4 py-3 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50"
            >
              <option value="auto">Automática — Google Places se houver chave, senão OpenStreetMap</option>
              <option value="places">Sempre Google Places</option>
              <option value="osm">Sempre OpenStreetMap</option>
            </select>

            <div className="mt-4">
              <SecretInput
                label="Google Places API Key"
                hint="Crie no Google Cloud → APIs → Places API (New). Até ~60 empresas por busca, com telefone e site."
                masked={meta.google_places_key?.masked}
                fromEnv={meta.google_places_key?.fromEnv}
                value={values.google_places_key}
                onChange={(v) => setValues((s) => ({ ...s, google_places_key: v }))}
                onRemove={() => removeSecret("google_places_key")}
              />
            </div>

            <div className="mt-4">
              <SecretInput
                label="Serper API Key (aba Comandos)"
                hint="Crie em serper.dev → API Key. Roda os comandos da aba Comandos direto aqui, sem abrir o Google. 2.500 buscas grátis, depois ~US$ 1 a cada 1.000."
                masked={meta.serper_api_key?.masked}
                fromEnv={meta.serper_api_key?.fromEnv}
                value={values.serper_api_key}
                onChange={(v) => setValues((s) => ({ ...s, serper_api_key: v }))}
                onRemove={() => removeSecret("serper_api_key")}
              />
            </div>

            <div className="mt-3.5 flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-[12px] text-zinc-500">
              <Globe2 className="h-3.5 w-3.5 shrink-0 text-volt" />
              OpenStreetMap: gratuito, sem chave, com 3 espelhos de contingência.
            </div>
          </Section>

          {/* IA (análise de prints de anúncio) */}
          <Section
            icon={Sparkles}
            title="IA (análise de anúncios)"
            desc="Usada na aba IA pra ler os prints de anúncio que você sobe."
          >
            <SecretInput
              label="Anthropic API Key"
              hint="Crie em console.anthropic.com → API Keys. Chamada direta à API da Claude, sem depender do AI Gateway da Vercel."
              masked={meta.anthropic_api_key?.masked}
              fromEnv={meta.anthropic_api_key?.fromEnv}
              value={values.anthropic_api_key}
              onChange={(v) => setValues((s) => ({ ...s, anthropic_api_key: v }))}
              onRemove={() => removeSecret("anthropic_api_key")}
            />
            <div className="mt-4">
              <label className="text-[12px] font-semibold text-zinc-400">Modelo usado na consulta</label>
              <select
                value={values.anthropic_model}
                onChange={(e) => setValues((v) => ({ ...v, anthropic_model: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-ink px-4 py-3 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50"
              >
                {ANTHROPIC_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} — {m.hint}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-4">
              <Toggle
                on={mostrarCustoIa}
                onChange={alternarMostrarCustoIa}
                label="Gasto real da IA (Admin API)"
                hint="Liga pra configurar a Admin API Key e mostrar o card de custo real no final da página. Desliga pra esconder os dois."
              />
              {mostrarCustoIa && (
                <div className="mt-4">
                  <SecretInput
                    label="Anthropic Admin API Key"
                    hint="Crie em console.anthropic.com → Organização → Admin API Keys (só um admin da organização consegue). Chave diferente da de cima — só serve pra puxar o gasto real do mês no card de custo abaixo."
                    masked={meta.anthropic_admin_api_key?.masked}
                    fromEnv={meta.anthropic_admin_api_key?.fromEnv}
                    value={values.anthropic_admin_api_key}
                    onChange={(v) => setValues((s) => ({ ...s, anthropic_admin_api_key: v }))}
                    onRemove={() => removeSecret("anthropic_admin_api_key")}
                  />
                </div>
              )}
            </div>
          </Section>

          {/* WhatsApp (Evolution API) */}
          <Section
            icon={MessageSquare}
            title="WhatsApp (Evolution API)"
            desc="Conecta os números da empresa pela Evolution API para receber e responder conversas aqui dentro."
          >
            <div className="space-y-4">
              <Toggle
                on={values.wa_enabled !== "no"}
                onChange={setWaEnabled}
                label="Omnichannel ativo"
                hint="Desligado, a aba Conversas some do menu e o WhatsApp fica fora do fluxo."
              />
              <PlainInput
                label="URL do servidor Evolution"
                hint="Endereço onde a sua Evolution API está rodando, ex.: https://evo.kreativ.ae"
                value={values.evolution_url}
                onChange={(v) => setValues((s) => ({ ...s, evolution_url: v }))}
                fromEnv={meta.evolution_url?.fromEnv}
              />
              <SecretInput
                label="API key global"
                hint="AUTHENTICATION_API_KEY do servidor Evolution. Salve antes de adicionar números."
                masked={meta.evolution_api_key?.masked}
                fromEnv={meta.evolution_api_key?.fromEnv}
                value={values.evolution_api_key}
                onChange={(v) => setValues((s) => ({ ...s, evolution_api_key: v }))}
                onRemove={() => removeSecret("evolution_api_key")}
              />
              <WaAccountsManager />
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-semibold text-zinc-400">
                    Token do webhook
                  </label>
                  <button
                    type="button"
                    onClick={generateVerifyToken}
                    className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-volt hover:underline"
                  >
                    <RefreshCw className={`h-3 w-3 ${salvandoToken ? "animate-spin" : ""}`} />
                    {salvandoToken ? "Salvando…" : "Gerar e salvar"}
                  </button>
                </div>
                <input
                  value={values.wa_verify_token}
                  onChange={(e) => setValues((s) => ({ ...s, wa_verify_token: e.target.value }))}
                  placeholder="gerado sozinho ao adicionar o primeiro número"
                  className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-ink px-4 py-3 font-mono text-[12.5px] text-zinc-100 outline-none focus:border-volt/50"
                />
              </div>

              <InstrucoesPanel icon={Webhook} title="Como conectar">
                <ol className="list-decimal space-y-2 pl-4 text-[12.5px] leading-relaxed text-zinc-400">
                  <li>Preencha a URL e a API key global da Evolution e clique em <span className="text-zinc-200">Salvar</span>.</li>
                  <li>Em <span className="text-zinc-200">Adicionar número</span>, dê um nome e escolha criar uma instância nova (ou usar uma que já existe na Evolution). O webhook é configurado sozinho.</li>
                  <li>Clique no ícone de <span className="text-zinc-200">QR code</span> do número e leia com o WhatsApp do celular: <span className="text-zinc-200">Aparelhos conectados → Conectar um aparelho</span>.</li>
                  <li>Pronto: mensagens recebidas aparecem em <span className="text-zinc-200">Conversas</span>, vinculadas aos leads, e o que for enviado pelo celular também aparece lá.</li>
                </ol>
                <CopyRow
                  label="URL do webhook (já configurada nas instâncias criadas por aqui)"
                  value={webhookUrl}
                  copied={copied === "url"}
                  onCopy={() => copy(webhookUrl, "url")}
                />
                <NotaInfo>
                  Para uma instância configurada à mão no painel da Evolution, use a URL acima com
                  os eventos MESSAGES_UPSERT, MESSAGES_UPDATE e CONNECTION_UPDATE e ligue
                  “Webhook base64” para receber mídias.
                </NotaInfo>
              </InstrucoesPanel>
            </div>
          </Section>

          {/* Instagram Business Discovery */}
          <Section
            icon={AtSign}
            title="Instagram (qualificação de leads)"
            desc="Busca seguidores e bio dos perfis já descobertos no enriquecimento."
          >
            <div className="space-y-4">
              <SecretInput
                label="Access Token (Meta)"
                hint="Token de um app da Meta com instagram_basic e instagram_manage_insights."
                masked={meta.ig_access_token?.masked}
                fromEnv={meta.ig_access_token?.fromEnv}
                value={values.ig_access_token}
                onChange={(v) => setValues((s) => ({ ...s, ig_access_token: v }))}
                onRemove={() => removeSecret("ig_access_token")}
              />
              <PlainInput
                label="ID da sua conta Instagram Business"
                hint="O ID da SUA conta — é por ela que a API consulta os perfis dos leads."
                value={values.ig_user_id}
                onChange={(v) => setValues((s) => ({ ...s, ig_user_id: v }))}
                fromEnv={meta.ig_user_id?.fromEnv}
              />
              <InstrucoesPanel icon={AtSign} title="Como funciona">
                <ol className="list-decimal space-y-2 pl-4 text-[12.5px] leading-relaxed text-zinc-400">
                  <li>O <span className="text-zinc-200">enriquecimento</span> descobre o @perfil no site do lead.</li>
                  <li>Com as credenciais acima, o botão <span className="text-zinc-200">Buscar seguidores</span> consulta a API da Meta.</li>
                  <li>Leads com muitos seguidores <span className="text-zinc-200">e sem site</span> viram prioridade de abordagem.</li>
                </ol>
                <NotaInfo>
                  Limitação da Meta: só retorna dados de contas <span className="font-semibold">Business ou Creator</span>.
                  Perfis pessoais ficam sem seguidores — e não existe busca por cidade ou
                  segmento, apenas consulta por @perfil já conhecido.
                </NotaInfo>
              </InstrucoesPanel>
            </div>
          </Section>

          {/* E-mail transacional (Resend) */}
          <Section
            icon={Mail}
            title="E-mail (Resend)"
            desc="Envio de e-mails automatizados — usado por automações e futuras notificações."
            className="min-[1600px]:[column-span:all]"
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-4">
                <SecretInput
                  label="API Key"
                  hint="Gerada em resend.com/api-keys."
                  masked={meta.resend_api_key?.masked}
                  fromEnv={meta.resend_api_key?.fromEnv}
                  value={values.resend_api_key}
                  onChange={(v) => setValues((s) => ({ ...s, resend_api_key: v }))}
                  onRemove={() => removeSecret("resend_api_key")}
                />
                <PlainInput
                  label="Endereço de envio (From)"
                  hint="Precisa ser de um domínio verificado no Resend — ex.: leads@kreativ.ae."
                  value={values.resend_from_email}
                  onChange={(v) => setValues((s) => ({ ...s, resend_from_email: v }))}
                  fromEnv={meta.resend_from_email?.fromEnv}
                />
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-ink/60 p-5">
                <div className="flex items-center gap-2 text-[13px] font-bold text-zinc-100">
                  <Mail className="h-4 w-4 text-volt" />
                  Estado
                </div>
                <p className="mt-3 text-[12.5px] leading-relaxed text-zinc-400">
                  {meta.resend_configured
                    ? "Configurado. Automações e envios manuais já podem usar esse remetente."
                    : "Ainda sem chave ou remetente — nenhum e-mail é enviado até os dois campos estarem preenchidos."}
                </p>
              </div>
            </div>
          </Section>

          {/* Automação */}
          <Section
            icon={Zap}
            title="Automação"
            desc="Botão “Automatizar” no lead: manda a Abordagem pronta por WhatsApp ou e-mail, direto pelo sistema."
            className="min-[1600px]:[column-span:all]"
          >
            <Toggle
              on={values.automation_enabled !== "no"}
              onChange={setAutomationEnabled}
              label="Automação ativa"
              hint="Desligado, o disparo pelo botão “Automatizar” do lead é bloqueado."
            />
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-1">
                <div>
                  <label className="text-[12px] font-semibold text-zinc-400">
                    Estilo padrão da mensagem
                  </label>
                  <select
                    value={values.automation_style}
                    onChange={(e) =>
                      setValues((v) => ({ ...v, automation_style: e.target.value }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-ink px-4 py-3 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50"
                  >
                    <option value="">Aleatório (varia por lead)</option>
                    {MESSAGE_STYLES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11.5px] text-zinc-600">
                    Mesmos estilos disponíveis na Abordagem pronta do drawer.
                  </p>
                </div>
                <Toggle
                  on={values.automation_include_about === "yes"}
                  onChange={(on) =>
                    setValues((v) => ({
                      ...v,
                      automation_include_about: on ? "yes" : "no",
                    }))
                  }
                  label="Incluir parágrafo “sobre a kreativ.ae”"
                  hint="Acrescenta um parágrafo com os diferenciais do estúdio antes do fechamento."
                />
                <PlainInput
                  label="Pausa entre partes do WhatsApp (ms)"
                  hint="Quando a mensagem sai em mais de uma bolha, esse é o intervalo entre elas."
                  value={values.automation_wa_pause_ms}
                  onChange={(v) =>
                    setValues((s) => ({ ...s, automation_wa_pause_ms: v.replace(/\D/g, "") }))
                  }
                />
              </div>

              <WaTemplateEditor
                titulo="WhatsApp — Brasil"
                corpo={values.automation_wa_template_br_body}
                contaId={values.automation_wa_account_br}
                contas={waAccountsList}
                onCorpo={(v) => setValues((s) => ({ ...s, automation_wa_template_br_body: v }))}
                onConta={(v) => setValues((s) => ({ ...s, automation_wa_account_br: v }))}
              />

              <WaTemplateEditor
                titulo="WhatsApp — Portugal"
                corpo={values.automation_wa_template_pt_body}
                contaId={values.automation_wa_account_pt}
                contas={waAccountsList}
                onCorpo={(v) => setValues((s) => ({ ...s, automation_wa_template_pt_body: v }))}
                onConta={(v) => setValues((s) => ({ ...s, automation_wa_account_pt: v }))}
              />
            </div>

            <div className="mt-4">
              <InstrucoesPanel icon={Zap} title="Como funciona">
                <ol className="list-decimal space-y-2 pl-4 text-[12.5px] leading-relaxed text-zinc-400">
                  <li>O texto sai pronto do próprio sistema — mesma Abordagem pronta do drawer, considerando se o lead tem site e o diagnóstico coletado (estilo e parágrafo “sobre” seguem o que está configurado ao lado).</li>
                  <li>WhatsApp usa a conta escolhida por idioma acima (ou detecta automaticamente pelas contas cadastradas); e-mail usa o Resend, configurado nesta página.</li>
                  <li>Sem conversa com o lead, a primeira mensagem do idioma dele vai antes da abordagem. Sem número de WhatsApp disponível, cai pra e-mail.</li>
                </ol>
              </InstrucoesPanel>
            </div>
          </Section>

          {/* Equipe (owner only) */}
          {isOwner && (
            <Section
              icon={KeyRound}
              title="Equipe"
              desc="Usuários do sistema. Novos membros têm troca de senha obrigatória."
              className="min-[1600px]:[column-span:all]"
            >
              <TeamSection isOwner={isOwner} />
            </Section>
          )}

          {/* Status */}
          <Section
            icon={KeyRound}
            title="Estado das integrações"
            desc="Diagnóstico rápido do que está ativo."
            className="min-[1600px]:[column-span:all]"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <StatusChip
                label="OpenStreetMap"
                active
                detail="Sem chave — sempre disponível"
              />
              <StatusChip
                label="Google Places"
                active={!!meta.google_places_key?.set}
                detail={meta.google_places_key?.set ? `Chave ${meta.google_places_key.masked}` : "Não configurado"}
              />
              <StatusChip
                label="WhatsApp (Evolution)"
                active={!!meta.wa_configured}
                detail={
                  !meta.evolution_api_key?.set
                    ? "Servidor não configurado"
                    : meta.wa_configured
                      ? "Instância cadastrada"
                      : "Nenhum número ainda"
                }
              />
              <StatusChip
                label="Celular conectado"
                active={!!meta.wa_connected}
                detail={meta.wa_connected ? "Recebendo mensagens" : "Leia o QR code"}
              />
              <StatusChip
                label="E-mail (Resend)"
                active={!!meta.resend_configured}
                detail={meta.resend_configured ? "Chave + remetente ok" : "Não configurado"}
              />
              <StatusChip
                label="Claude (IA)"
                active={!!meta.anthropic_api_key?.set}
                detail={
                  meta.anthropic_api_key?.set
                    ? `Chave ${meta.anthropic_api_key.masked}`
                    : "Não configurado"
                }
              />
              <StatusChip
                label="Vercel"
                active={!!meta.vercel_api_token?.set}
                detail={
                  meta.vercel_api_token?.set
                    ? `Token ${meta.vercel_api_token.masked}`
                    : "Não configurado — status em Logs & segredos"
                }
              />
              <StatusChip
                label="Automação"
                active={!!meta.wa_configured || !!meta.resend_configured}
                detail={
                  meta.wa_configured && meta.resend_configured
                    ? "Pronta — WhatsApp e e-mail"
                    : meta.wa_configured
                      ? "Pronta — só WhatsApp"
                      : meta.resend_configured
                        ? "Pronta — só e-mail"
                        : "Configure WhatsApp ou e-mail acima"
                }
              />
            </div>
          </Section>

          {/* Custo */}
          <Section
            icon={Receipt}
            title="Custo das APIs"
            desc="Estimativa a partir das chamadas de fato feitas ao Google Places e ao Serper."
            className="min-[1600px]:[column-span:all]"
          >
            <CustoPlacesBlock
              custo={meta.places_cost}
              zerando={zerandoCusto === "places"}
              onZerar={() => zerarCusto("places")}
            />
            {meta.serper_cost && meta.serper_cost.consultas > 0 && (
              <CustoSerperBlock
                custo={meta.serper_cost}
                zerando={zerandoCusto === "serper"}
                onZerar={() => zerarCusto("serper")}
              />
            )}
          </Section>

          {/* Custo IA — só aparece com o toggle "Gasto real da IA" ligado, lá em cima */}
          {mostrarCustoIa && (
            <Section
              icon={Receipt}
              title="Custo da IA (Claude)"
              desc="Custo real, calculado a partir dos tokens de cada chamada e do preço oficial do modelo usado."
              className="min-[1600px]:[column-span:all]"
            >
              <CustoAnthropicBlock
                custo={meta.anthropic_cost}
                gastoMensal={gastoAnthropic}
                gastoMensalCarregando={gastoAnthropicCarregando}
                onRecarregarGastoMensal={carregarGastoAnthropic}
                zerando={zerandoCusto === "anthropic"}
                onZerar={() => zerarCusto("anthropic")}
              />
            </Section>
          )}

        </div>
        </div>
      )}
    </div>
  );
}

function BotaoZerarCusto({ zerando, onClick }: { zerando: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={zerando}
      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[11.5px] font-semibold text-zinc-300 transition-colors hover:border-rose-400/40 hover:bg-rose-400/10 hover:text-rose-300 disabled:opacity-50"
    >
      {zerando ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}{" "}
      Limpar custos
    </button>
  );
}

function CustoSerperBlock({
  custo,
  zerando,
  onZerar,
}: {
  custo: CustoSerper;
  zerando: boolean;
  onZerar: () => void;
}) {
  const formatUsd = (v: number) =>
    v.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return (
    <div className="mt-5 space-y-3.5 border-t border-white/[0.06] pt-5">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-500">
            Buscas no Google (Serper) acumulado
          </p>
          <p className="font-display text-[28px] font-bold leading-tight text-white">
            {formatUsd(custo.custoUsd)}
          </p>
        </div>
        <div className="pb-1 text-[12.5px] text-zinc-400">
          <span className="font-semibold text-zinc-200 tabular-nums">
            {custo.consultas.toLocaleString("pt-BR")}
          </span>{" "}
          consulta{custo.consultas === 1 ? "" : "s"}
          {custo.desde && <> · contando desde {formatDate(custo.desde)}</>}
        </div>
        <div className="ml-auto pb-1">
          <BotaoZerarCusto zerando={zerando} onClick={onZerar} />
        </div>
      </div>
      <p className="rounded-xl border border-white/[0.07] bg-ink/60 px-4 py-3 text-[11.5px] leading-relaxed text-zinc-500">
        Cada página de 10 resultados rodada na aba Comandos é uma consulta, contada a US$ 1 a
        cada 1.000 (pacote de entrada). As 2.500 primeiras da conta são grátis e pacotes maiores
        saem mais baratos — então é um teto, não a fatura. O saldo real fica no{" "}
        <a
          href="https://serper.dev/dashboard"
          target="_blank"
          rel="noreferrer"
          className="text-volt hover:underline"
        >
          painel do Serper
        </a>
        .
      </p>
    </div>
  );
}

function CustoPlacesBlock({
  custo,
  zerando,
  onZerar,
}: {
  custo?: CustoPlaces;
  zerando: boolean;
  onZerar: () => void;
}) {
  if (!custo) {
    return <p className="text-[12.5px] text-zinc-500">Carregando…</p>;
  }
  const formatUsd = (v: number) =>
    v.toLocaleString("en-US", { style: "currency", currency: "USD" });
  // O preco por requisicao tem 3 casas decimais (US$ 0,035): o formatador de
  // moeda acima arredonda para 2 e mostraria "$0.04", que nao e o preco real.
  const formatUsdPreciso = (v: number) => `$${v.toFixed(3)}`;
  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-500">Google Places acumulado</p>
          <p className="font-display text-[28px] font-bold leading-tight text-white">
            {formatUsd(custo.custoUsd)}
          </p>
        </div>
        <div className="pb-1 text-[12.5px] text-zinc-400">
          <span className="font-semibold text-zinc-200 tabular-nums">
            {custo.requisicoes.toLocaleString("pt-BR")}
          </span>{" "}
          requisiç{custo.requisicoes === 1 ? "ão" : "ões"} faturáve
          {custo.requisicoes === 1 ? "l" : "is"}
          {custo.desde && <> · contando desde {formatDate(custo.desde)}</>}
        </div>
        {custo.requisicoes > 0 && (
          <div className="ml-auto pb-1">
            <BotaoZerarCusto zerando={zerando} onClick={onZerar} />
          </div>
        )}
      </div>
      <p className="rounded-xl border border-white/[0.07] bg-ink/60 px-4 py-3 text-[11.5px] leading-relaxed text-zinc-500">
        Preço de {formatUsdPreciso(custo.precoPorRequisicao)} por requisição — SKU
        Enterprise do Places API (New), o nível que os campos usados aqui
        exigem (endereço completo, telefone, horários, avaliações). Cada
        página de resultado pedida à Google conta como uma requisição.{" "}
        <span className="text-zinc-400">
          É uma estimativa interna, contada a partir de quando este painel foi
          ligado — não é a fatura da Google, que fica na{" "}
          <a
            href="https://console.cloud.google.com/billing"
            target="_blank"
            rel="noreferrer"
            className="text-volt hover:underline"
          >
            Google Cloud Console
          </a>
          .
        </span>{" "}
        Buscas pelo OpenStreetMap não entram aqui: não têm custo.
      </p>
    </div>
  );
}

function CustoAnthropicBlock({
  custo,
  gastoMensal,
  gastoMensalCarregando,
  onRecarregarGastoMensal,
  zerando,
  onZerar,
}: {
  custo?: CustoAnthropic;
  gastoMensal: GastoMensalAnthropic | null;
  gastoMensalCarregando: boolean;
  onRecarregarGastoMensal: () => void;
  zerando: boolean;
  onZerar: () => void;
}) {
  const formatUsd = (v: number) =>
    v.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });

  const gastoMensalBlock = (
    <div className="rounded-xl border border-volt/20 bg-volt/[0.05] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-500">
            Gasto real este mês (Anthropic)
          </p>
          {gastoMensalCarregando && !gastoMensal ? (
            <p className="mt-1 flex items-center gap-2 text-[13px] text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Consultando…
            </p>
          ) : gastoMensal?.ok ? (
            <p className="font-display text-[22px] font-bold leading-tight text-white">
              {formatUsd(gastoMensal.totalUsd)}
            </p>
          ) : (
            <p className="mt-1 text-[12px] text-amber-300">
              {gastoMensal?.error ?? "Indisponível."}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onRecarregarGastoMensal}
          disabled={gastoMensalCarregando}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[11.5px] font-semibold text-zinc-300 hover:border-white/20 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${gastoMensalCarregando ? "animate-spin" : ""}`} />{" "}
          Atualizar
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
        Direto da Admin API da Anthropic (organização) — não é o mesmo cálculo do &ldquo;custo
        acumulado&rdquo; abaixo, que é uma estimativa nossa a partir dos tokens de cada chamada.
        Exige uma Admin API Key configurada acima.
      </p>
    </div>
  );

  if (!custo)
    return (
      <div className="space-y-3.5">
        {gastoMensalBlock}
        <p className="text-[12.5px] text-zinc-500">Carregando…</p>
      </div>
    );

  const totalChamadas = custo.modelos.reduce((s, m) => s + m.calls, 0);
  if (custo.modelos.length === 0) {
    return (
      <div className="space-y-3.5">
        {gastoMensalBlock}
        <p className="text-[12.5px] text-zinc-500">
          Nenhuma chamada registrada ainda — suba um print na aba IA pra começar a contar.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3.5">
      {gastoMensalBlock}
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-500">
            Custo acumulado
          </p>
          <p className="font-display text-[28px] font-bold leading-tight text-white">
            {formatUsd(custo.custoUsd)}
          </p>
        </div>
        <div className="pb-1 text-[12.5px] text-zinc-400">
          <span className="font-semibold text-zinc-200 tabular-nums">
            {totalChamadas.toLocaleString("pt-BR")}
          </span>{" "}
          chamada{totalChamadas === 1 ? "" : "s"} à IA
          {custo.desde && <> · contando desde {formatDate(custo.desde)}</>}
        </div>
        <div className="ml-auto pb-1">
          <BotaoZerarCusto zerando={zerando} onClick={onZerar} />
        </div>
      </div>
      <div className="space-y-2">
        {custo.modelos.map((m) => (
          <div
            key={m.modelId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-ink/60 px-4 py-2.5"
          >
            <div className="text-[12.5px] font-semibold text-zinc-200">{m.label}</div>
            <div className="text-[11.5px] text-zinc-500">
              {m.calls.toLocaleString("pt-BR")} chamada{m.calls === 1 ? "" : "s"} ·{" "}
              {(m.noCacheInputTokens + m.cacheReadTokens + m.cacheWriteTokens).toLocaleString(
                "pt-BR",
              )}{" "}
              tok. entrada · {m.outputTokens.toLocaleString("pt-BR")} tok. saída
            </div>
            <div className="font-display text-[13.5px] font-bold text-white">
              {formatUsd(m.custoUsd)}
            </div>
          </div>
        ))}
      </div>
      <p className="rounded-xl border border-white/[0.07] bg-ink/60 px-4 py-3 text-[11.5px] leading-relaxed text-zinc-500">
        Calculado com o preço oficial por token de cada modelo, sobre os tokens reais de cada
        chamada — é o custo de verdade, não uma estimativa.{" "}
        <span className="text-zinc-400">
          Contado a partir de quando este painel foi ligado; a fatura oficial fica no{" "}
          <a
            href="https://console.anthropic.com/settings/billing"
            target="_blank"
            rel="noreferrer"
            className="text-volt hover:underline"
          >
            console da Anthropic
          </a>
          .
        </span>
      </p>
    </div>
  );
}

function idSecao(title: string): string {
  return (
    "cfg-" +
    title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

/**
 * Índice fixo à esquerda (telas largas): lista as seções que estão na tela —
 * lidas do próprio DOM, já que algumas só aparecem para o dono — e destaca a
 * que está sendo lida.
 */
function IndiceSecoes() {
  const [secoes, setSecoes] = useState<string[]>([]);
  const [ativa, setAtiva] = useState<string | null>(null);
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-secao]"));
    setSecoes(els.map((e) => e.dataset.secao ?? "").filter(Boolean));
    const obs = new IntersectionObserver(
      (entradas) => {
        const visivel = entradas
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visivel) setAtiva((visivel.target as HTMLElement).dataset.secao ?? null);
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    els.forEach((e) => obs.observe(e));
    return () => obs.disconnect();
  }, []);
  return (
    <nav aria-label="Seções de configuração" className="sticky top-[84px] hidden w-[200px] shrink-0 self-start xl:block">
      <ul className="space-y-0.5">
        {secoes.map((t) => {
          const on = t === ativa;
          return (
            <li key={t}>
              <a
                href={`#${idSecao(t)}`}
                className={`relative block rounded-[9px] px-3 py-2 text-[13px] ${
                  on ? "font-semibold text-white" : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="cfg-indice"
                    className="absolute inset-0 rounded-[9px] bg-white/[0.06]"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  />
                )}
                <span className="relative">{t}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Section({
  icon: Icon,
  title,
  desc,
  children,
  className = "",
}: {
  icon: typeof Palette;
  title: string;
  desc: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={idSecao(title)}
      data-secao={title}
      className={`scroll-mt-24 rounded-2xl border border-white/[0.06] bg-panel p-5 md:p-6 ${className}`}
    >
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-volt/25 bg-volt/[0.07]">
          <Icon className="h-4 w-4 text-volt" />
        </div>
        <div>
          <h2 className="font-display text-[15px] font-bold text-white">{title}</h2>
          <p className="text-[12px] text-zinc-500">{desc}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

interface WaAccountApi {
  id: string;
  label: string;
  instanceName: string | null;
  displayPhone: string | null;
  connectionState: string | null;
  instanceTokenMasked: string | null;
}

const FORM_VAZIO = { label: "", instanceName: "", instanceToken: "", displayPhone: "", criar: true };

const ESTADO_LABEL: Record<string, { label: string; className: string }> = {
  open: { label: "Conectado", className: "text-emerald-400" },
  connecting: { label: "Aguardando QR code", className: "text-amber-300" },
  close: { label: "Desconectado", className: "text-rose-400" },
  unknown: { label: "Estado desconhecido", className: "text-zinc-500" },
};

interface ConexaoConta {
  estado: "carregando" | "ok" | "erro";
  state?: string;
  qrBase64?: string | null;
  pairingCode?: string | null;
  erro?: string;
}

/** "Kreativ Brasil" → "kreativ-brasil": sugestão de nome de instância. */
function slugInstancia(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/**
 * Números de WhatsApp da empresa — cada um é uma instância na Evolution.
 * A URL e a API key do servidor ficam nos campos globais acima.
 */
function WaAccountsManager() {
  const confirmar = useConfirm();
  const [contas, setContas] = useState<WaAccountApi[] | null>(null);
  const [editando, setEditando] = useState<string | "novo" | null>(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [conexao, setConexao] = useState<Record<string, ConexaoConta>>({});
  const [qrAberto, setQrAberto] = useState<string | null>(null);

  const verificarConexao = useCallback(async (id: string, silencioso = false) => {
    if (!silencioso) setConexao((s) => ({ ...s, [id]: { estado: "carregando" } }));
    try {
      const res = await fetch(`/api/wa-accounts/${id}/connect`);
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        state?: string;
        qrBase64?: string | null;
        pairingCode?: string | null;
      };
      setConexao((s) => ({
        ...s,
        [id]: data.ok
          ? { estado: "ok", state: data.state, qrBase64: data.qrBase64, pairingCode: data.pairingCode }
          : { estado: "erro", erro: data.error ?? "Falha ao consultar a Evolution." },
      }));
      return data.state;
    } catch {
      setConexao((s) => ({ ...s, [id]: { estado: "erro", erro: "Sem resposta do servidor." } }));
      return undefined;
    }
  }, []);

  const carregar = useCallback(async () => {
    const res = await fetch("/api/wa-accounts");
    const data = (await res.json()) as { accounts: WaAccountApi[] };
    setContas(data.accounts);
    for (const c of data.accounts) if (c.instanceName) verificarConexao(c.id, true);
  }, [verificarConexao]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Com o QR aberto, renova a cada 15s (o código expira) até conectar.
  useEffect(() => {
    if (!qrAberto) return;
    const t = setInterval(async () => {
      const st = await verificarConexao(qrAberto, true);
      if (st === "open") {
        setQrAberto(null);
        carregar();
      }
    }, 15_000);
    return () => clearInterval(t);
  }, [qrAberto, verificarConexao, carregar]);

  function abrirNovo() {
    setForm(FORM_VAZIO);
    setErro(null);
    setEditando("novo");
  }

  function abrirEdicao(c: WaAccountApi) {
    setForm({
      label: c.label,
      instanceName: c.instanceName ?? "",
      instanceToken: "",
      displayPhone: c.displayPhone ?? "",
      criar: false,
    });
    setErro(null);
    setEditando(c.id);
  }

  async function salvar() {
    setSalvando(true);
    setErro(null);
    try {
      const novo = editando === "novo";
      const res = await fetch(novo ? "/api/wa-accounts" : `/api/wa-accounts/${editando}`, {
        method: novo ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: form.label,
          instanceName: form.instanceName,
          instanceToken: form.instanceToken,
          displayPhone: form.displayPhone,
          create: novo && form.criar,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; account?: WaAccountApi };
      if (!data.ok) {
        setErro(data.error ?? "Não foi possível salvar.");
        return;
      }
      setEditando(null);
      await carregar();
      if (novo && data.account) {
        setQrAberto(data.account.id);
        verificarConexao(data.account.id);
      }
    } finally {
      setSalvando(false);
    }
  }

  async function abrirQr(id: string) {
    setQrAberto(id);
    await verificarConexao(id);
  }

  async function desconectar(id: string) {
    if (!(await confirmar({ title: "Desconectar o celular deste número?", body: "Para voltar, é só ler o QR code de novo.", confirmLabel: "Desconectar" })))
      return;
    await fetch(`/api/wa-accounts/${id}/connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    await carregar();
  }

  async function remover(id: string) {
    if (!(await confirmar({ title: "Remover este número?", body: "A instância continua na Evolution e as conversas recebidas ficam salvas, mas não dá mais para responder por ele.", confirmLabel: "Remover número" })))
      return;
    await fetch(`/api/wa-accounts/${id}`, { method: "DELETE" });
    await carregar();
  }

  const qr = qrAberto ? conexao[qrAberto] : null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-[12px] font-semibold text-zinc-400">Números</label>
        {editando === null && (
          <button
            type="button"
            onClick={abrirNovo}
            className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-volt hover:underline"
          >
            <Plus className="h-3 w-3" />
            Adicionar número
          </button>
        )}
      </div>

      {contas === null ? (
        <p className="text-[12px] text-zinc-600">Carregando…</p>
      ) : contas.length === 0 && editando === null ? (
        <p className="rounded-xl border border-dashed border-white/[0.12] px-4 py-3 text-[12.5px] text-zinc-500">
          Nenhum número ainda. Clique em “Adicionar número”.
        </p>
      ) : (
        <div className="space-y-2">
          {contas.map((c) => {
            const cx = conexao[c.id];
            const st = cx?.state ?? c.connectionState ?? "unknown";
            const rotulo = ESTADO_LABEL[st] ?? ESTADO_LABEL.unknown;
            return (
              <div
                key={c.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.09] bg-ink px-4 py-3"
              >
                <Phone className="h-4 w-4 shrink-0 text-volt" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-zinc-100">{c.label}</p>
                  <p className="truncate font-mono text-[11.5px] text-zinc-500">
                    {c.instanceName ? (
                      <>
                        {c.displayPhone ?? "sem número ainda"} · instância {c.instanceName}
                      </>
                    ) : (
                      <span className="text-amber-300">
                        Conta antiga da Meta — edite e informe a instância da Evolution
                      </span>
                    )}
                  </p>
                  {c.instanceName && (
                    <p className="mt-1 text-[11px] font-semibold">
                      {cx?.estado === "erro" ? (
                        <span className="text-rose-400">{cx.erro}</span>
                      ) : (
                        <span className={rotulo.className}>{rotulo.label}</span>
                      )}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {c.instanceName && st !== "open" && (
                    <button
                      type="button"
                      onClick={() => abrirQr(c.id)}
                      title="Conectar celular (QR code)"
                      className="rounded-lg border border-white/[0.08] p-2 text-zinc-400 transition-colors hover:border-volt/40 hover:text-volt"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {c.instanceName && st === "open" && (
                    <button
                      type="button"
                      onClick={() => desconectar(c.id)}
                      title="Desconectar celular"
                      className="rounded-lg border border-white/[0.08] p-2 text-zinc-400 transition-colors hover:border-rose-400/40 hover:text-rose-300"
                    >
                      <Unplug className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {c.instanceName && (
                    <button
                      type="button"
                      onClick={() => verificarConexao(c.id)}
                      disabled={cx?.estado === "carregando"}
                      title="Atualizar estado da conexão"
                      className="rounded-lg border border-white/[0.08] p-2 text-zinc-400 transition-colors hover:border-volt/40 hover:text-volt disabled:opacity-50"
                    >
                      {cx?.estado === "carregando" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => abrirEdicao(c)}
                    title="Editar"
                    className="rounded-lg border border-white/[0.08] p-2 text-zinc-400 transition-colors hover:border-volt/40 hover:text-volt"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remover(c.id)}
                    title="Remover"
                    className="rounded-lg border border-white/[0.08] p-2 text-zinc-400 transition-colors hover:border-rose-400/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {qrAberto && (
        <div className="rounded-xl border border-volt/25 bg-volt/[0.04] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-bold text-zinc-100">Conectar o celular</p>
              <p className="mt-1 text-[12px] leading-relaxed text-zinc-400">
                No WhatsApp do celular: Configurações → Aparelhos conectados → Conectar um aparelho,
                e aponte para o código. Ele se renova sozinho.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQrAberto(null)}
              title="Fechar"
              className="shrink-0 rounded-lg p-1.5 text-zinc-500 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex flex-col items-center gap-2">
            {!qr || qr.estado === "carregando" ? (
              <Loader2 className="my-10 h-6 w-6 animate-spin text-zinc-500" />
            ) : qr.estado === "erro" ? (
              <p className="text-[12px] text-rose-300">{qr.erro}</p>
            ) : qr.state === "open" ? (
              <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Conectado.
              </p>
            ) : qr.qrBase64 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr.qrBase64}
                alt="QR code para conectar o WhatsApp"
                className="h-56 w-56 rounded-lg bg-white p-2"
              />
            ) : (
              <p className="text-[12px] text-zinc-400">A Evolution ainda não gerou o QR code — aguarde alguns segundos.</p>
            )}
            {qr?.pairingCode && qr.state !== "open" && (
              <p className="text-[12px] text-zinc-400">
                Ou use o código de pareamento:{" "}
                <span className="font-mono font-bold tracking-widest text-zinc-100">{qr.pairingCode}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {editando !== null && (
        <div className="space-y-2.5 rounded-xl border border-volt/25 bg-volt/[0.04] p-4">
          <input
            value={form.label}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                label: e.target.value,
                // Sugere o nome da instância enquanto ninguém mexeu nele.
                instanceName:
                  editando === "novo" && (!f.instanceName || f.instanceName === slugInstancia(f.label))
                    ? slugInstancia(e.target.value)
                    : f.instanceName,
              }))
            }
            placeholder="Nome (ex.: Brasil, Portugal)"
            className="w-full rounded-lg border border-white/[0.09] bg-ink px-3.5 py-2.5 text-[12.5px] text-zinc-100 outline-none focus:border-volt/50"
          />
          {editando === "novo" && (
            <div className="grid grid-cols-2 gap-2 text-[12px]">
              {[
                { v: true, t: "Criar instância nova" },
                { v: false, t: "Usar instância existente" },
              ].map((o) => (
                <button
                  key={String(o.v)}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, criar: o.v }))}
                  className={`rounded-lg border px-3 py-2 font-semibold transition-colors ${
                    form.criar === o.v
                      ? "border-volt/50 bg-volt/10 text-volt"
                      : "border-white/[0.09] text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {o.t}
                </button>
              ))}
            </div>
          )}
          <input
            value={form.instanceName}
            onChange={(e) => setForm((f) => ({ ...f, instanceName: e.target.value.replace(/\s+/g, "-") }))}
            placeholder="Nome da instância na Evolution (ex.: kreativ-brasil)"
            className="w-full rounded-lg border border-white/[0.09] bg-ink px-3.5 py-2.5 font-mono text-[12.5px] text-zinc-100 outline-none focus:border-volt/50"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              value={form.instanceToken}
              onChange={(e) => setForm((f) => ({ ...f, instanceToken: e.target.value }))}
              placeholder={
                editando === "novo"
                  ? form.criar
                    ? "API key da instância (gerada sozinha)"
                    : "API key da instância (opcional)"
                  : "API key da instância — em branco mantém"
              }
              disabled={editando === "novo" && form.criar}
              className="w-full rounded-lg border border-white/[0.09] bg-ink px-3.5 py-2.5 font-mono text-[12.5px] text-zinc-100 outline-none focus:border-volt/50 disabled:opacity-50"
            />
            <input
              value={form.displayPhone}
              onChange={(e) => setForm((f) => ({ ...f, displayPhone: e.target.value }))}
              placeholder="+55 11 3042-0065 (opcional)"
              className="w-full rounded-lg border border-white/[0.09] bg-ink px-3.5 py-2.5 font-mono text-[12.5px] text-zinc-100 outline-none focus:border-volt/50"
            />
          </div>
          {erro && <p className="text-[12px] text-rose-300">{erro}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={salvar}
              disabled={salvando}
              className="inline-flex items-center gap-1.5 rounded-full bg-volt px-3.5 py-2 text-[12px] font-bold text-onvolt disabled:opacity-50"
            >
              {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              {editando === "novo" && form.criar ? "Criar e conectar" : "Salvar"}
            </button>
            <button
              type="button"
              onClick={() => setEditando(null)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] px-3.5 py-2 text-[12px] font-semibold text-zinc-400 hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PlainInput({
  label,
  hint,
  value,
  onChange,
  fromEnv,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  fromEnv?: boolean;
}) {
  return (
    <div>
      <label className="text-[12px] font-semibold text-zinc-400">
        {label}
        {fromEnv && <span className="ml-2 text-[10.5px] font-normal text-zinc-600">(via ambiente)</span>}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-ink px-4 py-3 font-mono text-[12.5px] text-zinc-100 outline-none focus:border-volt/50"
      />
      <p className="mt-1 text-[11.5px] text-zinc-600">{hint}</p>
    </div>
  );
}

function CopyRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-white/[0.08] bg-ink px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-600">
          {label}
        </div>
        <div className="truncate font-mono text-[11.5px] text-zinc-300">{value}</div>
      </div>
      <button
        type="button"
        onClick={onCopy}
        className="shrink-0 rounded-lg border border-white/[0.08] p-2 text-zinc-400 transition-colors hover:border-volt/40 hover:text-volt"
        aria-label={`Copiar ${label}`}
      >
        {copied ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-volt" />
        ) : (
          <ClipboardCopy className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}

function StatusChip({
  label,
  active,
  detail,
}: {
  label: string;
  active: boolean;
  detail: string;
}) {
  return (
    <div
      className={`rounded-xl border px-4 py-3.5 ${
        active
          ? "border-volt/25 bg-volt/[0.05]"
          : "border-white/[0.07] bg-white/[0.02]"
      }`}
    >
      <div className="flex items-center gap-2 text-[13px] font-bold text-zinc-100">
        <span
          className={`h-2 w-2 rounded-full ${active ? "bg-volt" : "bg-zinc-600"}`}
        />
        {label}
      </div>
      <div className="mt-1 text-[11.5px] text-zinc-500">{detail}</div>
    </div>
  );
}

/** Quem emite: nome, morada, e-mail, nº fiscal e dados para pagamento (IBAN/BIC em euro, Pix em real). */
function DadosFaturacao() {
  const avisar = useToast();
  const [e, setE] = useState<Emissor | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/settings/issuer", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { emissor?: Emissor }) => setE(desmembrarMorada(d.emissor ?? { ...EMISSOR_VAZIO })))
      .catch(() => setE({ ...EMISSOR_VAZIO }));
  }, []);
  if (!e) return <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" />;

  const campo = "mt-1.5 h-10 w-full rounded-[10px] border border-white/[0.14] bg-panel px-3 text-[13.5px] text-zinc-100 outline-none focus:border-volt/50";
  const rotulo = "text-[12.5px] font-semibold text-zinc-200";
  const set = (k: keyof Emissor, v: string) => setE((x) => (x ? { ...x, [k]: v } : x));

  async function salvar() {
    setSalvando(true);
    setErro(null);
    const res = await fetch("/api/settings/issuer", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(e),
    });
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; emissor?: Emissor };
    setSalvando(false);
    if (!d.ok) {
      setErro(d.error ?? "Não foi possível salvar.");
      return;
    }
    if (d.emissor) setE(desmembrarMorada(d.emissor));
    avisar("Dados de faturação salvos");
  }

  return (
    <div className="space-y-3">
      <label className="block">
        <span className={rotulo}>Texto abaixo do logo</span>
        <input
          value={e.assinatura}
          onChange={(ev) => set("assinatura", ev.target.value)}
          maxLength={120}
          placeholder={ASSINATURA_PADRAO}
          className={campo}
        />
        <span className="mt-1 block text-[11.5px] text-zinc-500">Vazio = “{ASSINATURA_PADRAO}”.</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={rotulo}>Nome ou razão social</span>
          <input value={e.nome} onChange={(ev) => set("nome", ev.target.value)} placeholder="Seu nome completo" className={campo} />
        </label>
        <label className="block">
          <span className={rotulo}>E-mail</span>
          <input value={e.email} onChange={(ev) => set("email", ev.target.value)} placeholder="contato@seudominio.com" className={campo} />
        </label>
      </div>
      {/* Kreativ.ae - Digital Agency — Endereço desmembrado: sai no Emitente na mesma ordem do Destinatário. */}
      <label className="block">
        <span className={rotulo}>Endereço</span>
        <input value={e.endereco} onChange={(ev) => set("endereco", ev.target.value)} placeholder="Rua, número" className={campo} />
      </label>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="block">
          <span className={rotulo}>{e.pais === "PT" ? "Código postal" : "CEP"}</span>
          <input value={e.codigoPostal} onChange={(ev) => set("codigoPostal", ev.target.value)} placeholder={e.pais === "PT" ? "0000-000" : "00000-000"} className={campo} />
        </label>
        <label className="block">
          <span className={rotulo}>Cidade</span>
          <input value={e.cidade} onChange={(ev) => set("cidade", ev.target.value)} className={campo} />
        </label>
        <label className="block">
          <span className={rotulo}>{e.pais === "PT" ? "Distrito" : "Estado"}</span>
          <input value={e.estado} onChange={(ev) => set("estado", ev.target.value)} className={campo} />
        </label>
        <label className="block">
          <span className={rotulo}>País</span>
          <select value={e.pais || "BR"} onChange={(ev) => set("pais", ev.target.value)} className={campo}>
            <option value="BR">Brasil</option>
            <option value="PT">Portugal</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className={rotulo}>Nº fiscal (opcional)</span>
        <input value={e.documento} onChange={(ev) => set("documento", ev.target.value)} placeholder="Ex.: NIF 123456789 ou CPF 000.000.000-00" className={campo} />
      </label>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <label className="block">
          <span className={rotulo}>IBAN (orçamentos em euro)</span>
          <input
            value={e.iban}
            onChange={(ev) => set("iban", ev.target.value)}
            onBlur={() => set("iban", formatarIban(e.iban))}
            placeholder="PT50 0000 0000 0000 0000 0000 0"
            className={`${campo} font-mono`}
          />
        </label>
        <label className="block">
          <span className={rotulo}>BIC / SWIFT</span>
          <input value={e.bic} onChange={(ev) => set("bic", ev.target.value)} placeholder="XXXXPTPL" className={`${campo} font-mono uppercase`} />
        </label>
      </div>
      <label className="block">
        <span className={rotulo}>Chave Pix (orçamentos em real)</span>
        <input value={e.pix} onChange={(ev) => set("pix", ev.target.value)} placeholder="E-mail, telefone, CPF/CNPJ ou chave aleatória" className={campo} />
      </label>
      <div className="border-t border-white/[0.06] pt-3">
        <span className={rotulo}>Número dos novos orçamentos</span>
        <div role="radiogroup" aria-label="Número dos novos orçamentos" className="mt-1.5 grid gap-2 sm:grid-cols-2">
          {(
            [
              ["aleatoria", "Aleatório", "#0472 — sorteado de 0001 a 0999, sem repetir"],
              ["sequencial", "Sequencial", "ORC-0001, ORC-0002…"],
            ] as const
          ).map(([v, t, d]) => {
            const on = e.numeracaoOrcamento === v;
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setE((x) => (x ? { ...x, numeracaoOrcamento: v } : x))}
                className={`rounded-[10px] border p-3 text-left transition-colors ${
                  on ? "border-volt/60 bg-volt/[0.06]" : "border-white/[0.12] hover:border-white/25"
                }`}
              >
                <span className="block text-[13px] font-semibold text-zinc-100">{t}</span>
                <span className="block font-mono text-[11.5px] text-zinc-500">{d}</span>
              </button>
            );
          })}
        </div>
        <span className="mt-1 block text-[11.5px] text-zinc-500">
          Em qualquer orçamento dá para digitar um número seu: clique no número, no topo do editor.
        </span>
      </div>
      <div className="grid gap-3 border-t border-white/[0.06] pt-3 sm:grid-cols-2">
        <label className="block">
          <span className={rotulo}>Prefixo das faturas</span>
          <input
            value={e.prefixoFatura}
            onChange={(ev) => set("prefixoFatura", ev.target.value)}
            maxLength={12}
            placeholder="KR"
            className={`${campo} font-mono`}
          />
          <span className="mt-1 block text-[11.5px] text-zinc-500">
            Ex.: KR → #KR{Number(e.proximaFatura) || 1}. Vazio = FT-0001.
          </span>
        </label>
        <label className="block">
          <span className={rotulo}>Continuar a numeração a partir de</span>
          <input
            value={e.proximaFatura}
            onChange={(ev) => set("proximaFatura", ev.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            placeholder="1"
            className={`${campo} font-mono`}
          />
          <span className="mt-1 block text-[11.5px] text-zinc-500">
            Para seguir a sua sequência atual. Nunca reaproveita um número já usado.
          </span>
        </label>
      </div>
      {erro && <p className="text-[12.5px] text-rose-300">{erro}</p>}
      <div className="flex justify-end">
        <button type="button" onClick={salvar} disabled={salvando} className="kr-btn kr-btn-pri">
          {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Salvar dados
        </button>
      </div>
    </div>
  );
}
