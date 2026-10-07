import { describe, expect, it } from "vitest";

import { TURNOS, turnoDoHorario, rotuloTurno } from "../../src/modules/schedule/domain/turno";

describe("turnoDoHorario", () => {
  it("05h00 UTC-3 -> manha", () => {
    expect(turnoDoHorario("2026-10-07T08:00:00Z")).toBe("manha");
  });

  it("11h59 UTC-3 -> manha", () => {
    expect(turnoDoHorario("2026-10-07T14:59:00Z")).toBe("manha");
  });

  it("12h00 UTC-3 -> null (fora de turno)", () => {
    expect(turnoDoHorario("2026-10-07T15:00:00Z")).toBe(null);
  });

  it("13h00 UTC-3 -> tarde", () => {
    expect(turnoDoHorario("2026-10-07T16:00:00Z")).toBe("tarde");
  });

  it("17h00 UTC-3 -> null (fora de turno)", () => {
    expect(turnoDoHorario("2026-10-07T20:00:00Z")).toBe(null);
  });

  it("18h00 UTC-3 -> noite", () => {
    expect(turnoDoHorario("2026-10-07T21:00:00Z")).toBe("noite");
  });

  it("22h30 UTC-3 -> noite", () => {
    expect(turnoDoHorario("2026-10-08T01:30:00Z")).toBe("noite");
  });

  it("03h00 UTC-3 -> null (madrugada)", () => {
    expect(turnoDoHorario("2026-10-07T06:00:00Z")).toBe(null);
  });
});

describe("rotuloTurno", () => {
  it.each(TURNOS)("retorna rótulo não-vazio para %s", (t) => {
    expect(rotuloTurno(t)).toMatch(/\d/);
  });
});
