import { describe, expect, it } from "vitest";

import { calcularRepasseMaster } from "../../src/modules/payouts/domain/calcular-repasse-master";

describe("calcularRepasseMaster", () => {
  it("156.34 × 60% = 93.80", () => {
    expect(calcularRepasseMaster({ liquido: 156.34, percentual_master: 60 })).toBe(93.8);
  });
  it("200 × 50% = 100", () => {
    expect(calcularRepasseMaster({ liquido: 200, percentual_master: 50 })).toBe(100);
  });
  it("qualquer × 0 = 0", () => {
    expect(calcularRepasseMaster({ liquido: 999, percentual_master: 0 })).toBe(0);
  });
  it("100 × 100% = 100", () => {
    expect(calcularRepasseMaster({ liquido: 100, percentual_master: 100 })).toBe(100);
  });
});
