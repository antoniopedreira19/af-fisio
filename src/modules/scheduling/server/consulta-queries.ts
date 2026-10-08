import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import type { Consulta } from "../domain/consulta-types";

export type ConsultaExpandida = Consulta & {
  paciente: { id: string; nome_completo: string; telefone: string } | null;
  servico: {
    id: string;
    nome: string;
    duracao_minutos: number;
    preco: number;
  } | null;
  fisioterapeuta: { id: string; nome_completo: string } | null;
  cobranca_status: "aberta" | "parcial" | "quitada" | "cancelada" | null;
};

async function anexarStatusCobranca(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  consultas: Array<Consulta & Omit<ConsultaExpandida, keyof Consulta | "cobranca_status">>,
): Promise<ConsultaExpandida[]> {
  const ids = consultas.map((c) => c.id);
  if (ids.length === 0) return [] as ConsultaExpandida[];
  const { data } = await supabase
    .from("vw_cobrancas")
    .select("consulta_id, status")
    .in("consulta_id", ids);
  const mapa = new Map<string, ConsultaExpandida["cobranca_status"]>();
  for (const row of data ?? []) {
    if (row.consulta_id && row.status) mapa.set(row.consulta_id, row.status);
  }
  return consultas.map((c) => ({
    ...c,
    cobranca_status: mapa.get(c.id) ?? null,
  })) as ConsultaExpandida[];
}

export type HistoricoMudanca =
  Database["public"]["Tables"]["historico_mudancas_consulta"]["Row"];

function limitesDoDiaBR(data_iso: string): { inicio: string; fim: string } {
  const inicio = new Date(`${data_iso}T00:00:00-03:00`).toISOString();
  const fim = new Date(`${data_iso}T23:59:59.999-03:00`).toISOString();
  return { inicio, fim };
}

const CONSULTA_EXPANDIDA_SELECT = `
  *,
  paciente:pacientes!consultas_paciente_id_fkey (id, nome_completo, telefone),
  servico:servicos!consultas_servico_id_fkey (id, nome, duracao_minutos, preco),
  fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo)
`;

export async function listarConsultasDoDia(
  data_iso: string,
): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { inicio, fim } = limitesDoDiaBR(data_iso);
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .gte("inicio_em", inicio)
    .lte("inicio_em", fim)
    .order("inicio_em");
  if (error) throw error;
  return anexarStatusCobranca(
    supabase,
    (data ?? []) as unknown as Array<Consulta & Omit<ConsultaExpandida, keyof Consulta | "cobranca_status">>,
  );
}

export async function buscarConsultaPorId(
  id: string,
): Promise<ConsultaExpandida | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [withStatus] = await anexarStatusCobranca(supabase, [
    data as unknown as Consulta & Omit<ConsultaExpandida, keyof Consulta | "cobranca_status">,
  ]);
  return withStatus ?? null;
}

export async function listarHistoricoConsulta(
  consulta_id: string,
): Promise<HistoricoMudanca[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("historico_mudancas_consulta")
    .select("*")
    .eq("consulta_id", consulta_id)
    .order("alterado_em", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function listarConsultasDoPaciente(
  paciente_id: string,
  limite = 50,
): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .select(CONSULTA_EXPANDIDA_SELECT)
    .eq("paciente_id", paciente_id)
    .order("inicio_em", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return anexarStatusCobranca(
    supabase,
    (data ?? []) as unknown as Array<Consulta & Omit<ConsultaExpandida, keyof Consulta | "cobranca_status">>,
  );
}
