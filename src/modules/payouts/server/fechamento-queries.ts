import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Fechamento } from "@/modules/payouts/domain/fechamento-types";
import type { ItemRepasse, AjusteFechamento } from "@/modules/payouts/domain/item-repasse-types";
import type { ConfiguracaoRepasse } from "@/modules/payouts/domain/configuracao-repasse-types";

export type FechamentoListado = Fechamento & {
  fisio_nome: string;
  total_ajustes: number;
};

export async function listarFechamentos({
  mes,
  ano,
}: {
  mes: number;
  ano: number;
}): Promise<FechamentoListado[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("fechamentos_repasse")
    .select("*, fisioterapeutas(nome_completo), ajustes_fechamento(valor)")
    .eq("mes", mes)
    .eq("ano", ano)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  type Row = Fechamento & {
    fisioterapeutas: { nome_completo: string } | null;
    ajustes_fechamento: Array<{ valor: number }>;
  };
  return (data ?? []).map((row: Row) => ({
    ...row,
    fisio_nome: row.fisioterapeutas?.nome_completo ?? "—",
    total_ajustes: (row.ajustes_fechamento ?? []).reduce(
      (acc: number, a: { valor: number }) => acc + Number(a.valor),
      0,
    ),
  }));
}

export async function buscarFechamentoPorId(id: string): Promise<FechamentoListado | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("fechamentos_repasse")
    .select("*, fisioterapeutas(nome_completo), ajustes_fechamento(valor)")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  type Row = Fechamento & {
    fisioterapeutas: { nome_completo: string } | null;
    ajustes_fechamento: Array<{ valor: number }>;
  };
  const row = data as Row;
  return {
    ...row,
    fisio_nome: row.fisioterapeutas?.nome_completo ?? "—",
    total_ajustes: (row.ajustes_fechamento ?? []).reduce(
      (acc: number, a: { valor: number }) => acc + Number(a.valor),
      0,
    ),
  };
}

export type ItemRepasseExpandido = ItemRepasse & {
  turno_data: string | null;
  turno_nome: string | null;
  consulta_inicio: string | null;
  consulta_paciente: string | null;
};

export async function listarItensDoFechamento(fechamento_id: string): Promise<ItemRepasseExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("itens_repasse")
    .select(
      "*, turnos_escala(data, turno), consultas(inicio_em, pacientes(nome_completo))",
    )
    .eq("fechamento_id", fechamento_id)
    .order("criado_em", { ascending: true });
  if (error) throw error;
  type Row = ItemRepasse & {
    turnos_escala: { data: string; turno: string } | null;
    consultas: { inicio_em: string; pacientes: { nome_completo: string } | null } | null;
  };
  return (data ?? []).map((row: Row) => ({
    ...row,
    turno_data: row.turnos_escala?.data ?? null,
    turno_nome: row.turnos_escala?.turno ?? null,
    consulta_inicio: row.consultas?.inicio_em ?? null,
    consulta_paciente: row.consultas?.pacientes?.nome_completo ?? null,
  }));
}

export type AjusteExpandido = AjusteFechamento & { autor_nome: string | null };

export async function listarAjustesDoFechamento(fechamento_id: string): Promise<AjusteExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("ajustes_fechamento")
    .select("*")
    .eq("fechamento_id", fechamento_id)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((a) => ({ ...a, autor_nome: null }));
}

export async function listarConfiguracoesRepasse(): Promise<ConfiguracaoRepasse[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("configuracoes_repasse")
    .select("*")
    .order("vigente_desde", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
