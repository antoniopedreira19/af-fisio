import { describe, expect, it } from "vitest";

import {
  consultaSchemaAtribuirFisio,
  consultaSchemaCriar,
  consultaSchemaMudarStatus,
  consultaSchemaRemarcar,
} from "../../src/modules/scheduling/domain/consulta-schema";

const uuid1 = "3a7f3b4e-0c3e-4b7a-8e82-6b4b2b2a9c1d";
const uuid2 = "b8c1a9f0-2d3e-4a5f-9c7e-1a2b3c4d5e6f";
const uuid3 = "d2e3f4a5-6b7c-4d8e-9f0a-1b2c3d4e5f6a";
const uuid4 = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

describe("consultaSchemaCriar", () => {
  const base = {
    idempotency_key: uuid1,
    paciente_id: uuid2,
    servico_id: uuid3,
    inicio_em: "2026-10-06T14:00:00Z",
    preco_cobrado: 180,
  };

  it("aceita consulta minima (sem fisio)", () => {
    expect(consultaSchemaCriar.safeParse(base).success).toBe(true);
  });

  it("aceita consulta com fisio", () => {
    const resultado = consultaSchemaCriar.safeParse({
      ...base,
      fisioterapeuta_id: uuid4,
    });
    expect(resultado.success).toBe(true);
  });

  it("rejeita paciente_id invalido", () => {
    expect(consultaSchemaCriar.safeParse({ ...base, paciente_id: "x" }).success).toBe(false);
  });

  it("rejeita inicio_em invalido", () => {
    expect(consultaSchemaCriar.safeParse({ ...base, inicio_em: "nao-eh-data" }).success).toBe(false);
  });
});

describe("consultaSchemaRemarcar", () => {
  it("requer id, atualizado_em e inicio_em", () => {
    const resultado = consultaSchemaRemarcar.safeParse({
      id: uuid1,
      atualizado_em: "2026-10-06T12:00:00.000Z",
      inicio_em: "2026-10-07T10:00:00Z",
    });
    expect(resultado.success).toBe(true);
  });
});

describe("consultaSchemaAtribuirFisio", () => {
  it("aceita fisioterapeuta_id null (desatribuir)", () => {
    expect(
      consultaSchemaAtribuirFisio.safeParse({
        id: uuid1,
        atualizado_em: "2026-10-06T12:00:00.000Z",
        fisioterapeuta_id: null,
      }).success,
    ).toBe(true);
  });

  it("aceita uuid de fisio", () => {
    expect(
      consultaSchemaAtribuirFisio.safeParse({
        id: uuid1,
        atualizado_em: "2026-10-06T12:00:00.000Z",
        fisioterapeuta_id: uuid2,
      }).success,
    ).toBe(true);
  });
});

describe("consultaSchemaMudarStatus", () => {
  it("aceita todos os status validos", () => {
    for (const s of ["agendada", "confirmada", "concluida", "cancelada", "falta"] as const) {
      const resultado = consultaSchemaMudarStatus.safeParse({
        id: uuid1,
        atualizado_em: "2026-10-06T12:00:00.000Z",
        novo_status: s,
      });
      expect(resultado.success).toBe(true);
    }
  });

  it("rejeita status invalido", () => {
    const resultado = consultaSchemaMudarStatus.safeParse({
      id: uuid1,
      atualizado_em: "2026-10-06T12:00:00.000Z",
      novo_status: "em_atendimento",
    });
    expect(resultado.success).toBe(false);
  });
});
