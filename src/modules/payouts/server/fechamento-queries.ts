import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  LinhaFechamento,
  ResumoFechamentoFisio,
} from "@/modules/payouts/domain/fechamento-types";
import type { ConfiguracaoRepasse } from "@/modules/payouts/domain/configuracao-repasse-types";

export async function listarFechamentoDoMes({
  fisio_id,
  mes,
  ano,
}: {
  fisio_id: string;
  mes: number;
  ano: number;
}): Promise<LinhaFechamento[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("fechamento_do_mes", {
    p_fisio: fisio_id,
    p_mes: mes,
    p_ano: ano,
  });
  if (error) throw error;
  return (data ?? []) as LinhaFechamento[];
}

export async function listarFisiosComFechamento({
  mes,
  ano,
}: {
  mes: number;
  ano: number;
}): Promise<ResumoFechamentoFisio[]> {
  const supabase = await createSupabaseServerClient();
  const { data: fisios, error: eFisios } = await supabase
    .from("fisioterapeutas")
    .select("id, nome_completo")
    .eq("ativo", true)
    .order("nome_completo");
  if (eFisios) throw eFisios;

  const resumos: ResumoFechamentoFisio[] = [];
  for (const f of fisios ?? []) {
    const linhas = await listarFechamentoDoMes({ fisio_id: f.id, mes, ano });
    const total_turnos = linhas
      .filter((l) => l.tipo === "turno")
      .reduce((acc, l) => acc + Number(l.repasse_dono), 0);
    const consultasPagas = linhas.filter((l) => l.tipo === "consulta" && l.pago);
    const consultasNaoPagas = linhas.filter((l) => l.tipo === "consulta" && !l.pago);
    const total_consultas_pagas = consultasPagas.reduce((acc, l) => acc + Number(l.repasse_dono), 0);
    const total_consultas_nao_pagas = consultasNaoPagas.length;
    const total_repasse = total_turnos + total_consultas_pagas;
    if (linhas.length > 0) {
      resumos.push({
        fisio_id: f.id,
        fisio_nome: f.nome_completo,
        total_turnos,
        total_consultas_pagas,
        total_consultas_nao_pagas,
        total_repasse,
      });
    }
  }
  return resumos;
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
