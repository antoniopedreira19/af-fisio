import { describe, expect, it } from "vitest";

import {
  pacienteSchemaCriar,
  pacienteSchemaEditar,
} from "../../src/modules/patients/domain/paciente-schema";

const UUID_IDEMPOTENCY = "3a7f3b4e-0c3e-4b7a-8e82-6b4b2b2a9c1d";
const UUID_ID = "b8c1a9f0-2d3e-4a5f-9c7e-1a2b3c4d5e6f";

const base = {
  idempotency_key: UUID_IDEMPOTENCY,
  nome_completo: "Maria Souza",
  telefone: "(11) 98765-4321",
};

describe("pacienteSchemaCriar", () => {
  it("aceita so nome e telefone", () => {
    const resultado = pacienteSchemaCriar.safeParse(base);
    expect(resultado.success).toBe(true);
  });

  it("rejeita nome vazio", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, nome_completo: "" });
    expect(resultado.success).toBe(false);
  });

  it("normaliza CPF com pontuacao", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, cpf: "529.982.247-25" });
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data.cpf).toBe("52998224725");
  });

  it("rejeita CPF invalido", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, cpf: "12345678900" });
    expect(resultado.success).toBe(false);
  });

  it("trata string vazia como ausente em opcional", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, cpf: "", email: "" });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.cpf).toBeUndefined();
      expect(resultado.data.email).toBeUndefined();
    }
  });

  it("aceita observacoes com ate 2000 chars", () => {
    const texto = "a".repeat(2000);
    const resultado = pacienteSchemaCriar.safeParse({ ...base, observacoes: texto });
    expect(resultado.success).toBe(true);
  });

  it("rejeita observacoes acima do limite", () => {
    const texto = "a".repeat(2001);
    const resultado = pacienteSchemaCriar.safeParse({ ...base, observacoes: texto });
    expect(resultado.success).toBe(false);
  });

  it("rejeita UF em minusculas", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, endereco_uf: "sp" });
    expect(resultado.success).toBe(false);
  });

  it("aceita fisioterapeuta_master_id uuid e percentual_master 50", () => {
    const resultado = pacienteSchemaCriar.safeParse({
      ...base,
      fisioterapeuta_master_id: UUID_ID,
      percentual_master: 50,
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.fisioterapeuta_master_id).toBe(UUID_ID);
      expect(resultado.data.percentual_master).toBe(50);
    }
  });

  it("default percentual_master = 60", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base });
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data.percentual_master).toBe(60);
  });

  it("rejeita percentual_master > 100", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, percentual_master: 100.01 });
    expect(resultado.success).toBe(false);
  });

  it("aceita fisioterapeuta_master_id vazio como null", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, fisioterapeuta_master_id: "" });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.fisioterapeuta_master_id).toBeNull();
    }
  });
});

describe("pacienteSchemaEditar", () => {
  it("requer id e atualizado_em", () => {
    const resultado = pacienteSchemaEditar.safeParse({
      ...base,
      id: UUID_ID,
      atualizado_em: "2026-10-06T12:00:00.000Z",
    });
    expect(resultado.success).toBe(true);
  });

  it("rejeita sem atualizado_em", () => {
    const resultado = pacienteSchemaEditar.safeParse({
      ...base,
      id: UUID_ID,
    });
    expect(resultado.success).toBe(false);
  });
});
