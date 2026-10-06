import { describe, expect, it } from "vitest";

import { servicoSchemaCriar } from "../../src/modules/services/domain/servico-schema";

const base = {
  idempotency_key: "3a7f3b4e-0c3e-4b7a-8e82-6b4b2b2a9c1d",
  nome: "Pilates clínico",
  duracao_minutos: 50,
  preco: 180,
};

describe("servicoSchemaCriar", () => {
  it("aceita servico valido", () => {
    const resultado = servicoSchemaCriar.safeParse(base);
    expect(resultado.success).toBe(true);
  });

  it("coage string numerica para number", () => {
    const resultado = servicoSchemaCriar.safeParse({
      ...base,
      duracao_minutos: "60",
      preco: "150.5",
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.duracao_minutos).toBe(60);
      expect(resultado.data.preco).toBe(150.5);
    }
  });

  it("rejeita duracao fracionada", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, duracao_minutos: 50.5 });
    expect(resultado.success).toBe(false);
  });

  it("rejeita preco com 3 casas decimais", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, preco: 180.123 });
    expect(resultado.success).toBe(false);
  });

  it("aceita preco zero (cortesia / retorno)", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, preco: 0 });
    expect(resultado.success).toBe(true);
  });

  it("rejeita duracao > 480 min", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, duracao_minutos: 481 });
    expect(resultado.success).toBe(false);
  });
});
