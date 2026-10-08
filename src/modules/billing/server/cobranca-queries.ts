import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type CobrancaExpandida = Database["public"]["Views"]["vw_cobrancas"]["Row"] & {
  paciente: { id: string; nome_completo: string } | null;
  consulta: {
    id: string;
    inicio_em: string;
    status: string;
    servico: { nome: string } | null;
  } | null;
};

const SELECT_EXPANDED = `
  *,
  paciente:pacientes!cobrancas_paciente_id_fkey (id, nome_completo),
  consulta:consultas!cobrancas_consulta_id_fkey (
    id, inicio_em, status,
    servico:servicos!consultas_servico_id_fkey (nome)
  )
`;

export async function listarCobrancasAbertas(filtros?: {
  paciente_id?: string;
  de?: string;
  ate?: string;
}): Promise<CobrancaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  let q = supabase
    .from("vw_cobrancas")
    .select(SELECT_EXPANDED)
    .in("status", ["aberta", "parcial"])
    .order("criado_em", { ascending: false });
  if (filtros?.paciente_id) q = q.eq("paciente_id", filtros.paciente_id);
  if (filtros?.de) q = q.gte("criado_em", filtros.de);
  if (filtros?.ate) q = q.lte("criado_em", filtros.ate);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as CobrancaExpandida[];
}

export async function buscarCobrancaDaConsulta(
  consulta_id: string,
): Promise<CobrancaExpandida | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("vw_cobrancas")
    .select(SELECT_EXPANDED)
    .eq("consulta_id", consulta_id)
    .maybeSingle();
  return (data ?? null) as unknown as CobrancaExpandida | null;
}

export async function listarCobrancasDoPaciente(
  paciente_id: string,
): Promise<CobrancaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vw_cobrancas")
    .select(SELECT_EXPANDED)
    .eq("paciente_id", paciente_id)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as CobrancaExpandida[];
}
