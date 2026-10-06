import { describe, expect, it } from "vitest";

import { calcularFim, conflita } from "../../src/modules/scheduling/domain/conflito";

describe("calcularFim", () => {
  it("adiciona duracao em minutos", () => {
    const inicio = new Date("2026-10-06T14:00:00Z");
    expect(calcularFim(inicio, 50).toISOString()).toBe("2026-10-06T14:50:00.000Z");
  });

  it("atravessa hora cheia", () => {
    const inicio = new Date("2026-10-06T13:50:00Z");
    expect(calcularFim(inicio, 20).toISOString()).toBe("2026-10-06T14:10:00.000Z");
  });

  it("nao muta o input", () => {
    const inicio = new Date("2026-10-06T14:00:00Z");
    calcularFim(inicio, 50);
    expect(inicio.toISOString()).toBe("2026-10-06T14:00:00.000Z");
  });
});

describe("conflita", () => {
  const base = {
    inicio: new Date("2026-10-06T14:00:00Z"),
    fim: new Date("2026-10-06T15:00:00Z"),
  };

  it("sobreposicao total", () => {
    expect(conflita(base, base)).toBe(true);
  });

  it("sobreposicao parcial no inicio", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T14:30:00Z"),
        fim: new Date("2026-10-06T15:30:00Z"),
      }),
    ).toBe(true);
  });

  it("sobreposicao parcial no fim", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T13:30:00Z"),
        fim: new Date("2026-10-06T14:30:00Z"),
      }),
    ).toBe(true);
  });

  it("adjacente nao conflita", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T15:00:00Z"),
        fim: new Date("2026-10-06T16:00:00Z"),
      }),
    ).toBe(false);
  });

  it("totalmente antes nao conflita", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T12:00:00Z"),
        fim: new Date("2026-10-06T13:00:00Z"),
      }),
    ).toBe(false);
  });
});
