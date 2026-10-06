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

  it("aceita user_id uuid", () => {
    const resultado = fisioterapeutaSchemaCriar.safeParse({
      ...base,
      user_id: "b8c1a9f0-2d3e-4a5f-9c7e-1a2b3c4d5e6f",
    });
    expect(resultado.success).toBe(true);
  });

  it("rejeita user_id em formato invalido", () => {
    const resultado = fisioterapeutaSchemaCriar.safeParse({ ...base, user_id: "nao-eh-uuid" });
    expect(resultado.success).toBe(false);
  });
});
