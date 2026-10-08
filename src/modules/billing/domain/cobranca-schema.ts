import { z } from "zod";

export const cobrancaSchemaEditarValor = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  valor: z.coerce.number().positive().multipleOf(0.01),
});

export type DadosCobrancaEditarValor = z.infer<typeof cobrancaSchemaEditarValor>;
