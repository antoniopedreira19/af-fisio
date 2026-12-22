import { describe, expect, it } from "vitest";

import { camposObrigatoriosPresentes } from "../../src/modules/clinic-config/domain/configuracao-validacao";
import type { ConfiguracaoClinica } from "../../src/modules/clinic-config/domain/configuracao-types";

const base: ConfiguracaoClinica = {
  id: "00000000-0000-0000-0000-000000000001",
  nome_fantasia: "Clínica AF",
  cnpj: null,
  endereco_logradouro: null,
  endereco_numero: null,
  endereco_complemento: null,
  endereco_bairro: null,
  endereco_cidade: null,
  endereco_uf: null,
  endereco_cep: null,
  telefone: null,
  email: null,
  responsavel_tecnico_nome: "Fábio Arcanjo",
  responsavel_tecnico_crefito: "12345-F",
  logo_storage_path: null,
  criado_em: "2026-12-22T00:00:00Z",
  atualizado_em: "2026-12-22T00:00:00Z",
  atualizado_por: null,
};

describe("camposObrigatoriosPresentes", () => {
  it("retorna true quando os 3 obrigatorios estao preenchidos", () => {
    expect(camposObrigatoriosPresentes(base)).toBe(true);
  });

  it("retorna false quando nome_fantasia e null", () => {
    expect(camposObrigatoriosPresentes({ ...base, nome_fantasia: null })).toBe(false);
  });

  it("retorna false quando nome_fantasia e string vazia", () => {
    expect(camposObrigatoriosPresentes({ ...base, nome_fantasia: "" })).toBe(false);
  });

  it("retorna false quando nome_fantasia e so espaco em branco", () => {
    expect(camposObrigatoriosPresentes({ ...base, nome_fantasia: "   " })).toBe(false);
  });

  it("retorna false quando responsavel_tecnico_nome e null", () => {
    expect(camposObrigatoriosPresentes({ ...base, responsavel_tecnico_nome: null })).toBe(false);
  });

  it("retorna false quando responsavel_tecnico_crefito e null", () => {
    expect(camposObrigatoriosPresentes({ ...base, responsavel_tecnico_crefito: null })).toBe(false);
  });

  it("retorna false quando responsavel_tecnico_crefito e vazio", () => {
    expect(camposObrigatoriosPresentes({ ...base, responsavel_tecnico_crefito: "" })).toBe(false);
  });
});
