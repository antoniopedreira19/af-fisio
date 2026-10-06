import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Verifica se uma mutacao com esta chave + usuario ja foi executada.
 * Se sim, retorna o resultado anterior. Se nao, executa fn, guarda e retorna.
 *
 * TTL de 24h aplicado via cleanup lazy (nao implementado neste MVP;
 * TASK 009 pode adicionar pg_cron para expurgo).
 */
export async function verificarEguardarIdempotencia<T>(
  key: string,
  userId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const supabase = await createSupabaseServerClient();

  const { data: existente } = await supabase
    .from("idempotencia_mutacoes")
    .select("resultado")
    .eq("chave", key)
    .eq("usuario_id", userId)
    .maybeSingle();

  if (existente) {
    return existente.resultado as T;
  }

  const resultado = await fn();

  await supabase.from("idempotencia_mutacoes").insert({
    chave: key,
    usuario_id: userId,
    resultado: resultado as never,
  });

  return resultado;
}
