"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import { prontuarioSchemaAtualizar } from "../domain/prontuario-schema";
import { sanitizarMarkdown } from "../domain/sanitizar-markdown";
import type { Prontuario } from "../domain/prontuario-types";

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
    "Verifique os campos do prontuário.",
    requestId,
    detalhes,
  );
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) result[key] = value;
  return result;
}

export async function atualizarProntuario(
  fd: FormData,
): Promise<ResultadoAcao<Prontuario>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("prontuarios.editar.vinculados");
  const auth2 = !auth.ok ? await autorizar("prontuarios.editar.todos") : null;
  if (!auth.ok && (!auth2 || !auth2.ok)) {
    const motivo = auth2?.motivo ?? auth.motivo;
    return erro<Prontuario>(
      motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para editar prontuário.",
      requestId,
    );
  }
  const sessao = auth.ok ? auth.sessao : auth2!.ok ? auth2!.sessao : null;
  if (!sessao) {
    return erro<Prontuario>("sem_permissao", "Permissão insuficiente.", requestId);
  }

  const parsed = prontuarioSchemaAtualizar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Prontuario>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const corpoLimpo = sanitizarMarkdown(dados.corpo);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("prontuarios")
    .update({ corpo: corpoLimpo })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] atualizarProntuario`, error);
    return erro<Prontuario>(
      "erro_interno",
      `Erro ao salvar prontuário. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Prontuario>(
      "conflito_atualizacao",
      "Prontuário foi alterado por outra pessoa. Recarregue.",
      requestId,
    );
  }

  revalidatePath(`/app/pacientes/${data.paciente_id}/prontuario`);
  return { ok: true, dados: data };
}
