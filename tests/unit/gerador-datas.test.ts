import { describe, it, expect } from "vitest";

import { gerarDatasRecorrentes } from "../../src/modules/packages/domain/gerador-datas";

describe("gerarDatasRecorrentes", () => {
  it("gera 5 sessões ter/qui às 15h a partir de 2026-10-13 (uma terça)", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: ["ter", "qui"],
      horario: "15:00",
      inicio: "2026-10-13",
      quantidade: 5,
    });
    expect(datas).toEqual([
      "2026-10-13T15:00",
      "2026-10-15T15:00",
      "2026-10-20T15:00",
      "2026-10-22T15:00",
      "2026-10-27T15:00",
    ]);
  });

  it("gera 3 sessões segundas às 09h30 começando numa quarta (pula até a próxima seg)", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: ["seg"],
      horario: "09:30",
      inicio: "2026-10-14", // quarta
      quantidade: 3,
    });
    expect(datas).toEqual([
      "2026-10-19T09:30",
      "2026-10-26T09:30",
      "2026-11-02T09:30",
    ]);
  });

  it("retorna [] quando diasSemana é vazio", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: [],
      horario: "15:00",
      inicio: "2026-10-13",
      quantidade: 5,
    });
    expect(datas).toEqual([]);
  });

  it("retorna [] quando quantidade é 0", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: ["ter"],
      horario: "15:00",
      inicio: "2026-10-13",
      quantidade: 0,
    });
    expect(datas).toEqual([]);
  });
});
