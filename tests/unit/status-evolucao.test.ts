import { describe, it, expect } from "vitest";

import { calcularStatusEvolucao } from "../../src/modules/clinical/domain/status-evolucao";

describe("calcularStatusEvolucao", () => {
  it("retorna 'pendente' quando corpo vazio e não removida", () => {
    expect(calcularStatusEvolucao({ corpo: "", removido_em: null })).toBe("pendente");
  });

  it("retorna 'preenchida' quando corpo tem conteúdo e não removida", () => {
    expect(
      calcularStatusEvolucao({ corpo: "Mobilização grau 3.", removido_em: null }),
    ).toBe("preenchida");
  });

  it("retorna 'removida' quando removido_em preenchido (mesmo com corpo)", () => {
    expect(
      calcularStatusEvolucao({ corpo: "qualquer", removido_em: "2026-10-14T10:00:00Z" }),
    ).toBe("removida");
  });

  it("retorna 'removida' também quando removida e corpo vazio", () => {
    expect(
      calcularStatusEvolucao({ corpo: "", removido_em: "2026-10-14T10:00:00Z" }),
    ).toBe("removida");
  });
});
