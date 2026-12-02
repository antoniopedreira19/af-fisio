import { describe, expect, it } from "vitest";

import {
  calcularTaxaComparecimento,
  proximaConsulta,
} from "../../src/modules/patients/domain/paciente-stats";

describe("calcularTaxaComparecimento", () => {
  it("retorna null quando não há consultas computáveis", () => {
    expect(calcularTaxaComparecimento([])).toBeNull();
    expect(
      calcularTaxaComparecimento([{ status: "agendada" }, { status: "confirmada" }]),
    ).toBeNull();
  });

  it("calcula 1 realizada em 4 computáveis = 0.25", () => {
    const amostra = [
      { status: "concluida" },
      { status: "falta" },
      { status: "falta" },
      { status: "cancelada" },
    ];
    expect(calcularTaxaComparecimento(amostra)).toBeCloseTo(0.25);
  });
});

describe("proximaConsulta", () => {
  const agora = new Date("2026-12-02T10:00:00-03:00");
  it("retorna a primeira consulta futura ativa", () => {
    const amostra = [
      { inicio_em: "2026-12-01T10:00:00-03:00", status: "concluida" },
      { inicio_em: "2026-12-05T10:00:00-03:00", status: "cancelada" },
      { inicio_em: "2026-12-08T10:00:00-03:00", status: "agendada" },
      { inicio_em: "2026-12-10T10:00:00-03:00", status: "agendada" },
    ];
    expect(proximaConsulta(amostra, agora)?.inicio_em).toBe(
      "2026-12-08T10:00:00-03:00",
    );
  });

  it("retorna null quando não há futuras ativas", () => {
    expect(proximaConsulta([], agora)).toBeNull();
  });
});
