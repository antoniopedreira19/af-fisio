import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Fisioterapeuta } from "../domain/fisioterapeuta-types";

export async function listarFisioterapeutas(
  opcoes: { incluirInativos?: boolean } = {},
): Promise<Fisioterapeuta[]> {
  const { incluirInativos = false } = opcoes;
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("fisioterapeutas").select("*").order("nome_completo");
  if (!incluirInativos) query = query.eq("ativo", true);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function buscarFisioterapeutaPorId(
  id: string,
): Promise<Fisioterapeuta | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("fisioterapeutas")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function contarConsultasFuturasAtivasDoFisio(
  fisio_id: string,
): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const agora = new Date().toISOString();
  const { count, error } = await supabase
    .from("consultas")
    .select("id", { count: "exact", head: true })
    .eq("fisioterapeuta_id", fisio_id)
    .gte("inicio_em", agora)
    .not("status", "in", "(cancelada,falta,concluida)");
  if (error) throw error;
  return count ?? 0;
}
