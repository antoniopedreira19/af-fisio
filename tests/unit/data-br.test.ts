import { describe, expect, it } from "vitest";

import { formatarDataCurta, formatarDataHora, formatarHora } from "../../src/lib/data-br";

describe("formatarDataHora", () => {
  it("formata ISO em pt-BR com fuso Sao Paulo", () => {
    const resultado = formatarDataHora("2026-10-06T17:00:00Z");
    // 17:00 UTC = 14:00 em America/Sao_Paulo (sem horario de verao)
    expect(resultado).toContain("06/10/2026");
    expect(resultado).toContain("14:00");
  });
});

describe("formatarDataCurta", () => {
  it("so a data", () => {
    expect(formatarDataCurta("2026-10-06T17:00:00Z")).toBe("06/10/2026");
  });
});

describe("formatarHora", () => {
  it("so a hora", () => {
    expect(formatarHora("2026-10-06T17:00:00Z")).toBe("14:00");
  });
});
