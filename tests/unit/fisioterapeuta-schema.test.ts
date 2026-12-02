import { describe, expect, it } from "vitest";

import { fisioterapeutaSchemaCriar } from "../../src/modules/therapists/domain/fisioterapeuta-schema";

const base = {
  idempotency_key: "3a7f3b4e-0c3e-4b7a-8e82-6b4b2b2a9c1d",
  nome_completo: "Dr. João Silva",
};

describe("fisioterapeutaSchemaCriar", () => {
  it("aceita so com nome", () => {
    expect(fisioterapeutaSchemaCriar.safeParse(base).success).toBe(true);
  });

  it("aplica defaults de valor_turno e percentual_consulta", () => {
    const r = fisioterapeutaSchemaCriar.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.valor_turno).toBe(70);
      expect(r.data.percentual_consulta).toBe(0);
    }
  });

  it("rejeita percentual_consulta > 100", () => {
    const r = fisioterapeutaSchemaCriar.safeParse({
      ...base,
      percentual_consulta: "150",
    });
    expect(r.success).toBe(false);
  });
});
