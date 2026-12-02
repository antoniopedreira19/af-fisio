"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import {
  fisioterapeutaSchemaCriar,
  fisioterapeutaSchemaEditar,
} from "../domain/fisioterapeuta-schema";
import type { Fisioterapeuta } from "../domain/fisioterapeuta-types";

import { contarConsultasFuturasAtivasDoFisio } from "./fisioterapeuta-queries";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<Fisioterapeuta> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<Fisioterapeuta>(
    "validacao",
    "Verifique os campos do formulário.",
    requestId,
    detalhes,
  );
}

export async function criarFisioterapeuta(
  formData: FormData,
): Promise<ResultadoAcao<Fisioterapeuta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    return erro<Fisioterapeuta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para cadastrar fisioterapeutas.",
      requestId,
    );
  }

  const parsed = fisioterapeutaSchemaCriar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  const resultado = await verificarEguardarIdempotencia<
    ResultadoAcao<Fisioterapeuta>
  >(dados.idempotency_key, auth.sessao.usuarioId, async () => {
    const { data, error } = await supabase
      .from("fisioterapeutas")
      .insert({
        nome_completo: dados.nome_completo,
        registro_profissional: dados.registro_profissional,
        email: dados.email,
        telefone: dados.telefone,
        user_id: dados.user_id,
        valor_turno: dados.valor_turno,
        percentual_consulta: dados.percentual_consulta,
        criado_por: auth.sessao.usuarioId,
        atualizado_por: auth.sessao.usuarioId,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return erro<Fisioterapeuta>(
          "conflito_dado_unico",
          "Este usuário já está vinculado a outro fisioterapeuta.",
          requestId,
        );
      }
      console.error(`[req_id=${requestId}] criarFisio`, error);
      return erro<Fisioterapeuta>(
        "erro_interno",
        `Não foi possível salvar. Código: ${requestId}.`,
        requestId,
      );
    }
    return { ok: true as const, dados: data };
  });

  if (resultado.ok) revalidatePath("/app/fisioterapeutas");
  return resultado;
}

export async function atualizarFisioterapeuta(
  formData: FormData,
): Promise<ResultadoAcao<Fisioterapeuta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    return erro<Fisioterapeuta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para editar fisioterapeutas.",
      requestId,
    );
  }

  const parsed = fisioterapeutaSchemaEditar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("fisioterapeutas")
    .update({
      nome_completo: dados.nome_completo,
      registro_profissional: dados.registro_profissional,
      email: dados.email,
      telefone: dados.telefone,
      user_id: dados.user_id,
      valor_turno: dados.valor_turno,
      percentual_consulta: dados.percentual_consulta,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return erro<Fisioterapeuta>(
        "conflito_dado_unico",
        "Este usuário já está vinculado a outro fisioterapeuta.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] atualizarFisio`, error);
    return erro<Fisioterapeuta>(
      "erro_interno",
      `Não foi possível salvar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Fisioterapeuta>(
      "conflito_atualizacao",
      "Este fisioterapeuta foi alterado por outra pessoa. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/fisioterapeutas");
  revalidatePath(`/app/fisioterapeutas/${dados.id}`);
  return { ok: true, dados: data };
}

export async function arquivarFisioterapeuta(
  id: string,
  atualizado_em: string,
): Promise<ResultadoAcao<Fisioterapeuta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    return erro<Fisioterapeuta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para arquivar fisioterapeutas.",
      requestId,
    );
  }

  const quantas = await contarConsultasFuturasAtivasDoFisio(id);
  if (quantas > 0) {
    return erro<Fisioterapeuta>(
      "estado_invalido",
      `Este fisioterapeuta tem ${quantas} consulta(s) futura(s) ativa(s). Reatribua ou cancele antes de arquivar.`,
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("fisioterapeutas")
    .update({ ativo: false, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] arquivarFisio`, error);
    return erro<Fisioterapeuta>(
      "erro_interno",
      `Não foi possível arquivar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Fisioterapeuta>(
      "conflito_atualizacao",
      "Este fisioterapeuta foi alterado por outra pessoa. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/fisioterapeutas");
  return { ok: true, dados: data };
}

export async function reativarFisioterapeuta(
  id: string,
  atualizado_em: string,
): Promise<ResultadoAcao<Fisioterapeuta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    return erro<Fisioterapeuta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para reativar.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("fisioterapeutas")
    .update({ ativo: true, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error || !data) {
    return erro<Fisioterapeuta>(
      "conflito_atualizacao",
      "Operação não concluída. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/fisioterapeutas");
  return { ok: true, dados: data };
}
