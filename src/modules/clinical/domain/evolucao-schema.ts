import { z } from "zod";

export const evolucaoSchemaAtualizar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  corpo: z.string().max(10000, "Evolução excede o tamanho máximo de 10.000 caracteres."),
});

export const evolucaoSchemaRemover = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  motivo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const evolucaoSchemaRestaurar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
});

export type DadosEvolucaoAtualizar = z.infer<typeof evolucaoSchemaAtualizar>;
export type DadosEvolucaoRemover = z.infer<typeof evolucaoSchemaRemover>;
export type DadosEvolucaoRestaurar = z.infer<typeof evolucaoSchemaRestaurar>;
