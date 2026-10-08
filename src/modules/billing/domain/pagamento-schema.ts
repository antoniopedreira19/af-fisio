import { z } from "zod";

const isoDate = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.");

export const alocacaoInlineSchema = z.object({
  cobranca_id: z.string().uuid(),
  valor_alocado: z.coerce.number().positive().multipleOf(0.01),
});

export const pagamentoSchemaCriar = z.object({
  idempotency_key: z.string().uuid(),
  paciente_id: z.string().uuid("Selecione um paciente."),
  valor_total: z.coerce.number().positive().multipleOf(0.01),
  meio: z.enum(["pix", "cartao"]),
  recebido_em: isoDate,
  observacao: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  alocacoes: z.array(alocacaoInlineSchema).default([]),
});

export const pagamentoSchemaEstornar = z.object({
  idempotency_key: z.string().uuid(),
  pagamento_id: z.string().uuid(),
  motivo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const alocacaoSchemaCriar = z.object({
  idempotency_key: z.string().uuid(),
  pagamento_id: z.string().uuid(),
  cobranca_id: z.string().uuid(),
  valor_alocado: z.coerce.number().positive().multipleOf(0.01),
});

export const alocacaoSchemaRemover = z.object({
  alocacao_id: z.string().uuid(),
});

export const cancelarConsultaComPagamentoSchema = z.object({
  idempotency_key: z.string().uuid(),
  consulta_id: z.string().uuid(),
  atualizado_em: z.string(),
  modo: z.enum(["estornar", "manter_credito"]),
  motivo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export type DadosPagamentoCriar = z.infer<typeof pagamentoSchemaCriar>;
export type DadosPagamentoEstornar = z.infer<typeof pagamentoSchemaEstornar>;
export type DadosAlocacaoCriar = z.infer<typeof alocacaoSchemaCriar>;
export type DadosAlocacaoRemover = z.infer<typeof alocacaoSchemaRemover>;
export type DadosCancelarConsultaComPagamento = z.infer<
  typeof cancelarConsultaComPagamentoSchema
>;
