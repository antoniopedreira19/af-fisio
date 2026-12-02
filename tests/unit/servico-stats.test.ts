import { describe, expect, it } from "vitest";

import {
  taxaDeConclusao,
  tendenciaMensal,
  ticketMedio,
} from "../../src/modules/services/domain/servico-stats";

describe("tendenciaMensal", () => {
  it("retorna 12 buckets ordenados do mais antigo ao mais recente", () => {
    const agora = new Date("2026-12-15T10:00:00-03:00");
    const amostra = [
      { concluida_em: "2026-12-10T10:00:00-03:00", status: "concluida" },
      { concluida_em: "2026-12-11T10:00:00-03:00", status: "concluida" },
      { concluida_em: "2026-11-02T10:00:00-03:00", status: "concluida" },
      { concluida_em: "2025-12-31T10:00:00-03:00", status: "concluida" },
      { concluida_em: null, status: "agendada" },
    ];
    const buckets = tendenciaMensal(amostra, agora);
    expect(buckets).toHaveLength(12);
    expect(buckets[11]).toBe(2);
    expect(buckets[10]).toBe(1);
    expect(buckets[0]).toBe(0);
  });
});

describe("taxaDeConclusao", () => {
  it("retorna null sem computáveis", () => {
    expect(taxaDeConclusao([{ status: "agendada" }])).toBeNull();
  });
  it("conta como taxa de comparecimento", () => {
    expect(
      taxaDeConclusao([
        { status: "concluida" },
        { status: "concluida" },
        { status: "falta" },
        { status: "cancelada" },
      ]),
    ).toBeCloseTo(0.5);
  });
});

describe("ticketMedio", () => {
  it("retorna null sem concluídas", () => {
    expect(ticketMedio([])).toBeNull();
    expect(ticketMedio([{ preco_cobrado: 100, status: "falta" }])).toBeNull();
  });
  it("faz média apenas de concluídas", () => {
    expect(
      ticketMedio([
        { preco_cobrado: 100, status: "concluida" },
        { preco_cobrado: 200, status: "concluida" },
        { preco_cobrado: 999, status: "falta" },
      ]),
    ).toBe(150);
  });
});
