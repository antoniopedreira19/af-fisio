import { z } from "zod";

export const fecharFechamentoSchema = z.object({
  fechamento_id: z.string().uuid(),
});

export type FecharFechamentoInput = z.infer<typeof fecharFechamentoSchema>;
