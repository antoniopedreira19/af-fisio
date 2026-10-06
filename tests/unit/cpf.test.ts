import { describe, expect, it } from "vitest";

import { cpfValido, normalizarCpf } from "../../src/modules/patients/domain/cpf";

describe("normalizarCpf", () => {
  it("remove pontos e tracos", () => {
    expect(normalizarCpf("123.456.789-00")).toBe("12345678900");
  });

  it("deixa so digitos quando ja limpo", () => {
    expect(normalizarCpf("12345678900")).toBe("12345678900");
  });

  it("retorna string vazia para input sem digitos", () => {
    expect(normalizarCpf("abc.def")).toBe("");
  });
});

describe("cpfValido", () => {
  it("aceita CPF valido com pontuacao", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
  });

  it("aceita CPF valido sem pontuacao", () => {
    expect(cpfValido("52998224725")).toBe(true);
  });

  it("rejeita digito verificador errado", () => {
    expect(cpfValido("12345678900")).toBe(false);
  });

  it("rejeita todos digitos iguais", () => {
    expect(cpfValido("11111111111")).toBe(false);
  });

  it("rejeita tamanho diferente de 11", () => {
    expect(cpfValido("123")).toBe(false);
    expect(cpfValido("123456789012")).toBe(false);
  });
});
