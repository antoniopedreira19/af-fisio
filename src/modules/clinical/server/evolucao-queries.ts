import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Evolucao,
  HistoricoEvolucao,
} from "@/modules/clinical/domain/evolucao-types";

export type EvolucaoExpandida = Evolucao & {
  autor: { id: string; nome_completo: string } | null;
  consulta: { inicio_em: string } | null;
};

const SELECT_EXPANDED = `
  *,
  autor:fisioterapeutas!evolucoes_autor_id_fkey (id, nome_completo),
  consulta:consultas!evolucoes_consulta_id_fkey (inicio_em)
`;

export async function listarEvolucoesDoPaciente(
  paciente_id: string,
): Promise<EvolucaoExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { data: consultas } = await supabase
    .from("consultas")
    .select("id")
    .eq("paciente_id", paciente_id);
  const consultaIds = (consultas ?? []).map((c) => c.id);
  if (consultaIds.length === 0) return [];

  const { data, error } = await supabase
    .from("evolucoes")
    .select(SELECT_EXPANDED)
    .in("consulta_id", consultaIds)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as EvolucaoExpandida[];
}

export async function buscarEvolucaoDaConsulta(
  consulta_id: string,
): Promise<EvolucaoExpandida | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("evolucoes")
    .select(SELECT_EXPANDED)
    .eq("consulta_id", consulta_id)
    .maybeSingle();
  return (data ?? null) as unknown as EvolucaoExpandida | null;
}

export async function listarHistoricoEvolucao(
  evolucao_id: string,
): Promise<HistoricoEvolucao[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("historico_mudancas_evolucao")
    .select("*")
    .eq("evolucao_id", evolucao_id)
    .order("alterado_em", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
