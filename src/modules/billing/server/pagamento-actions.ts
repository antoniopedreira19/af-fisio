"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  alocacaoSchemaCriar,
  alocacaoSchemaRemover,
  cancelarConsultaComPagamentoSchema,
  pagamentoSchemaCriar,
  pagamentoSchemaEstornar,
} from "../domain/pagamento-schema";
import type { Pagamento } from "../domain/pagamento-types";
import type { AlocacaoPagamento } from "../domain/alocacao-types";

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
  return erro<T>("validacao", "Verifique os campos do formulário.", requestId, detalhes);
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (key === "alocacoes" && typeof value === "string") {
      try {
        result[key] = JSON.parse(value);
      } catch {
        result[key] = [];
      }
    } else {
      result[key] = value;
    }
  }
  return result;
}

function mapErroBanco<T>(
  message: string | undefined,
  requestId: string,
): ResultadoAcao<T> | null {
  if (!message) return null;
  if (message.includes("saldo_insuficiente")) {
    return erro<T>(
      "saldo_insuficiente",
      "O valor excede o saldo disponível deste pagamento.",
      requestId,
    );
  }
  if (message.includes("valor_excede_cobranca")) {
    return erro<T>(
      "valor_excede_cobranca",
      "O valor excede o total desta cobrança.",
      requestId,
    );
  }
  if (message.includes("pagamento_estornado")) {
    return erro<T>(
      "pagamento_estornado",
      "Este pagamento já foi estornado.",
      requestId,
    );
  }
  if (message.includes("cobranca_cancelada")) {
    return erro<T>(
      "cobranca_cancelada",
      "Esta cobrança foi cancelada.",
      requestId,
    );
  }
  if (message.includes("preco_bloqueado_com_alocacao")) {
    return erro<T>(
      "estado_invalido",
      "A cobrança desta consulta tem pagamento alocado. Estornar antes de editar.",
      requestId,
    );
  }
  return null;
}

export async function registrarPagamento(
  fd: FormData,
): Promise<ResultadoAcao<Pagamento>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.gerenciar");
  if (!auth.ok) {
    return erro<Pagamento>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para registrar pagamentos.",
      requestId,
    );
  }

  const parsed = pagamentoSchemaCriar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Pagamento>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const somaAloc = dados.alocacoes.reduce((s, a) => s + Number(a.valor_alocado), 0);
  if (somaAloc > dados.valor_total + 0.001) {
    return erro<Pagamento>(
      "saldo_insuficiente",
      "A soma das alocações excede o valor do pagamento.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<Pagamento>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data: pagamento, error: errPag } = await supabase
        .from("pagamentos")
        .insert({
          paciente_id: dados.paciente_id,
          valor_total: dados.valor_total,
          meio: dados.meio,
          recebido_em: dados.recebido_em,
          observacao: dados.observacao ?? null,
          criado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (errPag || !pagamento) {
        console.error(`[req_id=${requestId}] registrarPagamento insert`, errPag);
        return erro<Pagamento>(
          "erro_interno",
          `Erro ao registrar pagamento. Código: ${requestId}.`,
          requestId,
        );
      }

      if (dados.alocacoes.length > 0) {
        const { error: errAloc } = await supabase
          .from("alocacoes_pagamento")
          .insert(
            dados.alocacoes.map((a) => ({
              pagamento_id: pagamento.id,
              cobranca_id: a.cobranca_id,
              valor_alocado: a.valor_alocado,
              criado_por: auth.sessao.usuarioId,
            })),
          );

        if (errAloc) {
          const mapped = mapErroBanco<Pagamento>(errAloc.message, requestId);
          if (mapped) return mapped;
          console.error(`[req_id=${requestId}] registrarPagamento aloc`, errAloc);
          return erro<Pagamento>(
            "erro_interno",
            `Erro ao alocar pagamento. Código: ${requestId}.`,
            requestId,
          );
        }
      }

      revalidatePath("/app/financeiro");
      revalidatePath(`/app/pacientes/${dados.paciente_id}`);
      return { ok: true as const, dados: pagamento };
    },
  );
}

export async function alocarCredito(
  fd: FormData,
): Promise<ResultadoAcao<AlocacaoPagamento>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.gerenciar");
  if (!auth.ok) {
    return erro<AlocacaoPagamento>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = alocacaoSchemaCriar.safeParse(parseFormData(fd));
  if (!parsed.success)
    return erroDeValidacao<AlocacaoPagamento>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<AlocacaoPagamento>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data, error } = await supabase
        .from("alocacoes_pagamento")
        .insert({
          pagamento_id: dados.pagamento_id,
          cobranca_id: dados.cobranca_id,
          valor_alocado: dados.valor_alocado,
          criado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (error) {
        const mapped = mapErroBanco<AlocacaoPagamento>(error.message, requestId);
        if (mapped) return mapped;
        console.error(`[req_id=${requestId}] alocarCredito`, error);
        return erro<AlocacaoPagamento>(
          "erro_interno",
          `Erro. Código: ${requestId}.`,
          requestId,
        );
      }

      revalidatePath("/app/financeiro");
      return { ok: true, dados: data };
    },
  );
}

