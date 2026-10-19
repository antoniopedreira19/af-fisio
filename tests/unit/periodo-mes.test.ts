import { describe, expect, it } from "vitest";

import { inicioFimDoMes } from "../../src/modules/payouts/domain/periodo-mes";

describe("inicioFimDoMes", () => {
  it("outubro/2026 começa em 2026-10-01T03:00:00Z (00h BRT)", () => {
    const { inicio, fim } = inicioFimDoMes(10, 2026);
    expect(inicio.toISOString()).toBe("2026-10-01T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
  it("fevereiro bissexto 2024", () => {
    const { inicio, fim } = inicioFimDoMes(2, 2024);
    expect(inicio.toISOString()).toBe("2024-02-01T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2024-03-01T03:00:00.000Z");
  });
  it("fim do ano cruza pra janeiro seguinte", () => {
    const { fim } = inicioFimDoMes(12, 2026);
    expect(fim.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });
});
