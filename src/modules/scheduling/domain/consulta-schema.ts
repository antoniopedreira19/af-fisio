import { z } from "zod";

import { STATUS_CONSULTA } from "./status-consulta";

const uuidOuVazio = z
  .string()
  .uuid()
  .optional()
  .or(z.literal("").transform(() => undefined));

const isoDateTime = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Data/hora inválida.");

export const consultaSchemaCriar = z.object({
  idempotency_key: z.string().uuid(),
  paciente_id: z.string().uuid("Selecione um paciente."),
  servico_id: z.string().uuid("Selecione um serviço."),
  fisioterapeuta_id: uuidOuVazio,
  inicio_em: isoDateTime,
  observacoes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  preco_cobrado: z.coerce.number().nonnegative().multipleOf(0.01),
  modalidade_repasse: z.enum(["turno", "percentual"]).optional(),
});

export const consultaSchemaRemarcar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  inicio_em: isoDateTime,
  motivo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const consultaSchemaAtribuirFisio = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  fisioterapeuta_id: z.string().uuid("Selecione um fisioterapeuta.").nullable(),
  modalidade_repasse: z.enum(["turno", "percentual"]).optional(),
});

export const consultaSchemaMudarModalidade = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  modalidade_repasse: z.enum(["turno", "percentual"]),
});

export type DadosConsultaMudarModalidade = z.infer<typeof consultaSchemaMudarModalidade>;

export const consultaSchemaMudarStatus = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  novo_status: z.enum(STATUS_CONSULTA),
  motivo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const consultaSchemaEditarObservacoes = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  observacoes: z.string().trim().max(2000),
});

export type DadosConsultaCriar = z.infer<typeof consultaSchemaCriar>;
export type DadosConsultaRemarcar = z.infer<typeof consultaSchemaRemarcar>;
export type DadosConsultaAtribuirFisio = z.infer<typeof consultaSchemaAtribuirFisio>;
export type DadosConsultaMudarStatus = z.infer<typeof consultaSchemaMudarStatus>;
export type DadosConsultaEditarObservacoes = z.infer<
  typeof consultaSchemaEditarObservacoes
>;
