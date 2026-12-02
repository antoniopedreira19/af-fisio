import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CONSULTA_EXPANDIDA_SELECT,
  type ConsultaExpandida,
} from "@/modules/scheduling/server/consulta-queries";
import type { Pacote } from "@/modules/packages/domain/pacote-types";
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

export async function listarConsultasDoServico(
  servico_id: string,
  limite = 500,
): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .eq("servico_id", servico_id)
    .order("inicio_em", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? []) as unknown as ConsultaExpandida[];
}

export type PacoteDoServico = Pacote & {
  paciente: { id: string; nome_completo: string } | null;
  sessoes_usadas: number;
};

export async function listarPacotesDoServico(
  servico_id: string,
): Promise<PacoteDoServico[]> {
  const supabase = await createSupabaseServerClient();
  const { data: pacotes, error } = await supabase
    .from("pacotes_sessao")
    .select(
      `*, paciente:pacientes!pacotes_sessao_paciente_id_fkey (id, nome_completo)`,
    )
    .eq("servico_id", servico_id)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  const lista = (pacotes ?? []) as unknown as (Pacote & {
    paciente: { id: string; nome_completo: string } | null;
  })[];
  if (lista.length === 0) return [];

  const ids = lista.map((p) => p.id);
  const { data: sessoes, error: errSes } = await supabase
    .from("consultas")
    .select("pacote_id, status")
    .in("pacote_id", ids);
  if (errSes) throw errSes;

  const usadas = new Map<string, number>();
  for (const s of sessoes ?? []) {
    if (!s.pacote_id) continue;
    if (["concluida", "agendada", "confirmada"].includes(s.status as string)) {
      usadas.set(s.pacote_id, (usadas.get(s.pacote_id) ?? 0) + 1);
    }
  }

  return lista.map((p) => ({
    ...p,
    sessoes_usadas: usadas.get(p.id) ?? 0,
  }));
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
