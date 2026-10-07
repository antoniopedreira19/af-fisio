import { z } from "zod";

const telefoneRegex = /^[\d\s()+-]{8,40}$/;

const fisioterapeutaBaseSchema = z.object({
  nome_completo: z.string().trim().min(1).max(200),
  registro_profissional: z
    .string()
    .trim()
    .max(50)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  email: z
    .string()
    .trim()
    .email("E-mail inválido.")
    .max(254)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  telefone: z
    .string()
    .trim()
    .regex(telefoneRegex, "Telefone com formato inválido.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  user_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  valor_turno: z.coerce
    .number()
    .nonnegative("Valor por turno não pode ser negativo.")
    .multipleOf(0.01, "No máximo 2 casas decimais.")
    .default(70),
  percentual_consulta: z.coerce
    .number()
    .min(0, "Mínimo 0.")
    .max(100, "Máximo 100.")
    .multipleOf(0.01, "No máximo 2 casas decimais.")
    .default(0),
});

export const fisioterapeutaSchemaCriar = fisioterapeutaBaseSchema.extend({
  idempotency_key: z.string().uuid(),
});

export const fisioterapeutaSchemaEditar = fisioterapeutaBaseSchema.extend({
  id: z.string().uuid(),
  atualizado_em: z.string(),
});

export type DadosFisioterapeutaCriar = z.infer<typeof fisioterapeutaSchemaCriar>;
export type DadosFisioterapeutaEditar = z.infer<typeof fisioterapeutaSchemaEditar>;
