import { z } from "zod";

export const prontuarioSchemaAtualizar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  corpo: z.string().max(50000, "Prontuário excede o tamanho máximo de 50.000 caracteres."),
});

export type DadosProntuarioAtualizar = z.infer<typeof prontuarioSchemaAtualizar>;
