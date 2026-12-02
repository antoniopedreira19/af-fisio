import { describe, expect, it } from "vitest";

import { turnosNoMes } from "../../src/modules/therapists/domain/fisio-stats";

describe("turnosNoMes", () => {
  it("conta apenas turnos do mês/ano informado", () => {
    const amostra = [
      { data: "2026-11-30" },
      { data: "2026-12-01" },
      { data: "2026-12-15" },
      { data: "2026-12-31" },
      { data: "2027-01-01" },
    ];
    expect(turnosNoMes(amostra, { ano: 2026, mes: 12 })).toBe(3);
  });

  it("vazio retorna 0", () => {
    expect(turnosNoMes([], { ano: 2026, mes: 12 })).toBe(0);
  });
});
