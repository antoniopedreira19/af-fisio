import { z } from "zod";

import { cpfValido, normalizarCpf } from "./cpf";

const telefoneRegex = /^[\d\s()+-]{8,40}$/;
const cepRegex = /^\d{5}-?\d{3}$/;
const ufRegex = /^[A-Z]{2}$/;

const pacienteBaseSchema = z.object({
  nome_completo: z
    .string()
    .trim()
    .min(1, "Informe o nome completo.")
    .max(200, "Nome muito longo (máx. 200 caracteres)."),
  telefone: z
    .string()
    .trim()
    .min(1, "Informe o telefone.")
    .regex(telefoneRegex, "Telefone com formato inválido."),
  email: z
    .string()
    .trim()
    .email("E-mail inválido.")
    .max(254)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  cpf: z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : normalizarCpf(v)))
    .refine((v) => v === undefined || v.length === 11, "CPF deve ter 11 dígitos.")
    .refine((v) => v === undefined || cpfValido(v), "CPF inválido.")
    .optional(),
  data_nascimento: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  nome_responsavel: z
    .string()
    .trim()
    .max(200)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  telefone_responsavel: z
    .string()
    .trim()
    .regex(telefoneRegex, "Telefone com formato inválido.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_logradouro: z
    .string()
    .trim()
    .max(200)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_numero: z
    .string()
    .trim()
    .max(20)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_complemento: z
    .string()
    .trim()
    .max(100)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_bairro: z
    .string()
    .trim()
    .max(100)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_cidade: z
    .string()
    .trim()
    .max(100)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_uf: z
    .string()
    .trim()
    .regex(ufRegex, "UF deve ter 2 letras maiúsculas.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_cep: z
    .string()
    .trim()
    .regex(cepRegex, "CEP no formato 00000-000.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  observacoes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  fisioterapeuta_master_id: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  percentual_master: z.coerce.number().min(0).max(100).default(60),
});

export const pacienteSchemaCriar = pacienteBaseSchema.extend({
  idempotency_key: z.string().uuid(),
});

export const pacienteSchemaEditar = pacienteBaseSchema.extend({
  id: z.string().uuid(),
  atualizado_em: z.string(),
});

export type DadosPacienteCriar = z.infer<typeof pacienteSchemaCriar>;
export type DadosPacienteEditar = z.infer<typeof pacienteSchemaEditar>;
