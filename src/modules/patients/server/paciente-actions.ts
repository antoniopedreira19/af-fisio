"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  pacienteSchemaCriar,
  pacienteSchemaEditar,
} from "../domain/paciente-schema";
import type { Paciente } from "../domain/paciente-types";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<Paciente> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<Paciente>(
    "validacao",
    "Verifique os campos do formulário.",
    requestId,
    detalhes,
  );
}

export async function criarPaciente(
  formData: FormData,
): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para cadastrar pacientes.",
      requestId,
    );
  }

  const parsed = pacienteSchemaCriar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return erroDeValidacao(parsed.error.issues, requestId);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const resultado = await verificarEguardarIdempotencia<ResultadoAcao<Paciente>>(
      dados.idempotency_key,
      auth.sessao.usuarioId,
      async () => {
        const { data, error } = await supabase
          .from("pacientes")
          .insert({
            nome_completo: dados.nome_completo,
            telefone: dados.telefone,
            email: dados.email,
            cpf: dados.cpf,
            data_nascimento: dados.data_nascimento,
            nome_responsavel: dados.nome_responsavel,
            telefone_responsavel: dados.telefone_responsavel,
            endereco_logradouro: dados.endereco_logradouro,
            endereco_numero: dados.endereco_numero,
            endereco_complemento: dados.endereco_complemento,
            endereco_bairro: dados.endereco_bairro,
            endereco_cidade: dados.endereco_cidade,
            endereco_uf: dados.endereco_uf,
            endereco_cep: dados.endereco_cep,
            profissao: dados.profissao,
            observacoes: dados.observacoes,
            fisioterapeuta_dono_id: dados.fisioterapeuta_dono_id ?? null,
            percentual_dono: dados.percentual_dono,
            criado_por: auth.sessao.usuarioId,
            atualizado_por: auth.sessao.usuarioId,
          })
          .select()
          .single();

        if (error) {
          if (error.code === "23505") {
            return erro<Paciente>(
              "conflito_dado_unico",
              "Já existe um paciente com este CPF.",
              requestId,
            );
          }
          console.error(`[req_id=${requestId}] criarPaciente insert`, error);
          return erro<Paciente>(
            "erro_interno",
            `Não foi possível salvar. Código: ${requestId}.`,
            requestId,
          );
        }

        return { ok: true as const, dados: data };
      },
    );

    if (resultado.ok) revalidatePath("/app/pacientes");
    return resultado;
  } catch (e) {
    console.error(`[req_id=${requestId}] criarPaciente`, e);
    return erro<Paciente>(
      "erro_interno",
      `Erro ao salvar paciente. Código: ${requestId}.`,
      requestId,
    );
  }
}

export async function atualizarPaciente(
  formData: FormData,
): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para editar pacientes.",
      requestId,
    );
  }

  const parsed = pacienteSchemaEditar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return erroDeValidacao(parsed.error.issues, requestId);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("pacientes")
    .update({
      nome_completo: dados.nome_completo,
      telefone: dados.telefone,
      email: dados.email,
      cpf: dados.cpf,
      data_nascimento: dados.data_nascimento,
      nome_responsavel: dados.nome_responsavel,
      telefone_responsavel: dados.telefone_responsavel,
      endereco_logradouro: dados.endereco_logradouro,
      endereco_numero: dados.endereco_numero,
      endereco_complemento: dados.endereco_complemento,
      endereco_bairro: dados.endereco_bairro,
      endereco_cidade: dados.endereco_cidade,
      endereco_uf: dados.endereco_uf,
      endereco_cep: dados.endereco_cep,
      profissao: dados.profissao,
      observacoes: dados.observacoes,
      fisioterapeuta_dono_id: dados.fisioterapeuta_dono_id ?? null,
      percentual_dono: dados.percentual_dono,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return erro<Paciente>(
        "conflito_dado_unico",
        "Já existe outro paciente com este CPF.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] atualizarPaciente`, error);
    return erro<Paciente>(
      "erro_interno",
      `Não foi possível salvar. Código: ${requestId}.`,
      requestId,
    );
  }

  if (!data) {
    return erro<Paciente>(
      "conflito_atualizacao",
      "Este paciente foi alterado por outra pessoa. Recarregue a página para ver a versão mais recente.",
      requestId,
    );
  }

  revalidatePath("/app/pacientes");
  revalidatePath(`/app/pacientes/${dados.id}`);
  return { ok: true, dados: data };
}

export async function arquivarPaciente(
  id: string,
  atualizado_em: string,
): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para arquivar pacientes.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pacientes")
    .update({ ativo: false, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] arquivarPaciente`, error);
    return erro<Paciente>(
      "erro_interno",
      `Não foi possível arquivar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Paciente>(
      "conflito_atualizacao",
      "Este paciente foi alterado por outra pessoa. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/pacientes");
  return { ok: true, dados: data };
}

export async function reativarPaciente(
  id: string,
  atualizado_em: string,
): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para reativar pacientes.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pacientes")
    .update({ ativo: true, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error || !data) {
    return erro<Paciente>(
      "conflito_atualizacao",
      "Operação não concluída. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/pacientes");
  return { ok: true, dados: data };
}
