import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Servico } from "../domain/servico-types";

export async function listarServicos(
  opcoes: { incluirInativos?: boolean } = {},
): Promise<Servico[]> {
  const { incluirInativos = false } = opcoes;
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("servicos").select("*").order("nome");
  if (!incluirInativos) query = query.eq("ativo", true);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function buscarServicoPorId(id: string): Promise<Servico | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("servicos")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function contarConsultasFuturasAtivasDoServico(
  servico_id: string,
): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const agora = new Date().toISOString();
  const { count, error } = await supabase
    .from("consultas")
    .select("id", { count: "exact", head: true })
    .eq("servico_id", servico_id)
    .gte("inicio_em", agora)
    .not("status", "in", "(cancelada,falta,concluida)");
  if (error) throw error;
  return count ?? 0;
}
