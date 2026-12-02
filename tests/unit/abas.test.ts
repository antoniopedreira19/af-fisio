import { describe, expect, it } from "vitest";

import { parsearAba } from "../../src/lib/abas";

const ABAS = ["visao-geral", "consultas", "financeiro"] as const;

describe("parsearAba", () => {
  it("retorna a aba quando o valor é válido", () => {
    expect(parsearAba("consultas", ABAS, "visao-geral")).toBe("consultas");
  });

  it("cai no fallback quando o valor é inválido", () => {
    expect(parsearAba("lixo", ABAS, "visao-geral")).toBe("visao-geral");
  });

  it("cai no fallback quando o valor é undefined", () => {
    expect(parsearAba(undefined, ABAS, "visao-geral")).toBe("visao-geral");
  });
});
