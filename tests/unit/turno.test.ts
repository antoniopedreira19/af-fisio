import { describe, expect, it } from "vitest";

import { TURNOS, turnoDoHorario, rotuloTurno } from "../../src/modules/schedule/domain/turno";

describe("turnoDoHorario (ranges reais 07-13 / 13:01-20)", () => {
  it("07h00 UTC-3 -> manha", () => {
    expect(turnoDoHorario("2026-10-07T10:00:00Z")).toBe("manha");
  });
  it("13h00 UTC-3 -> manha (limite inclusivo)", () => {
    expect(turnoDoHorario("2026-10-07T16:00:00Z")).toBe("manha");
  });
  it("13h01 UTC-3 -> tarde", () => {
    expect(turnoDoHorario("2026-10-07T16:01:00Z")).toBe("tarde");
  });
  it("20h00 UTC-3 -> tarde (limite inclusivo)", () => {
    expect(turnoDoHorario("2026-10-07T23:00:00Z")).toBe("tarde");
  });
  it("20h01 UTC-3 -> null (fora de turno)", () => {
    expect(turnoDoHorario("2026-10-07T23:01:00Z")).toBe(null);
  });
  it("06h59 UTC-3 -> null (antes da manhã)", () => {
    expect(turnoDoHorario("2026-10-07T09:59:00Z")).toBe(null);
  });
});

describe("rotuloTurno", () => {
  it("manha", () => expect(rotuloTurno("manha")).toBe("Manhã (07h–13h)"));
  it("tarde", () => expect(rotuloTurno("tarde")).toBe("Tarde (13h–20h)"));
  it("noite", () => expect(rotuloTurno("noite")).toBe("Noite (reservado)"));
});

describe("TURNOS", () => {
  it("mantém manha, tarde, noite", () => expect(TURNOS).toEqual(["manha", "tarde", "noite"]));
});
