/**
 * Regras da agenda sem banco: tipos, validação, conflito de horário,
 * arrumação dos blocos na semana e a mensagem de confirmação pro contato.
 */

export const KINDS = [
  { key: "meeting", label: "Reunião", cor: "sky" },
  { key: "call", label: "Ligação", cor: "violet" },
  { key: "visit", label: "Visita", cor: "amber" },
  { key: "delivery", label: "Entrega", cor: "volt" },
  { key: "task", label: "Tarefa", cor: "zinc" },
] as const;
export type Kind = (typeof KINDS)[number]["key"];

export const APPT_STATUSES = [
  { key: "scheduled", label: "Agendado" },
  { key: "done", label: "Realizado" },
  { key: "cancelled", label: "Cancelado" },
] as const;
export type ApptStatus = (typeof APPT_STATUSES)[number]["key"];

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_DURACAO_MS = 14 * 24 * 60 * 60 * 1000;

export interface CamposCompromisso {
  title: string;
  kind: Kind;
  status: ApptStatus;
  startsAt: Date;
  endsAt: Date;
  location: string | null;
  meetingUrl: string | null;
  notes: string | null;
  clientId: string | null;
  leadId: string | null;
  quoteId: string | null;
}

function texto(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}
function idOpcional(v: unknown): string | null | undefined {
  if (v === null || v === "") return null;
  if (typeof v === "string" && RE_UUID.test(v)) return v;
  return undefined; // inválido
}
function data(v: unknown): Date | null {
  if (typeof v !== "string" && !(v instanceof Date)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Valida o que vem do formulário. `parcial` (PATCH) aceita só os campos
 * enviados; `atual` completa início/fim pra checar a ordem dos dois.
 */
export function lerCompromisso(
  body: Record<string, unknown>,
  opts: { parcial?: boolean; atual?: { startsAt: Date; endsAt: Date } } = {},
): { ok: true; campos: Partial<CamposCompromisso> } | { ok: false; error: string } {
  const tem = (k: string) => !opts.parcial || k in body;
  const c: Partial<CamposCompromisso> = {};

  if (tem("title")) {
    const t = texto(body.title, 200);
    if (!t) return { ok: false, error: "Dê um título ao compromisso." };
    c.title = t;
  }
  if (tem("kind")) {
    const k = KINDS.find((x) => x.key === body.kind)?.key;
    if (!k && body.kind !== undefined) return { ok: false, error: "Tipo inválido." };
    c.kind = k ?? "meeting";
  }
  if ("status" in body) {
    const s = APPT_STATUSES.find((x) => x.key === body.status)?.key;
    if (!s) return { ok: false, error: "Status inválido." };
    c.status = s;
  }
  if (tem("startsAt")) {
    const d = data(body.startsAt);
    if (!d) return { ok: false, error: "Início inválido." };
    c.startsAt = d;
  }
  if (tem("endsAt")) {
    const d = data(body.endsAt);
    if (!d) return { ok: false, error: "Fim inválido." };
    c.endsAt = d;
  }
  const ini = c.startsAt ?? opts.atual?.startsAt;
  const fim = c.endsAt ?? opts.atual?.endsAt;
  if (ini && fim) {
    if (fim <= ini) return { ok: false, error: "O fim precisa ser depois do início." };
    if (fim.getTime() - ini.getTime() > MAX_DURACAO_MS)
      return { ok: false, error: "Compromisso com mais de 14 dias." };
  }
  for (const k of ["location", "notes"] as const)
    if (k in body) c[k] = texto(body[k], k === "notes" ? 4000 : 300);
  if ("meetingUrl" in body) {
    const u = texto(body.meetingUrl, 500);
    if (u && !/^https?:\/\/\S+$/i.test(u)) return { ok: false, error: "Link da reunião inválido (use https://…)." };
    c.meetingUrl = u;
  }
  for (const k of ["clientId", "leadId", "quoteId"] as const) {
    if (!(k in body)) continue;
    const v = idOpcional(body[k]);
    if (v === undefined) return { ok: false, error: "Vínculo inválido." };
    c[k] = v;
  }
  if (!opts.parcial) {
    c.status ??= "scheduled";
    c.location ??= null;
    c.meetingUrl ??= null;
    c.notes ??= null;
    c.clientId ??= null;
    c.leadId ??= null;
    c.quoteId ??= null;
  }
  return { ok: true, campos: c };
}

export interface Intervalo {
  id: string;
  startsAt: Date | string;
  endsAt: Date | string;
  status?: string;
}

const ms = (d: Date | string) => new Date(d).getTime();

/** Compromissos agendados que se sobrepõem ao intervalo (encostar não conta). */
export function conflitos<T extends Intervalo>(
  lista: T[],
  alvo: { id?: string | null; startsAt: Date | string; endsAt: Date | string },
): T[] {
  const a0 = ms(alvo.startsAt);
  const a1 = ms(alvo.endsAt);
  return lista.filter(
    (e) =>
      e.id !== alvo.id &&
      (e.status ?? "scheduled") === "scheduled" &&
      ms(e.startsAt) < a1 &&
      ms(e.endsAt) > a0,
  );
}

/** Segunda-feira 00:00 (hora local) da semana de `d`. */
export function inicioDaSemana(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dia = (r.getDay() + 6) % 7; // seg=0 … dom=6
  r.setDate(r.getDate() - dia);
  return r;
}

export function somarDias(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/**
 * Distribui blocos que se sobrepõem lado a lado num dia (como o Google
 * Agenda): cada bloco ganha `col` e `cols` (quantas colunas o grupo usa).
 */
export function organizarColunas<T extends Intervalo>(lista: T[]): (T & { col: number; cols: number })[] {
  const ord = [...lista].sort((a, b) => ms(a.startsAt) - ms(b.startsAt) || ms(b.endsAt) - ms(a.endsAt));
  const out: (T & { col: number; cols: number })[] = [];
  let grupo: (T & { col: number; cols: number })[] = [];
  let fimGrupo = -Infinity;
  const fechar = () => {
    const cols = Math.max(1, ...grupo.map((g) => g.col + 1));
    for (const g of grupo) g.cols = cols;
    out.push(...grupo);
    grupo = [];
  };
  for (const e of ord) {
    if (ms(e.startsAt) >= fimGrupo && grupo.length) fechar();
    const fins: number[] = [];
    for (const g of grupo) fins[g.col] = Math.max(fins[g.col] ?? -Infinity, ms(g.endsAt));
    let col = fins.findIndex((f) => f <= ms(e.startsAt));
    if (col === -1) col = fins.length;
    grupo.push({ ...e, col, cols: 1 });
    fimGrupo = Math.max(fimGrupo, ms(e.endsAt));
  }
  if (grupo.length) fechar();
  return out;
}

export function fusoDoPais(country: string | null | undefined): string {
  return country === "PT" ? "Europe/Lisbon" : "America/Sao_Paulo";
}

/** "terça, 16/12 às 14h30" no fuso do contato. */
export function horarioParaContato(d: Date | string, country: string | null | undefined): string {
  const tz = fusoDoPais(country);
  const loc = country === "PT" ? "pt-PT" : "pt-BR";
  const dt = new Date(d);
  const dia = new Intl.DateTimeFormat(loc, { timeZone: tz, weekday: "long" }).format(dt);
  const data = new Intl.DateTimeFormat(loc, { timeZone: tz, day: "2-digit", month: "2-digit" }).format(dt);
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(dt)
    .reduce<Record<string, string>>((a, x) => ((a[x.type] = x.value), a), {});
  const hora = p.minute === "00" ? `${Number(p.hour)}h` : `${Number(p.hour)}h${p.minute}`;
  return `${dia.replace("-feira", "")}, ${data} às ${hora}`;
}

/** Mensagem de confirmação/lembrete pronta pro WhatsApp. */
export function mensagemLembrete(o: {
  nome: string | null;
  kind: Kind | string;
  title: string;
  startsAt: Date | string;
  country: string | null | undefined;
  location: string | null;
  meetingUrl: string | null;
}): string {
  const ola = o.nome ? `Olá, ${o.nome}!` : "Olá!";
  const oque =
    o.kind === "call"
      ? "nossa ligação"
      : o.kind === "visit"
        ? "nossa visita"
        : o.kind === "delivery"
          ? "a entrega"
          : "nossa reunião";
  const linhas = [`${ola} Passando para confirmar ${oque} (${o.title}) ${horarioParaContato(o.startsAt, o.country)}.`];
  if (o.meetingUrl) linhas.push(`Link: ${o.meetingUrl}`);
  else if (o.location) linhas.push(`Local: ${o.location}`);
  linhas.push("Se precisar remarcar, é só avisar por aqui.");
  return linhas.join("\n");
}
