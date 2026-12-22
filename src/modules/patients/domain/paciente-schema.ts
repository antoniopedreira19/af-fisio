import { z } from "zod";

import { cpfValido, normalizarCpf } from "./cpf";

const telefoneRegex = /^[\d\s()+-]{8,40}$/;
const cepRegex = /^\d{5}-?\d{3}$/;
const ufRegex = /^[A-Z]{2}$/;

// String opcional que converte vazio em undefined ANTES de validar o resto.
// Assim campos sem `min` não deixam passar "" para o banco e disparar
// check constraints como pacientes_nome_responsavel_check.
const textoOpcional = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max).optional(),
  );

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
  email: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().email("E-mail inválido.").max(254).optional(),
  ),
  cpf: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z
      .string()
      .trim()
      .transform((v) => normalizarCpf(v))
      .refine((v) => v.length === 11, "CPF deve ter 11 dígitos.")
      .refine((v) => cpfValido(v), "CPF inválido.")
      .optional(),
  ),
  data_nascimento: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD.")
      .refine((v) => v <= new Date().toISOString().slice(0, 10), "Data de nascimento no futuro.")
      .optional(),
  ),
  nome_responsavel: textoOpcional(200),
  telefone_responsavel: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z
      .string()
      .trim()
      .regex(telefoneRegex, "Telefone com formato inválido.")
      .optional(),
  ),
  endereco_logradouro: textoOpcional(200),
  endereco_numero: textoOpcional(20),
  endereco_complemento: textoOpcional(100),
  endereco_bairro: textoOpcional(100),
  endereco_cidade: textoOpcional(100),
  endereco_uf: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z
      .string()
      .trim()
      .regex(ufRegex, "UF deve ter 2 letras maiúsculas.")
      .optional(),
  ),
  endereco_cep: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z
      .string()
      .trim()
      .regex(cepRegex, "CEP no formato 00000-000.")
      .optional(),
  ),
  profissao: textoOpcional(100),
  observacoes: textoOpcional(2000),
  fisioterapeuta_dono_id: z.preprocess(
    (v) =>
      v === undefined || (typeof v === "string" && v.trim() === "") ? null : v,
    z.string().uuid().nullable(),
  ),
  percentual_dono: z.coerce.number().min(0).max(100).default(60),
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
