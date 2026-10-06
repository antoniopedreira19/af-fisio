import { describe, expect, it } from "vitest";

import { gerarRequestId } from "../../src/lib/correlation-id";

describe("gerarRequestId", () => {
  it("gera formato ABC-DEFG", () => {
    const id = gerarRequestId();
    expect(id).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{4}$/);
  });

  it("evita caracteres ambiguos", () => {
    for (let i = 0; i < 100; i += 1) {
      const id = gerarRequestId();
      expect(id).not.toMatch(/[OI01]/);
    }
  });
});
