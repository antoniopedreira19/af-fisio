"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import {
  autorizar,
  carregarSessaoAtual,
} from "@/modules/identity/server/carregar-sessao";
import { buscarServicoPorId } from "@/modules/services/server/servico-queries";

import { calcularFim } from "../domain/conflito";
import {
  consultaSchemaAtribuirFisio,
  consultaSchemaCriar,
  consultaSchemaEditarObservacoes,
  consultaSchemaMudarModalidade,
  consultaSchemaMudarStatus,
  consultaSchemaRemarcar,
} from "../domain/consulta-schema";
import { turnoDoHorario } from "@/modules/schedule/domain/turno";
import { fisiosEscaladosNoTurno } from "@/modules/schedule/server/turno-queries";
import type { Consulta } from "../domain/consulta-types";
import { podeTransicionar } from "../domain/status-consulta";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<Consulta> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<Consulta>(
    "validacao",
    "Verifique os campos do formulário.",
    requestId,
    detalhes,
  );
}

export async function criarConsulta(
  formData: FormData,
): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para criar consultas.",
      requestId,
    );
  }

  const parsed = consultaSchemaCriar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const dados = parsed.data;
  const servico = await buscarServicoPorId(dados.servico_id);
  if (!servico) {
    return erro<Consulta>("nao_encontrado", "Serviço não encontrado.", requestId);
  }

  const inicio = new Date(dados.inicio_em);
  const fim = calcularFim(inicio, servico.duracao_minutos);

  const supabase = await createSupabaseServerClient();

  let modalidade = dados.modalidade_repasse ?? null;
  let percentualSnapshot: number | null = null;

  if (dados.fisioterapeuta_id) {
    if (!modalidade) {
      const turno = turnoDoHorario(inicio.toISOString());
      if (turno) {
        const dataLocal = inicio.toLocaleDateString("en-CA", {
          timeZone: "America/Sao_Paulo",
        });
        const escalados = await fisiosEscaladosNoTurno(dataLocal, turno);
        modalidade = escalados.includes(dados.fisioterapeuta_id)
          ? "turno"
          : "percentual";
      } else {
        modalidade = "percentual";
      }
    }

    if (modalidade === "percentual") {
      const { data: fisio } = await supabase
        .from("fisioterapeutas")
        .select("percentual_consulta")
        .eq("id", dados.fisioterapeuta_id)
        .maybeSingle();
      percentualSnapshot = fisio?.percentual_consulta ?? 0;
    }
  } else {
    modalidade = null;
  }

  const resultado = await verificarEguardarIdempotencia<ResultadoAcao<Consulta>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data, error } = await supabase
        .from("consultas")
        .insert({
          paciente_id: dados.paciente_id,
          servico_id: dados.servico_id,
          fisioterapeuta_id: dados.fisioterapeuta_id ?? null,
          inicio_em: inicio.toISOString(),
          fim_em: fim.toISOString(),
          preco_cobrado: dados.preco_cobrado,
          observacoes: dados.observacoes,
          modalidade_repasse: modalidade,
          percentual_snapshot: percentualSnapshot,
          criado_por: auth.sessao.usuarioId,
          atualizado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (error) {
        if (error.code === "23P01") {
          return erro<Consulta>(
            "conflito_agenda",
            "Este fisioterapeuta já tem outra consulta nesse horário. Escolha outro horário ou outro profissional.",
            requestId,
          );
        }
        if (error.message?.includes("modalidade_turno_sem_turno")) {
          return erro<Consulta>(
            "estado_invalido",
            "Para marcar como turno, o fisioterapeuta precisa estar escalado neste turno.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] criarConsulta`, error);
        return erro<Consulta>(
          "erro_interno",
          `Não foi possível criar a consulta. Código: ${requestId}.`,
          requestId,
        );
      }
      return { ok: true as const, dados: data };
    },
  );

  if (resultado.ok) revalidatePath("/app/agenda");
  return resultado;
}

export async function mudarStatusConsulta(
  formData: FormData,
): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const sessao = await carregarSessaoAtual();
  if (!sessao) return erro<Consulta>("nao_autenticado", "Sessão expirada.", requestId);

  const parsed = consultaSchemaMudarStatus.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: atual } = await supabase
    .from("consultas")
    .select("status, fisioterapeuta_id")
    .eq("id", dados.id)
    .maybeSingle();
  if (!atual) {
    return erro<Consulta>("nao_encontrado", "Consulta não encontrada.", requestId);
  }

  if (!podeTransicionar(atual.status, dados.novo_status)) {
    return erro<Consulta>(
      "estado_invalido",
      `Não é permitido mudar de "${atual.status}" para "${dados.novo_status}".`,
      requestId,
    );
  }

  const { data, error } = await supabase
    .from("consultas")
    .update({ status: dados.novo_status, atualizado_por: sessao.usuarioId })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23514") {
      return erro<Consulta>(
        "estado_invalido",
        "Para concluir, atribua um fisioterapeuta primeiro.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] mudarStatus`, error);
    return erro<Consulta>(
      "erro_interno",
      `Não foi possível alterar status. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Consulta>(
      "conflito_atualizacao",
      "Esta consulta foi alterada por outra pessoa. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/agenda");
  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados: data };
}

export async function remarcarConsulta(
  formData: FormData,
): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para remarcar.",
      requestId,
    );
  }

  const parsed = consultaSchemaRemarcar.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: atual } = await supabase
    .from("consultas")
    .select("status, servico_id")
    .eq("id", dados.id)
    .maybeSingle();
  if (!atual) {
    return erro<Consulta>("nao_encontrado", "Consulta não encontrada.", requestId);
  }
  if (atual.status !== "agendada" && atual.status !== "confirmada") {
    return erro<Consulta>(
      "estado_invalido",
      "Só é possível remarcar consultas agendadas ou confirmadas.",
      requestId,
    );
  }

  const servico = await buscarServicoPorId(atual.servico_id);
  if (!servico) {
    return erro<Consulta>(
      "nao_encontrado",
      "Serviço da consulta não encontrado.",
      requestId,
    );
  }

  const inicio = new Date(dados.inicio_em);
  const fim = calcularFim(inicio, servico.duracao_minutos);

  const { data, error } = await supabase
    .from("consultas")
    .update({
      inicio_em: inicio.toISOString(),
      fim_em: fim.toISOString(),
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23P01") {
      return erro<Consulta>(
        "conflito_agenda",
        "O fisioterapeuta já tem outra consulta no novo horário.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] remarcar`, error);
    return erro<Consulta>(
      "erro_interno",
      `Não foi possível remarcar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Consulta>(
      "conflito_atualizacao",
      "Esta consulta foi alterada por outra pessoa.",
      requestId,
    );
  }

  revalidatePath("/app/agenda");
  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados: data };
}

export async function atribuirFisio(
  formData: FormData,
): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = consultaSchemaAtribuirFisio.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  // Buscar inicio_em pra calcular modalidade default
  const { data: consultaAtual } = await supabase
    .from("consultas")
    .select("inicio_em")
    .eq("id", dados.id)
    .maybeSingle();
  if (!consultaAtual) {
    return erro<Consulta>("nao_encontrado", "Consulta não encontrada.", requestId);
  }

  // Default inteligente de modalidade quando fisio está sendo atribuído
  let modalidade = dados.modalidade_repasse;
  let percentualSnapshot: number | null = null;

  if (dados.fisioterapeuta_id && !modalidade) {
    const turno = turnoDoHorario(consultaAtual.inicio_em);
    if (turno) {
      const dataLocal = new Date(consultaAtual.inicio_em)
        .toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const escalados = await fisiosEscaladosNoTurno(dataLocal, turno);
      modalidade = escalados.includes(dados.fisioterapeuta_id)
        ? "turno"
        : "percentual";
    } else {
      modalidade = "percentual";
    }
  }

  if (modalidade === "percentual" && dados.fisioterapeuta_id) {
    const { data: fisio } = await supabase
      .from("fisioterapeutas")
      .select("percentual_consulta")
      .eq("id", dados.fisioterapeuta_id)
      .maybeSingle();
    percentualSnapshot = fisio?.percentual_consulta ?? 0;
  }

  const { data, error } = await supabase
    .from("consultas")
    .update({
      fisioterapeuta_id: dados.fisioterapeuta_id,
      modalidade_repasse: dados.fisioterapeuta_id ? modalidade ?? null : null,
      percentual_snapshot: dados.fisioterapeuta_id ? percentualSnapshot : null,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .not("status", "eq", "concluida")
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23P01") {
      return erro<Consulta>(
        "conflito_agenda",
        "Este fisioterapeuta já tem outra consulta nesse horário.",
        requestId,
      );
    }
    if (error.message?.includes("modalidade_turno_sem_turno")) {
      return erro<Consulta>(
        "estado_invalido",
        "Para marcar como turno, o fisioterapeuta precisa estar escalado neste turno. Adicione à escala primeiro ou escolha percentual.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] atribuir`, error);
    return erro<Consulta>(
      "erro_interno",
      `Erro ao atribuir. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Consulta>(
      "conflito_atualizacao",
      "Esta consulta foi alterada por outra pessoa ou está concluída. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/agenda");
  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados: data };
}

export async function mudarModalidadeConsulta(
  formData: FormData,
): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = consultaSchemaMudarModalidade.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  const { data: consultaAtual } = await supabase
    .from("consultas")
    .select("fisioterapeuta_id")
    .eq("id", dados.id)
    .maybeSingle();

  if (!consultaAtual?.fisioterapeuta_id) {
    return erro<Consulta>(
      "estado_invalido",
      "Atribua um fisioterapeuta antes de definir a modalidade.",
      requestId,
    );
  }

  let percentualSnapshot: number | null = null;
  if (dados.modalidade_repasse === "percentual") {
    const { data: fisio } = await supabase
      .from("fisioterapeutas")
      .select("percentual_consulta")
      .eq("id", consultaAtual.fisioterapeuta_id)
      .maybeSingle();
    percentualSnapshot = fisio?.percentual_consulta ?? 0;
  }

  const { data, error } = await supabase
    .from("consultas")
    .update({
      modalidade_repasse: dados.modalidade_repasse,
      percentual_snapshot: percentualSnapshot,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.message?.includes("modalidade_turno_sem_turno")) {
      return erro<Consulta>(
        "estado_invalido",
        "Para marcar como turno, o fisioterapeuta precisa estar escalado neste turno.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] mudarModalidade`, error);
    return erro<Consulta>(
      "erro_interno",
      `Erro. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Consulta>(
      "conflito_atualizacao",
      "Consulta foi alterada. Recarregue.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados: data };
}

export async function editarObservacoes(
  formData: FormData,
): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const sessao = await carregarSessaoAtual();
  if (!sessao) return erro<Consulta>("nao_autenticado", "Sessão expirada.", requestId);

  const parsed = consultaSchemaEditarObservacoes.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .update({ observacoes: dados.observacoes, atualizado_por: sessao.usuarioId })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error || !data) {
    return erro<Consulta>(
      "conflito_atualizacao",
      "Operação não concluída. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados: data };
}
