import { z } from "zod";

export const calcularFechamentoSchema = z.object({
  fisioterapeuta_id: z.string().uuid(),
  mes: z.coerce.number().int().min(1).max(12),
  ano: z.coerce.number().int().min(2024).max(2100),
});

export type CalcularFechamentoInput = z.infer<typeof calcularFechamentoSchema>;
