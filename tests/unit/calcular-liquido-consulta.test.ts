import { describe, expect, it } from "vitest";

import { calcularLiquidoConsulta } from "../../src/modules/payouts/domain/calcular-liquido-consulta";

describe("calcularLiquidoConsulta", () => {
  it("200 com 14.33 + 7.50 = 156.34", () => {
    expect(calcularLiquidoConsulta({ preco: 200, imposto_pct: 14.33, taxa_cartao_pct: 7.5 })).toBe(156.34);
  });
  it("100 sem descontos = 100", () => {
    expect(calcularLiquidoConsulta({ preco: 100, imposto_pct: 0, taxa_cartao_pct: 0 })).toBe(100);
  });
  it("preco 0 = 0", () => {
    expect(calcularLiquidoConsulta({ preco: 0, imposto_pct: 14.33, taxa_cartao_pct: 7.5 })).toBe(0);
  });
  it("soma de aliquotas > 100 lança", () => {
    expect(() => calcularLiquidoConsulta({ preco: 100, imposto_pct: 60, taxa_cartao_pct: 50 })).toThrow("aliquotas_invalidas");
  });
});
