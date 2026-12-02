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

  const [papeisRes, flagsRes] = await Promise.all([
    supabase.from("usuarios_papeis").select("papel").eq("usuario_id", user.id),
    supabase
      .from("usuarios_app")
      .select("precisa_trocar_senha")
      .eq("usuario_id", user.id)
      .maybeSingle(),
  ]);

  // Usuários sem linha em usuarios_app são tratados como veteranos (não trocam).
  // Default `true` só aplica a novos inserts via admin.createUser + upsert.
  const precisaTrocarSenha = flagsRes.data?.precisa_trocar_senha ?? false;

  if (papeisRes.error) {
    return {
      usuarioId: user.id,
      email: user.email ?? null,
      papeis: [],
      capacidades: new Set(),
      precisaTrocarSenha,
    };
  }

  const papeis: Papel[] = (papeisRes.data ?? [])
    .map((linha) => linha.papel)
    .filter(ehPapelValido);

  return {
    usuarioId: user.id,
    email: user.email ?? null,
    papeis,
    capacidades: capacidadesDePapeis(papeis),
    precisaTrocarSenha,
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
