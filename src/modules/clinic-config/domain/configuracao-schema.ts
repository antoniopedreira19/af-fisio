import { z } from "zod";

const textoOuNulo = z
  .string()
  .trim()
  .max(255)
  .transform((v) => (v.length === 0 ? null : v))
  .nullable()
  .optional();

const cepOuNulo = z
  .string()
  .trim()
  .max(10)
  .transform((v) => (v.length === 0 ? null : v))
  .nullable()
  .optional();

const ufOuNulo = z
  .string()
  .trim()
  .max(2)
  .transform((v) => (v.length === 0 ? null : v.toUpperCase()))
  .nullable()
  .optional();

export const AtualizarConfiguracaoClinicaInputSchema = z.object({
  nome_fantasia: textoOuNulo,
  cnpj: textoOuNulo,
  endereco_logradouro: textoOuNulo,
  endereco_numero: textoOuNulo,
  endereco_complemento: textoOuNulo,
  endereco_bairro: textoOuNulo,
  endereco_cidade: textoOuNulo,
  endereco_uf: ufOuNulo,
  endereco_cep: cepOuNulo,
  telefone: textoOuNulo,
  email: textoOuNulo,
  responsavel_tecnico_nome: textoOuNulo,
  responsavel_tecnico_crefito: textoOuNulo,
  logo_storage_path: textoOuNulo,
  atualizado_em: z.string(),
});

export type AtualizarConfiguracaoClinicaInput = z.infer<
  typeof AtualizarConfiguracaoClinicaInputSchema
>;
