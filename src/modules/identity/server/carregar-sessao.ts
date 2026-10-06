import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  capacidadesDePapeis,
  type Capacidade,
} from "../domain/capacidades";
import { ehPapelValido, type Papel } from "../domain/papeis";
import type {
  ResultadoAutorizacao,
  SessaoAutenticada,
} from "./contexto-autenticacao";

/**
 * Resolve a sessao do request atual.
 *
 * - Usa supabase.auth.getUser() que revalida contra o servidor Supabase
 *   (nao confia no cookie bruto).
 * - Carrega papeis da tabela usuarios_papeis, nunca de user_metadata.
 * - Deriva capacidades a partir dos papeis via o mapa canonico.
 */
export async function carregarSessaoAtual(): Promise<SessaoAutenticada | null> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const { data: papeisData, error: papeisError } = await supabase
    .from("usuarios_papeis")
    .select("papel")
    .eq("usuario_id", user.id);

  if (papeisError) {
    // Falha ao carregar papeis equivale a sem papeis para fins de autorizacao.
    // O erro tecnico ja foi logado pelo supabase-js; nao logamos payload aqui.
    return {
      usuarioId: user.id,
      email: user.email ?? null,
      papeis: [],
      capacidades: new Set(),
    };
  }

  const papeis: Papel[] = (papeisData ?? [])
    .map((linha) => linha.papel)
    .filter(ehPapelValido);

  return {
    usuarioId: user.id,
    email: user.email ?? null,
    papeis,
    capacidades: capacidadesDePapeis(papeis),
  };
}

export async function autorizar(
  capacidade: Capacidade,
): Promise<ResultadoAutorizacao> {
  const sessao = await carregarSessaoAtual();

  if (!sessao) {
    return { ok: false, motivo: "sem_sessao" };
  }

  if (sessao.papeis.length === 0) {
    return { ok: false, motivo: "sem_papel" };
  }

  if (!sessao.capacidades.has(capacidade)) {
    return { ok: false, motivo: "sem_capacidade" };
  }

  return { ok: true, sessao };
}
