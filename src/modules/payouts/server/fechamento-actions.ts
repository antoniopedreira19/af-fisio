"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import { calcularFechamentoSchema } from "../domain/calcular-fechamento-schema";
import { fecharFechamentoSchema } from "../domain/fechar-fechamento-schema";
import { ajusteFechamentoSchema } from "../domain/ajuste-fechamento-schema";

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

function mapearErroRPC<T>(mensagem: string, requestId: string): ResultadoAcao<T> {
  if (mensagem.includes("permissao_negada")) {
    return erro<T>("sem_permissao", "Você não tem permissão para esta ação.", requestId);
  }
  if (mensagem.includes("fechamento_fechado") || mensagem.includes("fechamento_ja_fechado")) {
    return erro<T>(
      "estado_invalido",
      "Este fechamento já está fechado — não pode mais ser alterado.",
      requestId,
    );
  }
  if (mensagem.includes("fechamento_nao_encontrado")) {
    return erro<T>("nao_encontrado", "Fechamento não encontrado.", requestId);
  }
  return erro<T>("erro_interno", `Erro na operação. Código: ${requestId}.`, requestId);
}

export async function calcularFechamento(
  fd: FormData,
): Promise<ResultadoAcao<{ fechamento_id: string }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("repasses.calcular");
  if (!auth.ok) {
    return erro(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para calcular repasses.",
      requestId,
    );
  }

  const parsed = calcularFechamentoSchema.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);
  const { fisioterapeuta_id, mes, ano } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("calcular_fechamento_repasse", {
    p_fisio: fisioterapeuta_id,
    p_mes: mes,
    p_ano: ano,
  });

  if (error) {
    console.error(`[req_id=${requestId}] calcularFechamento`, error);
    return mapearErroRPC(error.message, requestId);
  }

  revalidatePath("/app/repasses");
  revalidatePath(`/app/repasses/${data}`);
  return { ok: true, dados: { fechamento_id: data as string } };
}

export async function calcularFechamentoDoMesTodosFisios(input: {
  mes: number;
  ano: number;
}): Promise<ResultadoAcao<{ ids: string[]; erros: Array<{ fisio_id: string; motivo: string }> }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("repasses.calcular");
  if (!auth.ok) {
    return erro(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para calcular repasses.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: fisios, error: eFisios } = await supabase
    .from("fisioterapeutas")
    .select("id")
    .eq("ativo", true);
  if (eFisios) {
    console.error(`[req_id=${requestId}] listar fisios`, eFisios);
    return erro("erro_interno", `Erro. Código: ${requestId}.`, requestId);
  }

  const ids: string[] = [];
  const erros: Array<{ fisio_id: string; motivo: string }> = [];
  for (const f of fisios ?? []) {
    const { data, error } = await supabase.rpc("calcular_fechamento_repasse", {
      p_fisio: f.id,
      p_mes: input.mes,
      p_ano: input.ano,
    });
    if (error) {
      erros.push({ fisio_id: f.id, motivo: error.message });
    } else if (data) {
      ids.push(data as string);
    }
  }

  revalidatePath("/app/repasses");
  return { ok: true, dados: { ids, erros } };
}

export async function fecharFechamento(fd: FormData): Promise<ResultadoAcao<void>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("repasses.fechar");
  if (!auth.ok) {
    return erro(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para fechar repasses.",
      requestId,
    );
  }

  const parsed = fecharFechamentoSchema.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("fechar_fechamento_repasse", {
    p_fechamento_id: parsed.data.fechamento_id,
  });

  if (error) {
    console.error(`[req_id=${requestId}] fecharFechamento`, error);
    return mapearErroRPC(error.message, requestId);
  }

  revalidatePath("/app/repasses");
  revalidatePath(`/app/repasses/${parsed.data.fechamento_id}`);
  return { ok: true, dados: undefined };
}

export async function registrarAjuste(fd: FormData): Promise<ResultadoAcao<{ id: string }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("repasses.ajustar");
  if (!auth.ok) {
    return erro(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para registrar ajustes.",
      requestId,
    );
  }

  const parsed = ajusteFechamentoSchema.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("ajustes_fechamento")
    .insert({
      fechamento_id: parsed.data.fechamento_id,
      motivo: parsed.data.motivo,
      valor: parsed.data.valor,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error(`[req_id=${requestId}] registrarAjuste`, error);
    return erro("erro_interno", `Erro ao registrar ajuste. Código: ${requestId}.`, requestId);
  }

  revalidatePath(`/app/repasses/${parsed.data.fechamento_id}`);
  return { ok: true, dados: { id: data.id } };
}
