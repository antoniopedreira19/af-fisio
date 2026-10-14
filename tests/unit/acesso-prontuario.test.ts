import { describe, it, expect } from "vitest";

import { temAcessoAoProntuario } from "../../src/modules/clinical/domain/acesso-prontuario";

const FISIO_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const FISIO_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

describe("temAcessoAoProntuario", () => {
  it("gestor acessa sem precisar de vínculo", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["gestor"],
        fisioId: null,
        consultasDoPaciente: [],
      }),
    ).toBe(true);
  });

  it("admin_tecnico acessa sem precisar de vínculo", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["admin_tecnico"],
        fisioId: null,
        consultasDoPaciente: [],
      }),
    ).toBe(true);
  });

  it("fisioterapeuta com vínculo (consulta própria) acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["fisioterapeuta"],
        fisioId: FISIO_A,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_A }],
      }),
    ).toBe(true);
  });

  it("fisioterapeuta sem vínculo não acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["fisioterapeuta"],
        fisioId: FISIO_A,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_B }],
      }),
    ).toBe(false);
  });

  it("fisioterapeuta sem registro em fisioterapeutas (fisioId null) não acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["fisioterapeuta"],
        fisioId: null,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_A }],
      }),
    ).toBe(false);
  });

  it("recepcao não acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["recepcao"],
        fisioId: null,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_A }],
      }),
    ).toBe(false);
  });
});
