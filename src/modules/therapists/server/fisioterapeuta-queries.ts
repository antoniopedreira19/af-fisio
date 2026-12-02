import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CONSULTA_EXPANDIDA_SELECT,
  type ConsultaExpandida,
} from "@/modules/scheduling/server/consulta-queries";
import type { ConfiguracaoRepasse } from "@/modules/payouts/domain/configuracao-repasse-types";
import type { TurnoEscala } from "@/modules/schedule/domain/turno-types";
import type { Paciente } from "@/modules/patients/domain/paciente-types";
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

export async function listarProximasConsultasDoFisio(
  fisio_id: string,
  limite = 30,
): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const agora = new Date().toISOString();
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .eq("fisioterapeuta_id", fisio_id)
    .gte("inicio_em", agora)
    .not("status", "in", "(cancelada,falta,concluida)")
    .order("inicio_em", { ascending: true })
    .limit(limite);
  if (error) throw error;
  return (data ?? []) as unknown as ConsultaExpandida[];
}

export async function listarTurnosDoFisioEntre(
  fisio_id: string,
  de: string,
  ate: string,
): Promise<TurnoEscala[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("turnos_escala")
    .select("*")
    .eq("fisioterapeuta_id", fisio_id)
    .gte("data", de)
    .lte("data", ate)
    .order("data", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export type PacienteDonoResumo = {
  paciente: Paciente;
  consultas_count: number;
  ultima_em: string | null;
};

export async function listarPacientesDonos(
  fisio_id: string,
): Promise<PacienteDonoResumo[]> {
  const supabase = await createSupabaseServerClient();
  const { data: pacientes, error: errPac } = await supabase
    .from("pacientes")
    .select("*")
    .eq("fisioterapeuta_dono_id", fisio_id)
    .eq("ativo", true)
    .order("nome_completo");
  if (errPac) throw errPac;
  const lista = pacientes ?? [];
  if (lista.length === 0) return [];

  const ids = lista.map((p) => p.id);
  const { data: consultas, error: errCons } = await supabase
    .from("consultas")
    .select("paciente_id, inicio_em")
    .in("paciente_id", ids);
  if (errCons) throw errCons;

  const contagem = new Map<string, number>();
  const ultima = new Map<string, string>();
  for (const c of consultas ?? []) {
    if (!c.paciente_id) continue;
    contagem.set(c.paciente_id, (contagem.get(c.paciente_id) ?? 0) + 1);
    const atual = ultima.get(c.paciente_id);
    if (!atual || c.inicio_em > atual) ultima.set(c.paciente_id, c.inicio_em);
  }

  return lista.map((p) => ({
    paciente: p,
    consultas_count: contagem.get(p.id) ?? 0,
    ultima_em: ultima.get(p.id) ?? null,
  }));
}

export async function listarHistoricoConfiguracoesRepasse(): Promise<
  ConfiguracaoRepasse[]
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("configuracoes_repasse")
    .select("*")
    .order("vigente_desde", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
