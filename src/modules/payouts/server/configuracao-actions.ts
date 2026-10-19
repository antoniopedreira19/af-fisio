"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import { configuracaoRepasseSchema } from "../domain/configuracao-repasse-schema";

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
  return erro<T>("validacao", "Verifique os campos.", requestId, detalhes);
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) result[key] = value;
  return result;
}

export async function criarVigenciaConfiguracao(
  fd: FormData,
): Promise<ResultadoAcao<{ id: string }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("configuracoes_repasse.gerenciar");
  if (!auth.ok) {
    return erro(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para alterar configurações.",
      requestId,
    );
  }

  const parsed = configuracaoRepasseSchema.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("configuracoes_repasse")
    .insert({
      vigente_desde: parsed.data.vigente_desde,
      valor_turno_default: parsed.data.valor_turno_default,
      imposto_pct: parsed.data.imposto_pct,
      taxa_cartao_pct: parsed.data.taxa_cartao_pct,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error(`[req_id=${requestId}] criarVigenciaConfiguracao`, error);
    if (error?.code === "23505") {
      return erro(
        "conflito_dado_unico",
        "Já existe configuração para esta data de vigência.",
        requestId,
      );
    }
    return erro("erro_interno", `Erro ao criar configuração. Código: ${requestId}.`, requestId);
  }

  revalidatePath("/app/repasses");
  return { ok: true, dados: { id: data.id } };
}
