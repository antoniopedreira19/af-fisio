import { z } from "zod";

const servicoBaseSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do serviço.").max(100),
  descricao: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  duracao_minutos: z.coerce
    .number()
    .int("Duração em minutos deve ser número inteiro.")
    .positive("Duração deve ser positiva.")
    .max(480, "Duração máxima é 480 minutos (8 horas)."),
  preco: z.coerce
    .number()
    .nonnegative("Preço não pode ser negativo.")
    .multipleOf(0.01, "Preço com no máximo 2 casas decimais."),
});

export const servicoSchemaCriar = servicoBaseSchema.extend({
  idempotency_key: z.string().uuid(),
});

export const servicoSchemaEditar = servicoBaseSchema.extend({
  id: z.string().uuid(),
  atualizado_em: z.string(),
});

export type DadosServicoCriar = z.infer<typeof servicoSchemaCriar>;
export type DadosServicoEditar = z.infer<typeof servicoSchemaEditar>;
