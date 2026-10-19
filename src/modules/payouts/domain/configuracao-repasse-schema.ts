import { z } from "zod";

export const configuracaoRepasseSchema = z
  .object({
    vigente_desde: z.string().date(),
    valor_turno_default: z.coerce.number().min(0),
    imposto_pct: z.coerce.number().min(0).max(100),
    taxa_cartao_pct: z.coerce.number().min(0).max(100),
  })
  .refine((x) => x.imposto_pct + x.taxa_cartao_pct <= 100, {
    message: "aliquotas_invalidas",
  });

export type ConfiguracaoRepasseInput = z.infer<typeof configuracaoRepasseSchema>;
