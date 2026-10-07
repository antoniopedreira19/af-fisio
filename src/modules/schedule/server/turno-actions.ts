"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { erro, type ResultadoAcao } from "@/lib/action-result";

import {
  copiarSemanaSchema,
  turnoEscalaSchemaCriar,
} from "../domain/turno-schema";
import type { TurnoEscala } from "../domain/turno-types";

export async function criarTurno(formData: FormData): Promise<ResultadoAcao<TurnoEscala>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("turnos.gerenciar");
  if (!auth.ok) {
    return erro<TurnoEscala>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para criar turnos.",
      requestId,
    );
  }

  const parsed = turnoEscalaSchemaCriar.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    const detalhes: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      (detalhes[path] ??= []).push(issue.message);
    }
    return erro<TurnoEscala>("validacao", "Verifique os campos.", requestId, detalhes);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data, error } = await supabase
        .from("turnos_escala")
        .insert({
          fisioterapeuta_id: dados.fisioterapeuta_id,
          data: dados.data,
          turno: dados.turno,
          criado_por: auth.sessao.usuarioId,
          atualizado_por: auth.sessao.usuarioId,
          valor_turno_snapshot: 0, // overriden by trigger
        })
        .select()
        .single();

      if (error) {
        if (error.code === "23505") {
          return erro<TurnoEscala>(
            "conflito_dado_unico",
            "Este fisio já está escalado neste turno neste dia.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] criarTurno`, error);
        return erro<TurnoEscala>(
          "erro_interno",
          `Erro ao criar turno. Código: ${requestId}.`,
          requestId,
        );
      }

      revalidatePath("/app/escala");
      return { ok: true as const, dados: data };
    },
  );
}

export async function removerTurno(id: string): Promise<ResultadoAcao<{ id: string }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("turnos.gerenciar");
  if (!auth.ok) {
    return erro<{ id: string }>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para remover turnos.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("turnos_escala").delete().eq("id", id);
  if (error) {
    console.error(`[req_id=${requestId}] removerTurno`, error);
    return erro<{ id: string }>(
      "erro_interno",
      `Erro ao remover. Código: ${requestId}.`,
      requestId,
    );
  }

  revalidatePath("/app/escala");
  return { ok: true, dados: { id } };
}

export async function copiarSemana(formData: FormData): Promise<ResultadoAcao<{ copiados: number }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("turnos.gerenciar");
  if (!auth.ok) {
    return erro<{ copiados: number }>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = copiarSemanaSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return erro<{ copiados: number }>("validacao", "Datas inválidas.", requestId);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data, error } = await supabase.rpc("copiar_turnos_semana", {
        p_semana_origem: dados.semana_origem,
        p_semana_destino: dados.semana_destino,
      });

      if (error) {
        console.error(`[req_id=${requestId}] copiarSemana`, error);
        return erro<{ copiados: number }>(
          "erro_interno",
          `Erro ao copiar semana. Código: ${requestId}.`,
          requestId,
        );
      }

      revalidatePath("/app/escala");
      return { ok: true as const, dados: { copiados: Number(data ?? 0) } };
    },
  );
}
