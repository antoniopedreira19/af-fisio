import { describe, expect, it } from "vitest";

import {
  CAPACIDADES,
  capacidadesDePapeis,
  temCapacidade,
} from "../../src/modules/identity/domain/capacidades";
import { PAPEIS } from "../../src/modules/identity/domain/papeis";

describe("mapa de capacidades", () => {
  describe("acesso.app", () => {
    it.each(PAPEIS)("concede acesso.app para %s", (papel) => {
      expect(temCapacidade([papel], "acesso.app")).toBe(true);
    });

    it("nao concede acesso.app para usuario sem papel", () => {
      expect(temCapacidade([], "acesso.app")).toBe(false);
    });
  });

  describe("usuarios.gerenciar", () => {
    it("concede usuarios.gerenciar apenas para admin_tecnico", () => {
      expect(temCapacidade(["admin_tecnico"], "usuarios.gerenciar")).toBe(true);
    });

    it.each(PAPEIS.filter((papel) => papel !== "admin_tecnico"))(
      "nao concede usuarios.gerenciar para %s",
      (papel) => {
        expect(temCapacidade([papel], "usuarios.gerenciar")).toBe(false);
      },
    );
  });

  describe("uniao de papeis", () => {
    it("soma capacidades quando o usuario tem mais de um papel", () => {
      const resultado = capacidadesDePapeis(["recepcao", "admin_tecnico"]);
      expect(resultado.has("acesso.app")).toBe(true);
      expect(resultado.has("usuarios.gerenciar")).toBe(true);
    });

    it("respeita deny-by-default para capacidade nao listada", () => {
      // Se um dia adicionarmos novas capacidades sem rota em PAPEIS_POR_CAPACIDADE
      // o mapa continua retornando apenas as declaradas.
      const todas = capacidadesDePapeis(PAPEIS);
      expect(todas.size).toBe(CAPACIDADES.length);
    });
  });

  describe("usuario sem papel", () => {
    it("retorna conjunto vazio", () => {
      expect(capacidadesDePapeis([]).size).toBe(0);
    });
  });
});
