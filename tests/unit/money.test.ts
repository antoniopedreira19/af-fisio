import { describe, expect, it } from "vitest";

import { formatarMoeda, parseMoedaInput } from "../../src/lib/money";

describe("formatarMoeda", () => {
  it("180 -> R$ 180,00", () => {
    expect(formatarMoeda(180)).toContain("180,00");
  });

  it("1234.56 -> R$ 1.234,56", () => {
    expect(formatarMoeda(1234.56)).toContain("1.234,56");
  });

  it("0 -> R$ 0,00", () => {
    expect(formatarMoeda(0)).toContain("0,00");
  });
});

describe("parseMoedaInput", () => {
  it("R$ 1.234,56 -> 1234.56", () => {
    expect(parseMoedaInput("R$ 1.234,56")).toBe(1234.56);
  });

  it("180 -> 180", () => {
    expect(parseMoedaInput("180")).toBe(180);
  });

  it("texto invalido lanca", () => {
    expect(() => parseMoedaInput("abc")).toThrow();
  });
});
