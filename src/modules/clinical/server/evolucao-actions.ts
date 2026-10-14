"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import {
  evolucaoSchemaAtualizar,
  evolucaoSchemaRemover,
  evolucaoSchemaRestaurar,
} from "../domain/evolucao-schema";
import { sanitizarMarkdown } from "../domain/sanitizar-markdown";
import type { Evolucao } from "../domain/evolucao-types";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao<T>(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<T> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<T>(
    "validacao",
    "Verifique os campos da evolução.",
    requestId,
    detalhes,
  );
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) result[key] = value;
  return result;
}

async function autorizarEvolucao() {
  const auth1 = await autorizar("evolucoes.gerenciar.proprias");
  if (auth1.ok) return auth1;
  const auth2 = await autorizar("evolucoes.gerenciar.todas");
  if (auth2.ok) return auth2;
  return auth1;
}

export async function atualizarEvolucao(
  fd: FormData,
): Promise<ResultadoAcao<Evolucao>> {
  const requestId = gerarRequestId();
  const auth = await autorizarEvolucao();
  if (!auth.ok) {
    return erro<Evolucao>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = evolucaoSchemaAtualizar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Evolucao>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const corpoLimpo = sanitizarMarkdown(dados.corpo);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("evolucoes")
    .update({ corpo: corpoLimpo })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .is("removido_em", null)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] atualizarEvolucao`, error);
    return erro<Evolucao>(
      "erro_interno",
      `Erro ao salvar evolução. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Evolucao>(
      "conflito_atualizacao",
      "Evolução foi alterada ou está removida. Recarregue.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda`);
  revalidatePath(`/app/pacientes`);
  return { ok: true, dados: data };
}

export async function removerEvolucao(
  fd: FormData,
): Promise<ResultadoAcao<Evolucao>> {
  const requestId = gerarRequestId();
  const auth = await autorizarEvolucao();
  if (!auth.ok) {
    return erro<Evolucao>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = evolucaoSchemaRemover.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Evolucao>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("evolucoes")
    .update({
      removido_em: new Date().toISOString(),
      removido_por: auth.sessao.usuarioId,
      motivo_remocao: dados.motivo ?? null,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .is("removido_em", null)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] removerEvolucao`, error);
    return erro<Evolucao>(
      "erro_interno",
      `Erro ao remover evolução. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Evolucao>(
      "conflito_atualizacao",
      "Evolução já foi alterada ou removida.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda`);
  revalidatePath(`/app/pacientes`);
  return { ok: true, dados: data };
}

export async function restaurarEvolucao(
  fd: FormData,
): Promise<ResultadoAcao<Evolucao>> {
  const requestId = gerarRequestId();
  const auth = await autorizarEvolucao();
  if (!auth.ok) {
    return erro<Evolucao>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = evolucaoSchemaRestaurar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Evolucao>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("evolucoes")
    .update({
      removido_em: null,
      removido_por: null,
      motivo_remocao: null,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .not("removido_em", "is", null)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] restaurarEvolucao`, error);
    return erro<Evolucao>(
      "erro_interno",
      `Erro ao restaurar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Evolucao>(
      "conflito_atualizacao",
      "Evolução já foi alterada.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda`);
  revalidatePath(`/app/pacientes`);
  return { ok: true, dados: data };
}
