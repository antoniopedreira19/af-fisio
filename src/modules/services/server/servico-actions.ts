"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import {
  servicoSchemaCriar,
  servicoSchemaEditar,
} from "../domain/servico-schema";
import type { Servico } from "../domain/servico-types";

import { contarConsultasFuturasAtivasDoServico } from "./servico-queries";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<Servico> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<Servico>(
    "validacao",
    "Verifique os campos do formulário.",
    requestId,
    detalhes,
  );
}

export async function criarServico(
  formData: FormData,
): Promise<ResultadoAcao<Servico>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("servicos.gerenciar");
  if (!auth.ok) {
    return erro<Servico>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para cadastrar serviços.",
      requestId,
    );
  }

  const parsed = servicoSchemaCriar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  const resultado = await verificarEguardarIdempotencia<ResultadoAcao<Servico>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data, error } = await supabase
        .from("servicos")
        .insert({
          nome: dados.nome,
          descricao: dados.descricao,
          duracao_minutos: dados.duracao_minutos,
          preco: dados.preco,
          criado_por: auth.sessao.usuarioId,
          atualizado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (error) {
        if (error.code === "23505") {
          return erro<Servico>(
            "conflito_dado_unico",
            "Já existe um serviço com este nome.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] criarServico`, error);
        return erro<Servico>(
          "erro_interno",
          `Não foi possível salvar. Código: ${requestId}.`,
          requestId,
        );
      }
      return { ok: true as const, dados: data };
    },
  );

  if (resultado.ok) revalidatePath("/app/servicos");
  return resultado;
}

export async function atualizarServico(
  formData: FormData,
): Promise<ResultadoAcao<Servico>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("servicos.gerenciar");
  if (!auth.ok) {
    return erro<Servico>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para editar serviços.",
      requestId,
    );
  }

  const parsed = servicoSchemaEditar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("servicos")
    .update({
      nome: dados.nome,
      descricao: dados.descricao,
      duracao_minutos: dados.duracao_minutos,
      preco: dados.preco,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return erro<Servico>(
        "conflito_dado_unico",
        "Já existe outro serviço com este nome.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] atualizarServico`, error);
    return erro<Servico>(
      "erro_interno",
      `Não foi possível salvar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Servico>(
      "conflito_atualizacao",
      "Este serviço foi alterado por outra pessoa. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/servicos");
  revalidatePath(`/app/servicos/${dados.id}`);
  return { ok: true, dados: data };
}

export async function arquivarServico(
  id: string,
  atualizado_em: string,
): Promise<ResultadoAcao<Servico>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("servicos.gerenciar");
  if (!auth.ok) {
    return erro<Servico>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para arquivar serviços.",
      requestId,
    );
  }

  const quantas = await contarConsultasFuturasAtivasDoServico(id);
  if (quantas > 0) {
    return erro<Servico>(
      "estado_invalido",
      `Este serviço tem ${quantas} consulta(s) futura(s) ativa(s). Cancele ou reatribua antes de arquivar.`,
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("servicos")
    .update({ ativo: false, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] arquivarServico`, error);
    return erro<Servico>(
      "erro_interno",
      `Não foi possível arquivar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Servico>(
      "conflito_atualizacao",
      "Este serviço foi alterado por outra pessoa. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/servicos");
  return { ok: true, dados: data };
}

export async function reativarServico(
  id: string,
  atualizado_em: string,
): Promise<ResultadoAcao<Servico>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("servicos.gerenciar");
  if (!auth.ok) {
    return erro<Servico>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para reativar.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("servicos")
    .update({ ativo: true, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error || !data) {
    return erro<Servico>(
      "conflito_atualizacao",
      "Operação não concluída. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/servicos");
  return { ok: true, dados: data };
}
