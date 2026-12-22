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
      const todas = capacidadesDePapeis(PAPEIS);
      expect(todas.size).toBe(CAPACIDADES.length);
    });
  });

  describe("usuario sem papel", () => {
    it("retorna conjunto vazio", () => {
      expect(capacidadesDePapeis([]).size).toBe(0);
    });
  });

  describe("capacidades da agenda (TASK 002)", () => {
    it.each([
      ["pacientes.gerenciar", "recepcao", true],
      ["pacientes.gerenciar", "fisioterapeuta", false],
      ["pacientes.gerenciar", "gestor", true],
      ["pacientes.gerenciar", "admin_tecnico", true],
      ["pacientes.ler", "recepcao", true],
      ["pacientes.ler", "fisioterapeuta", true],
      ["pacientes.ler", "gestor", true],
      ["pacientes.ler", "admin_tecnico", true],
      ["servicos.gerenciar", "recepcao", true],
      ["servicos.ler", "admin_tecnico", true],
      ["fisioterapeutas.gerenciar", "gestor", true],
      ["fisioterapeutas.ler", "admin_tecnico", true],
      ["consultas.gerenciar", "recepcao", true],
      ["consultas.gerenciar", "fisioterapeuta", false],
      ["consultas.gerenciar", "gestor", true],
      ["consultas.ler.todas", "recepcao", true],
      ["consultas.ler.todas", "gestor", true],
      ["consultas.ler.todas", "fisioterapeuta", false],
      ["consultas.ler.proprias", "fisioterapeuta", true],
      ["consultas.ler.proprias", "recepcao", false],
      ["consultas.atualizar.status.proprias", "fisioterapeuta", true],
      ["consultas.atualizar.status.proprias", "recepcao", false],
    ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
      expect(temCapacidade([papel], capacidade)).toBe(esperado);
    });

    it("gestor = sócio, pode gerenciar consultas (ADR-0010)", () => {
      expect(temCapacidade(["gestor"], "consultas.ler.todas")).toBe(true);
      expect(temCapacidade(["gestor"], "consultas.gerenciar")).toBe(true);
    });

    it("admin_tecnico tem acesso a tudo (full admin)", () => {
      expect(temCapacidade(["admin_tecnico"], "consultas.gerenciar")).toBe(true);
      expect(temCapacidade(["admin_tecnico"], "consultas.ler.todas")).toBe(true);
      expect(temCapacidade(["admin_tecnico"], "pacientes.ler")).toBe(true);
      expect(temCapacidade(["admin_tecnico"], "pacientes.gerenciar")).toBe(true);
      expect(temCapacidade(["admin_tecnico"], "usuarios.gerenciar")).toBe(true);
    });

    it("consultas.*.proprias/proprio continuam exclusivas do fisioterapeuta", () => {
      expect(temCapacidade(["admin_tecnico"], "consultas.ler.proprias")).toBe(false);
      expect(temCapacidade(["admin_tecnico"], "consultas.atualizar.status.proprias")).toBe(false);
    });
  });

  describe("capacidades da escala (TASK 003)", () => {
    it.each([
      ["turnos.gerenciar", "recepcao", true],
      ["turnos.gerenciar", "admin_tecnico", true],
      ["turnos.gerenciar", "fisioterapeuta", false],
      ["turnos.gerenciar", "gestor", true],
      ["turnos.ler.todos", "recepcao", true],
      ["turnos.ler.todos", "gestor", true],
      ["turnos.ler.todos", "admin_tecnico", true],
      ["turnos.ler.todos", "fisioterapeuta", false],
      ["turnos.ler.proprios", "fisioterapeuta", true],
      ["turnos.ler.proprios", "recepcao", false],
    ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
      expect(temCapacidade([papel], capacidade)).toBe(esperado);
    });
  });

  describe("capacidades de pacotes (TASK 004)", () => {
    it.each([
      ["pacotes.gerenciar", "recepcao", true],
      ["pacotes.gerenciar", "admin_tecnico", true],
      ["pacotes.gerenciar", "gestor", true],
      ["pacotes.gerenciar", "fisioterapeuta", false],
    ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
      expect(temCapacidade([papel], capacidade)).toBe(esperado);
    });
  });

  describe("capacidades do prontuário clínico (TASK 006)", () => {
    it.each([
      ["prontuarios.ler.vinculados", "fisioterapeuta", true],
      ["prontuarios.ler.vinculados", "recepcao", false],
      ["prontuarios.ler.vinculados", "gestor", false],
      ["prontuarios.ler.vinculados", "admin_tecnico", false],
      ["prontuarios.ler.todos", "gestor", true],
      ["prontuarios.ler.todos", "admin_tecnico", true],
      ["prontuarios.ler.todos", "fisioterapeuta", false],
      ["prontuarios.ler.todos", "recepcao", false],
      ["prontuarios.editar.vinculados", "fisioterapeuta", true],
      ["prontuarios.editar.vinculados", "recepcao", false],
      ["prontuarios.editar.todos", "gestor", true],
      ["prontuarios.editar.todos", "admin_tecnico", true],
      ["evolucoes.gerenciar.proprias", "fisioterapeuta", true],
      ["evolucoes.gerenciar.proprias", "recepcao", false],
      ["evolucoes.gerenciar.todas", "gestor", true],
      ["evolucoes.gerenciar.todas", "admin_tecnico", true],
      ["evolucoes.gerenciar.todas", "fisioterapeuta", false],
    ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
      expect(temCapacidade([papel], capacidade)).toBe(esperado);
    });
  });

  describe("capacidades de export de prontuário e configuração da clínica", () => {
    it.each([
      // prontuarios.exportar.vinculados — só fisio
      ["prontuarios.exportar.vinculados", "fisioterapeuta", true],
      ["prontuarios.exportar.vinculados", "recepcao", false],
      ["prontuarios.exportar.vinculados", "gestor", false],
      ["prontuarios.exportar.vinculados", "admin_tecnico", false],
      // prontuarios.exportar.todos — gestor + admin
      ["prontuarios.exportar.todos", "gestor", true],
      ["prontuarios.exportar.todos", "admin_tecnico", true],
      ["prontuarios.exportar.todos", "fisioterapeuta", false],
      ["prontuarios.exportar.todos", "recepcao", false],
      // clinica.configurar — gestor + admin
      ["clinica.configurar", "gestor", true],
      ["clinica.configurar", "admin_tecnico", true],
      ["clinica.configurar", "fisioterapeuta", false],
      ["clinica.configurar", "recepcao", false],
    ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
      expect(temCapacidade([papel], capacidade)).toBe(esperado);
    });
  });

  describe("gestor = sócio com acesso total (ADR-0010)", () => {
    it.each([
      "pacientes.gerenciar",
      "servicos.gerenciar",
      "fisioterapeutas.gerenciar",
      "consultas.gerenciar",
      "turnos.gerenciar",
      "cobrancas.gerenciar",
      "pagamentos.gerenciar",
      "pagamentos.estornar",
      "pacotes.gerenciar",
    ] as const)("gestor tem %s", (capacidade) => {
      expect(temCapacidade(["gestor"], capacidade)).toBe(true);
    });
  });

  describe("capacidades de repasse (TASK 007)", () => {
    it("fisio tem repasses.ler.proprios e nada mais", () => {
      expect(temCapacidade(["fisioterapeuta"], "repasses.ler.proprios")).toBe(true);
      expect(temCapacidade(["fisioterapeuta"], "repasses.ler.todos")).toBe(false);
      expect(temCapacidade(["fisioterapeuta"], "repasses.calcular")).toBe(false);
      expect(temCapacidade(["fisioterapeuta"], "repasses.fechar")).toBe(false);
      expect(temCapacidade(["fisioterapeuta"], "repasses.ajustar")).toBe(false);
      expect(temCapacidade(["fisioterapeuta"], "configuracoes_repasse.gerenciar")).toBe(false);
    });
    it("gestor tem leitura total, calcular, fechar, ajustar e config", () => {
      for (const c of [
        "repasses.ler.todos",
        "repasses.calcular",
        "repasses.fechar",
        "repasses.ajustar",
        "configuracoes_repasse.gerenciar",
      ] as const) {
        expect(temCapacidade(["gestor"], c)).toBe(true);
      }
      expect(temCapacidade(["gestor"], "repasses.ler.proprios")).toBe(false);
    });
    it("admin_tecnico igual ao gestor para repasses", () => {
      for (const c of [
        "repasses.ler.todos",
        "repasses.calcular",
        "repasses.fechar",
        "repasses.ajustar",
        "configuracoes_repasse.gerenciar",
      ] as const) {
        expect(temCapacidade(["admin_tecnico"], c)).toBe(true);
      }
    });
    it("recepcao não vê nenhum repasse", () => {
      for (const c of [
        "repasses.ler.proprios",
        "repasses.ler.todos",
        "repasses.calcular",
        "repasses.fechar",
        "repasses.ajustar",
        "configuracoes_repasse.gerenciar",
      ] as const) {
        expect(temCapacidade(["recepcao"], c)).toBe(false);
      }
    });
  });

  describe("capacidades do financeiro (TASK 005)", () => {
    it.each([
      ["cobrancas.ler", "recepcao", true],
      ["cobrancas.ler", "gestor", true],
      ["cobrancas.ler", "admin_tecnico", true],
      ["cobrancas.ler", "fisioterapeuta", false],
      ["cobrancas.gerenciar", "recepcao", true],
      ["cobrancas.gerenciar", "admin_tecnico", true],
      ["cobrancas.gerenciar", "gestor", true],
      ["cobrancas.gerenciar", "fisioterapeuta", false],
      ["pagamentos.ler", "recepcao", true],
      ["pagamentos.ler", "gestor", true],
      ["pagamentos.ler", "admin_tecnico", true],
      ["pagamentos.ler", "fisioterapeuta", false],
      ["pagamentos.gerenciar", "recepcao", true],
      ["pagamentos.gerenciar", "admin_tecnico", true],
      ["pagamentos.gerenciar", "gestor", true],
      ["pagamentos.gerenciar", "fisioterapeuta", false],
      ["pagamentos.estornar", "recepcao", true],
      ["pagamentos.estornar", "admin_tecnico", true],
      ["pagamentos.estornar", "gestor", true],
      ["pagamentos.estornar", "fisioterapeuta", false],
    ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
      expect(temCapacidade([papel], capacidade)).toBe(esperado);
    });
  });
});
