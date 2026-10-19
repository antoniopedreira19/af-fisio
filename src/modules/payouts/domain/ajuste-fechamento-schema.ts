import { z } from "zod";

export const ajusteFechamentoSchema = z.object({
  fechamento_id: z.string().uuid(),
  motivo: z.string().min(3).max(500),
  valor: z.coerce.number().refine((v) => v !== 0, "valor_zero_nao_permitido"),
});

export type AjusteFechamentoInput = z.infer<typeof ajusteFechamentoSchema>;
