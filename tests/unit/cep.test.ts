import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buscarCep,
  CepNaoEncontradoError,
  cepCompleto,
  formatarCep,
  normalizarCep,
} from "../../src/lib/cep";

describe("normalizarCep", () => {
  it("remove pontuacao e limita a 8 digitos", () => {
    expect(normalizarCep("41830-315")).toBe("41830315");
    expect(normalizarCep("41.830-315")).toBe("41830315");
    expect(normalizarCep("41830315999")).toBe("41830315");
  });
});

describe("formatarCep", () => {
  it("coloca hifen apos o 5o digito", () => {
    expect(formatarCep("41830315")).toBe("41830-315");
    expect(formatarCep("4183")).toBe("4183");
    expect(formatarCep("41830")).toBe("41830");
    expect(formatarCep("418303")).toBe("41830-3");
  });

  it("remove caracteres nao numericos", () => {
    expect(formatarCep("abc41830xyz315")).toBe("41830-315");
  });
});

describe("cepCompleto", () => {
  it("true quando tem 8 digitos", () => {
    expect(cepCompleto("41830-315")).toBe(true);
    expect(cepCompleto("41830315")).toBe(true);
  });

  it("false quando incompleto", () => {
    expect(cepCompleto("4183031")).toBe(false);
    expect(cepCompleto("")).toBe(false);
  });
});

describe("buscarCep", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("retorna endereco do ViaCEP", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        logradouro: "Rua Renato de Menezes Berenguer",
        bairro: "Pituba",
        localidade: "Salvador",
        uf: "BA",
      }),
    });

    const endereco = await buscarCep("41830-315");
    expect(endereco).toEqual({
      logradouro: "Rua Renato de Menezes Berenguer",
      bairro: "Pituba",
      cidade: "Salvador",
      uf: "BA",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://viacep.com.br/ws/41830315/json/",
      expect.any(Object),
    );
  });

  it("lanca CepNaoEncontradoError quando ViaCEP devolve erro", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ erro: true }),
    });

    await expect(buscarCep("00000-000")).rejects.toBeInstanceOf(
      CepNaoEncontradoError,
    );
  });

  it("rejeita CEP com menos de 8 digitos", async () => {
    await expect(buscarCep("123")).rejects.toThrow("8 dígitos");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
