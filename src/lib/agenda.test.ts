import { describe, expect, it } from "vitest";
import {
  conflitos,
  horarioParaContato,
  inicioDaSemana,
  lerCompromisso,
  mensagemLembrete,
  organizarColunas,
} from "./agenda";

const iso = (s: string) => new Date(s).toISOString();

describe("lerCompromisso", () => {
  const base = { title: "Reunião de briefing", startsAt: iso("2026-12-15T13:00:00Z"), endsAt: iso("2026-12-15T14:00:00Z") };
  it("aceita o básico com padrões", () => {
    const r = lerCompromisso(base);
    expect(r.ok && r.campos).toMatchObject({ kind: "meeting", status: "scheduled", clientId: null });
  });
  it("recusa fim antes do início e duração absurda", () => {
    expect(lerCompromisso({ ...base, endsAt: base.startsAt })).toMatchObject({ ok: false });
    expect(lerCompromisso({ ...base, endsAt: iso("2027-02-01T00:00:00Z") })).toMatchObject({
      ok: false,
      error: "Compromisso com mais de 14 dias.",
    });
  });
  it("valida vínculos, tipo e link", () => {
    expect(lerCompromisso({ ...base, clientId: "x" })).toMatchObject({ ok: false, error: "Vínculo inválido." });
    expect(lerCompromisso({ ...base, kind: "festa" })).toMatchObject({ ok: false, error: "Tipo inválido." });
    expect(lerCompromisso({ ...base, meetingUrl: "meet.google.com/abc" })).toMatchObject({ ok: false });
    expect(lerCompromisso({ ...base, clientId: "" })).toMatchObject({ ok: true });
  });
  it("parcial checa a ordem contra o atual", () => {
    const atual = { startsAt: new Date(base.startsAt), endsAt: new Date(base.endsAt) };
    expect(lerCompromisso({ startsAt: iso("2026-12-15T15:00:00Z") }, { parcial: true, atual })).toMatchObject({ ok: false });
    const r = lerCompromisso({ status: "done" }, { parcial: true, atual });
    expect(r.ok && r.campos).toEqual({ status: "done" });
  });
});

describe("conflitos", () => {
  const lista = [
    { id: "a", startsAt: iso("2026-12-15T13:00:00Z"), endsAt: iso("2026-12-15T14:00:00Z") },
    { id: "b", startsAt: iso("2026-12-15T14:00:00Z"), endsAt: iso("2026-12-15T15:00:00Z") },
    { id: "c", startsAt: iso("2026-12-15T13:30:00Z"), endsAt: iso("2026-12-15T13:45:00Z"), status: "cancelled" },
  ];
  it("pega sobreposição, ignora encostado, cancelado e ele mesmo", () => {
    expect(conflitos(lista, { startsAt: iso("2026-12-15T13:30:00Z"), endsAt: iso("2026-12-15T14:00:00Z") }).map((e) => e.id)).toEqual(["a"]);
    expect(conflitos(lista, { id: "a", startsAt: lista[0].startsAt, endsAt: lista[0].endsAt })).toEqual([]);
  });
});

it("inicioDaSemana é segunda 00:00", () => {
  const d = inicioDaSemana(new Date(2026, 11, 13, 15)); // domingo
  expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 7, 0]);
  expect(inicioDaSemana(new Date(2026, 11, 7, 9)).getDate()).toBe(7);
});

it("organizarColunas põe sobrepostos lado a lado", () => {
  const r = organizarColunas([
    { id: "a", startsAt: iso("2026-12-15T13:00:00Z"), endsAt: iso("2026-12-15T15:00:00Z") },
    { id: "b", startsAt: iso("2026-12-15T13:30:00Z"), endsAt: iso("2026-12-15T14:00:00Z") },
    { id: "c", startsAt: iso("2026-12-15T14:00:00Z"), endsAt: iso("2026-12-15T14:30:00Z") },
    { id: "d", startsAt: iso("2026-12-15T16:00:00Z"), endsAt: iso("2026-12-15T17:00:00Z") },
  ]);
  const by = Object.fromEntries(r.map((e) => [e.id, [e.col, e.cols]]));
  expect(by).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2], d: [0, 1] });
});

describe("horário e mensagem pro contato", () => {
  const quando = "2026-12-15T17:30:00Z"; // 14h30 em Brasília, 17h30 em Lisboa
  it("usa o fuso do país", () => {
    expect(horarioParaContato(quando, "BR")).toBe("terça, 15/12 às 14h30");
    expect(horarioParaContato(quando, "PT")).toBe("terça, 15/12 às 17h30");
  });
  it("monta a confirmação", () => {
    const m = mensagemLembrete({
      nome: "Ana",
      kind: "meeting",
      title: "Briefing do site",
      startsAt: quando,
      country: "BR",
      location: null,
      meetingUrl: "https://meet.google.com/abc-defg-hij",
    });
    expect(m).toContain("Olá, Ana! Passando para confirmar nossa reunião (Briefing do site) terça, 15/12 às 14h30.");
    expect(m).toContain("Link: https://meet.google.com/abc-defg-hij");
  });
});
