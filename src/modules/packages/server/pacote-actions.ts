"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarServicoPorId } from "@/modules/services/server/servico-queries";
import { calcularFim } from "@/modules/scheduling/domain/conflito";

import { pacoteSchemaCriar } from "../domain/pacote-schema";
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

  return verificarEguardarIdempotencia<ResultadoAcao<Pacote>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data: pacote, error: errPac } = await supabase
        .from("pacotes_sessao")
        .insert({
          paciente_id: dados.paciente_id,
          servico_id: dados.servico_id,
          fisioterapeuta_id: dados.fisioterapeuta_id ?? null,
          quantidade_total: dados.quantidade_total,
          preco_por_sessao: servico.preco,
          observacao: dados.observacao ?? null,
          criado_por: auth.sessao.usuarioId,
          atualizado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (errPac || !pacote) {
        console.error(`[req_id=${requestId}] criarPacote insert pacote`, errPac);
        return erro<Pacote>(
          "erro_interno",
          `Erro ao criar pacote. Código: ${requestId}.`,
          requestId,
        );
      }

      const linhasConsultas = dados.sessoes.map((s) => {
        const inicioIso = toIsoFromLocal(s.inicio_local);
        const fimIso = calcularFim(
          new Date(inicioIso),
          servico.duracao_minutos,
        ).toISOString();
        return {
          paciente_id: dados.paciente_id,
          servico_id: dados.servico_id,
          fisioterapeuta_id: dados.fisioterapeuta_id ?? null,
          inicio_em: inicioIso,
          fim_em: fimIso,
          preco_cobrado: servico.preco, // trigger força = pacote.preco_por_sessao
          pacote_id: pacote.id,
          criado_por: auth.sessao.usuarioId,
          atualizado_por: auth.sessao.usuarioId,
        };
      });

      const { error: errCons } = await supabase
        .from("consultas")
        .insert(linhasConsultas);

      if (errCons) {
        // Rollback manual: remove o pacote. As consultas que porventura entraram
        // já voltaram sozinhas pelo array insert (Postgres aborta no primeiro erro).
        await supabase.from("pacotes_sessao").delete().eq("id", pacote.id);

        if (errCons.code === "23P01") {
          return erro<Pacote>(
            "conflito_agenda",
            "Uma das sessões conflita com outra consulta do fisioterapeuta. Ajuste e tente de novo.",
            requestId,
          );
        }
        if (errCons.message?.includes("pacote_esgotado")) {
          return erro<Pacote>(
            "estado_invalido",
            "O pacote não comporta todas as sessões informadas.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] criarPacote insert consultas`, errCons);
        return erro<Pacote>(
          "erro_interno",
          `Erro ao criar sessões. Código: ${requestId}.`,
          requestId,
        );
      }

      revalidatePath("/app/agenda");
      revalidatePath(`/app/pacientes/${dados.paciente_id}`);
      return { ok: true as const, dados: pacote };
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
