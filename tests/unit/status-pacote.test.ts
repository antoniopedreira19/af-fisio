import { describe, it, expect } from "vitest";

import { calcularStatusPacote } from "../../src/modules/packages/domain/status-pacote";

describe("calcularStatusPacote", () => {
  it("retorna 'ativo' quando há vinculadas em andamento", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 5,
        concluidas: 2,
        canceladas: 0,
      }),
    ).toBe("ativo");
  });

  it("retorna 'concluido' quando todas as sessões foram concluídas", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 5,
        concluidas: 5,
        canceladas: 0,
      }),
    ).toBe("concluido");
  });

  it("retorna 'encerrado' quando todas terminais mas total não atingido", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 3,
        concluidas: 2,
        canceladas: 1,
      }),
    ).toBe("encerrado");
  });

  it("retorna 'ativo' no caso-limite (zero concluídas, zero canceladas, vinculadas < total)", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 3,
        concluidas: 0,
        canceladas: 0,
      }),
    ).toBe("ativo");
  });
});
