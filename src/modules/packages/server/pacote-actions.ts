"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarServicoPorId } from "@/modules/services/server/servico-queries";
import { calcularFim } from "@/modules/scheduling/domain/conflito";

import {
  pacoteSchemaCriar,
  pacoteSchemaEditarPreco,
} from "../domain/pacote-schema";
import type { Pacote } from "../domain/pacote-types";
import { listarCobrancasAbertasDoPacote } from "./pacote-queries";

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
    "Verifique os campos do formulário.",
    requestId,
    detalhes,
  );
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (key === "sessoes" && typeof value === "string") {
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

function toIsoFromLocal(local: string): string {
  // local: "YYYY-MM-DDTHH:MM" no fuso America/Sao_Paulo (-03:00 fixo)
  return new Date(`${local}:00-03:00`).toISOString();
}

export async function criarPacote(
  fd: FormData,
): Promise<ResultadoAcao<Pacote>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacotes.gerenciar");
  if (!auth.ok) {
    return erro<Pacote>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para criar pacotes.",
      requestId,
    );
  }

  const parsed = pacoteSchemaCriar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Pacote>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const servico = await buscarServicoPorId(dados.servico_id);
  if (!servico) {
    return erro<Pacote>("nao_encontrado", "Serviço não encontrado.", requestId);
  }

  const supabase = await createSupabaseServerClient();

  const sessoesPayload = dados.sessoes.map((s) => {
    const inicioIso = toIsoFromLocal(s.inicio_local);
    const fimIso = calcularFim(
      new Date(inicioIso),
      servico.duracao_minutos,
    ).toISOString();
    return { inicio_em: inicioIso, fim_em: fimIso };
  });

  return verificarEguardarIdempotencia<ResultadoAcao<Pacote>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data: pacote, error } = await supabase.rpc("criar_pacote_com_sessoes", {
        p_paciente_id: dados.paciente_id,
        p_servico_id: dados.servico_id,
        p_fisioterapeuta_id: dados.fisioterapeuta_id ?? (null as unknown as string),
        p_quantidade_total: dados.quantidade_total,
        p_preco_por_sessao: dados.preco_por_sessao,
        p_observacao: dados.observacao ?? (null as unknown as string),
        p_sessoes: sessoesPayload as unknown as never,
        p_criado_por: auth.sessao.usuarioId,
      });

      if (error) {
        if (error.code === "23P01") {
          return erro<Pacote>(
            "conflito_agenda",
            "Uma das sessões conflita com outra consulta do fisioterapeuta. Ajuste e tente de novo.",
            requestId,
          );
        }
        if (error.message?.includes("pacote_esgotado")) {
          return erro<Pacote>(
            "estado_invalido",
            "O pacote não comporta todas as sessões informadas.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] criarPacote RPC`, error);
        return erro<Pacote>(
          "erro_interno",
          `Erro ao criar pacote. Código: ${requestId}.`,
          requestId,
        );
      }

      revalidatePath("/app/agenda");
      revalidatePath(`/app/pacientes/${dados.paciente_id}`);
      return { ok: true as const, dados: pacote as unknown as Pacote };
    },
  );
}

export async function obterCobrancasAbertasDoPacote(
  pacote_id: string,
): Promise<Array<{ cobranca_id: string; valor_em_aberto: number }>> {
  const auth = await autorizar("pagamentos.ler");
  if (!auth.ok) return [];
  return listarCobrancasAbertasDoPacote(pacote_id);
}

export async function editarPrecoPacote(
  fd: FormData,
): Promise<ResultadoAcao<Pacote>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacotes.gerenciar");
  if (!auth.ok) {
    return erro<Pacote>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para editar pacotes.",
      requestId,
    );
  }

  const parsed = pacoteSchemaEditarPreco.safeParse(parseFormData(fd));
  if (!parsed.success) {
    return erroDeValidacao<Pacote>(parsed.error.issues, requestId);
  }
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: pacote, error } = await supabase.rpc("editar_preco_pacote", {
    p_pacote_id: dados.pacote_id,
    p_novo_preco: dados.preco_por_sessao,
    p_atualizado_por: auth.sessao.usuarioId,
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("preco_bloqueado_com_alocacao")) {
      return erro<Pacote>(
        "estado_invalido",
        "Já há pagamento alocado em alguma sessão deste pacote. Estorne antes de editar o preço.",
        requestId,
      );
    }
    if (msg.includes("pacote_nao_encontrado")) {
      return erro<Pacote>("nao_encontrado", "Pacote não encontrado.", requestId);
    }
    if (msg.includes("preco_invalido")) {
      return erro<Pacote>(
        "validacao",
        "Preço informado é inválido.",
        requestId,
      );
    }
    if (msg.includes("sem_permissao")) {
      return erro<Pacote>(
        "sem_permissao",
        "Você não tem permissão para editar pacotes.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] editarPrecoPacote RPC`, error);
    return erro<Pacote>(
      "erro_interno",
      `Erro ao editar preço do pacote. Código: ${requestId}.`,
      requestId,
    );
  }

  revalidatePath(`/app/pacientes/${(pacote as unknown as Pacote).paciente_id}`);
  revalidatePath("/app/agenda");
  return { ok: true as const, dados: pacote as unknown as Pacote };
}
