import { describe, it, expect } from "vitest";

import { calcularStatusCobranca } from "../../src/modules/billing/domain/status-cobranca";

describe("calcularStatusCobranca", () => {
  it("retorna 'cancelada' quando cancelada e sem alocação", () => {
    expect(
      calcularStatusCobranca({ valor: 250, cancelada: true, valorAlocadoAtivo: 0 }),
    ).toBe("cancelada");
  });

  it("retorna 'quitada' quando alocado = valor", () => {
    expect(
      calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 250 }),
    ).toBe("quitada");
  });

  it("retorna 'quitada' mesmo quando alocado > valor (defensivo)", () => {
    expect(
      calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 300 }),
    ).toBe("quitada");
  });

  it("retorna 'parcial' quando 0 < alocado < valor", () => {
    expect(
      calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 100 }),
    ).toBe("parcial");
  });

  it("retorna 'aberta' quando sem alocação e não cancelada", () => {
    expect(
      calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 0 }),
    ).toBe("aberta");
  });

  it("prioriza 'quitada' quando cancelada mas ainda tem alocação igual ao valor", () => {
    expect(
      calcularStatusCobranca({ valor: 250, cancelada: true, valorAlocadoAtivo: 250 }),
    ).toBe("quitada");
  });
});
