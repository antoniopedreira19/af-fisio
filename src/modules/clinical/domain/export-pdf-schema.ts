import { z } from "zod";

export const OpcoesExportPdfSchema = z
  .object({
    incluir_avaliacao: z.boolean(),
    incluir_evolucoes: z.boolean(),
    de: z.iso.date().optional(),
    ate: z.iso.date().optional(),
    cadastro: z.enum(["completo", "resumido"]),
  })
  .refine((v) => v.incluir_avaliacao || v.incluir_evolucoes, {
    message: "pelo menos uma secao (avaliacao ou evolucoes) deve ser incluida",
    path: ["incluir_evolucoes"],
  })
  .refine(
    (v) => {
      if (!v.de || !v.ate) return true;
      return v.de <= v.ate;
    },
    {
      message: "'de' deve ser menor ou igual a 'ate'",
      path: ["ate"],
    },
  );

export type OpcoesExportPdf = z.infer<typeof OpcoesExportPdfSchema>;
