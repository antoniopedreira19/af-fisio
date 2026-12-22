import { describe, expect, it } from "vitest";

import { OpcoesExportPdfSchema } from "../../src/modules/clinical/domain/export-pdf-schema";

describe("OpcoesExportPdfSchema", () => {
  it("aceita opcoes default (avaliacao=true, evolucoes=true, cadastro=completo)", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: true,
      incluir_evolucoes: true,
      cadastro: "completo",
    });
    expect(r.success).toBe(true);
  });

  it("aceita cadastro=resumido", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: true,
      incluir_evolucoes: false,
      cadastro: "resumido",
    });
    expect(r.success).toBe(true);
  });

  // Review Focus 4
  it("rejeita quando avaliacao=false e evolucoes=false", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: false,
      incluir_evolucoes: false,
      cadastro: "completo",
    });
    expect(r.success).toBe(false);
  });

  // Review Focus 5
  it("rejeita quando ate < de", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: true,
      incluir_evolucoes: true,
      cadastro: "completo",
      de: "2026-12-10",
      ate: "2026-12-01",
    });
    expect(r.success).toBe(false);
  });

  it("aceita periodo valido (de <= ate)", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: true,
      incluir_evolucoes: true,
      cadastro: "completo",
      de: "2026-12-01",
      ate: "2026-12-22",
    });
    expect(r.success).toBe(true);
  });

  it("aceita so 'de' sem 'ate'", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: true,
      incluir_evolucoes: true,
      cadastro: "completo",
      de: "2026-12-01",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita cadastro=invalido", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: true,
      incluir_evolucoes: true,
      cadastro: "qualquer",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita datas em formato errado", () => {
    const r = OpcoesExportPdfSchema.safeParse({
      incluir_avaliacao: true,
      incluir_evolucoes: true,
      cadastro: "completo",
      de: "22/12/2026",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita quando campos booleanos faltam", () => {
    const r = OpcoesExportPdfSchema.safeParse({ cadastro: "completo" });
    expect(r.success).toBe(false);
  });
});
