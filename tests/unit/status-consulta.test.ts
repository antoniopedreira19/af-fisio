import { describe, expect, it } from "vitest";

import {
  STATUS_CONSULTA,
  STATUS_TERMINAIS,
  ehReversao,
  podeTransicionar,
} from "../../src/modules/scheduling/domain/status-consulta";

describe("podeTransicionar", () => {
  it("agendada -> confirmada", () => {
    expect(podeTransicionar("agendada", "confirmada")).toBe(true);
  });

  it("agendada -> concluida direto", () => {
    expect(podeTransicionar("agendada", "concluida")).toBe(true);
  });

  it("confirmada -> concluida", () => {
    expect(podeTransicionar("confirmada", "concluida")).toBe(true);
  });

  it("concluida -> cancelada e invalida", () => {
    expect(podeTransicionar("concluida", "cancelada")).toBe(false);
  });

  it("concluida -> agendada e reversao valida", () => {
    expect(podeTransicionar("concluida", "agendada")).toBe(true);
  });

  it("concluida -> confirmada e reversao valida", () => {
    expect(podeTransicionar("concluida", "confirmada")).toBe(true);
  });

  it("cancelada -> agendada e reversao valida", () => {
    expect(podeTransicionar("cancelada", "agendada")).toBe(true);
  });

  it("falta -> agendada e reversao valida", () => {
    expect(podeTransicionar("falta", "agendada")).toBe(true);
  });

  it("mesmo status para mesmo status e invalido", () => {
    for (const status of STATUS_CONSULTA) {
      expect(podeTransicionar(status, status)).toBe(false);
    }
  });

  it("cancelada -> concluida e invalido", () => {
    expect(podeTransicionar("cancelada", "concluida")).toBe(false);
  });
});

describe("ehReversao", () => {
  it("reconhece reversao de concluida", () => {
    expect(ehReversao("concluida", "agendada")).toBe(true);
    expect(ehReversao("concluida", "confirmada")).toBe(true);
  });

  it("reconhece reversao de cancelada e falta", () => {
    expect(ehReversao("cancelada", "agendada")).toBe(true);
    expect(ehReversao("falta", "agendada")).toBe(true);
  });

  it("transicao normal nao e reversao", () => {
    expect(ehReversao("agendada", "confirmada")).toBe(false);
    expect(ehReversao("confirmada", "concluida")).toBe(false);
  });
});

describe("STATUS_TERMINAIS", () => {
  it("inclui concluida, cancelada, falta", () => {
    expect([...STATUS_TERMINAIS].sort()).toEqual(["cancelada", "concluida", "falta"]);
  });
});
