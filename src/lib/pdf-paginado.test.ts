import { describe, expect, it } from "vitest";
import { cortes, type Faixa } from "./pdf-paginado";

const linhas = (n: number, h = 20): Faixa[] => Array.from({ length: n }, (_, i) => [i * h, i * h + h - 2]);

describe("cortes do PDF", () => {
  it("documento curto fica em uma página", () => expect(cortes(linhas(3), 60, 100)).toEqual([0]));
  it("nunca corta uma linha", () => {
    const f = linhas(50);
    const c = cortes(f, 1000, 95);
    for (const y of c) expect(f.some(([a, b]) => a < y && b > y)).toBe(false);
    for (let i = 1; i < c.length; i++) expect(c[i] - c[i - 1]).toBeLessThanOrEqual(95);
  });
  it("bloco maior que a página não trava", () => expect(cortes([[0, 500]], 500, 100)).toHaveLength(5));
});
