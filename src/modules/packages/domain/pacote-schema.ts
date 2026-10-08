import { z } from "zod";

const isoLocalDateTime = z
  .string()
  .refine(
    (v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v),
    "Data/hora inválida.",
  );

export const pacoteSchemaCriarSessaoInline = z.object({
  inicio_local: isoLocalDateTime, // "YYYY-MM-DDTHH:MM" no fuso da clínica
});

export const pacoteSchemaCriar = z
  .object({
    idempotency_key: z.string().uuid(),
    paciente_id: z.string().uuid("Selecione um paciente."),
    servico_id: z.string().uuid("Selecione um serviço."),
    fisioterapeuta_id: z
      .string()
      .uuid()
      .optional()
      .or(z.literal("").transform(() => undefined)),
    quantidade_total: z.coerce.number().int().positive(),
    observacao: z
      .string()
      .trim()
      .max(500)
      .optional()
      .or(z.literal("").transform(() => undefined)),
    sessoes: z.array(pacoteSchemaCriarSessaoInline).min(1),
  })
  .refine((data) => data.sessoes.length === data.quantidade_total, {
    message: "A quantidade informada não bate com o número de datas.",
    path: ["sessoes"],
  });

export type DadosPacoteCriar = z.infer<typeof pacoteSchemaCriar>;
