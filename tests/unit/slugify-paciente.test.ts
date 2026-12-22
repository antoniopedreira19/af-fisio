import { describe, expect, it } from "vitest";

import { slugifyPaciente } from "../../src/modules/clinical/domain/slugify-paciente";

describe("slugifyPaciente", () => {
  it("transforma acentos em ASCII", () => {
    expect(slugifyPaciente("João Silva")).toBe("joao-silva");
  });

  it("remove caracteres especiais", () => {
    expect(slugifyPaciente("Maria (Mãe)")).toBe("maria-mae");
  });

  it("colapsa espacos multiplos", () => {
    expect(slugifyPaciente("Ana  Souza")).toBe("ana-souza");
  });

  it("lowercase", () => {
    expect(slugifyPaciente("PEDRO")).toBe("pedro");
  });

  it("vazio vira 'paciente'", () => {
    expect(slugifyPaciente("")).toBe("paciente");
  });

  it("so espaco vira 'paciente'", () => {
    expect(slugifyPaciente("   ")).toBe("paciente");
  });

  it("acentos agudos, grave, til, circunflexo, cedilha", () => {
    expect(slugifyPaciente("Núñez áéíóú àèìòù ãõ âêîôû ç")).toBe(
      "nunez-aeiou-aeiou-ao-aeiou-c",
    );
  });

  it("hifens e underscores em nome ficam uma unica separacao", () => {
    expect(slugifyPaciente("Jose--Maria_Souza")).toBe("jose-maria-souza");
  });

  it("numeros sao preservados", () => {
    expect(slugifyPaciente("Paciente 123")).toBe("paciente-123");
  });

  it("remove hifens nas pontas", () => {
    expect(slugifyPaciente("  -Teste-  ")).toBe("teste");
  });
});