export async function estornarPagamento(
  fd: FormData,
): Promise<ResultadoAcao<Pagamento>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.estornar");
  if (!auth.ok) {
    return erro<Pagamento>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para estornar.",
      requestId,
    );
  }

  const parsed = pagamentoSchemaEstornar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Pagamento>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<Pagamento>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { error: errEst } = await supabase
        .from("estornos_pagamento")
        .insert({
          pagamento_id: dados.pagamento_id,
          motivo: dados.motivo ?? null,
          estornado_por: auth.sessao.usuarioId,
        });

      if (errEst) {
        if (errEst.code === "23505") {
          return erro<Pagamento>(
            "pagamento_ja_estornado",
            "Este pagamento já foi estornado.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] estornar`, errEst);
        return erro<Pagamento>(
          "erro_interno",
          `Erro. Código: ${requestId}.`,
          requestId,
        );
      }

      const { data } = await supabase
        .from("pagamentos")
        .select()
        .eq("id", dados.pagamento_id)
        .single();

      revalidatePath("/app/financeiro");
      if (data) revalidatePath(`/app/pacientes/${data.paciente_id}`);
      return { ok: true as const, dados: data as Pagamento };
    },
  );
}

export async function desalocar(fd: FormData): Promise<ResultadoAcao<void>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.gerenciar");
  if (!auth.ok) {
    return erro<void>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = alocacaoSchemaRemover.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<void>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("alocacoes_pagamento")
    .delete()
    .eq("id", dados.alocacao_id);

  if (error) {
    console.error(`[req_id=${requestId}] desalocar`, error);
    return erro<void>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
  }

  revalidatePath("/app/financeiro");
  return { ok: true, dados: undefined };
}

export async function cancelarConsultaComPagamento(
  fd: FormData,
): Promise<ResultadoAcao<void>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<void>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = cancelarConsultaComPagamentoSchema.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<void>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<void>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data: cobranca } = await supabase
        .from("cobrancas")
        .select("id, paciente_id")
        .eq("consulta_id", dados.consulta_id)
        .maybeSingle();

      if (!cobranca) {
        return erro<void>("nao_encontrado", "Cobrança não encontrada.", requestId);
      }

      const { data: alocacoes } = await supabase
        .from("alocacoes_pagamento")
        .select("id, pagamento_id")
        .eq("cobranca_id", cobranca.id);

      const lista = (alocacoes ?? []) as Array<{ id: string; pagamento_id: string }>;

      // 1. Remover alocações
      for (const a of lista) {
        const { error: errDel } = await supabase
          .from("alocacoes_pagamento")
          .delete()
          .eq("id", a.id);
        if (errDel) {
          console.error(`[req_id=${requestId}] cancelar desaloc`, errDel);
          return erro<void>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
        }
      }

      // 2. Se modo = estornar, estornar os pagamentos únicos
      if (dados.modo === "estornar") {
        const pagamentosUnicos = Array.from(new Set(lista.map((a) => a.pagamento_id)));
        for (const pagamentoId of pagamentosUnicos) {
          const { error: errEst } = await supabase
            .from("estornos_pagamento")
            .insert({
              pagamento_id: pagamentoId,
              motivo: dados.motivo ?? "cancelamento de consulta",
              estornado_por: auth.sessao.usuarioId,
            });
          if (errEst && errEst.code !== "23505") {
            console.error(`[req_id=${requestId}] cancelar estorno`, errEst);
            return erro<void>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
          }
        }
      }

      // 3. Cancelar a consulta (trigger de cobrança cancela também, pois alocações sumiram)
      const { error: errConsulta } = await supabase
        .from("consultas")
        .update({ status: "cancelada", atualizado_por: auth.sessao.usuarioId })
        .eq("id", dados.consulta_id)
        .eq("atualizado_em", dados.atualizado_em);
      if (errConsulta) {
        console.error(`[req_id=${requestId}] cancelar consulta`, errConsulta);
        return erro<void>(
          "erro_interno",
          `Erro ao cancelar consulta. Código: ${requestId}.`,
          requestId,
        );
      }

      revalidatePath("/app/agenda");
      revalidatePath(`/app/agenda/${dados.consulta_id}`);
      revalidatePath(`/app/pacientes/${cobranca.paciente_id}`);
      return { ok: true as const, dados: undefined };
    },
  );
}
