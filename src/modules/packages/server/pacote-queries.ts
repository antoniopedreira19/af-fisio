import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Pacote } from "@/modules/packages/domain/pacote-types";
import {
  calcularStatusPacote,
  type StatusPacote,
} from "@/modules/packages/domain/status-pacote";

type SessaoExpandida = {
  id: string;
  inicio_em: string;
  fim_em: string;
  status: string;
  fisioterapeuta: { id: string; nome_completo: string } | null;
};

export type PacoteExpandido = Pacote & {
  servico: { id: string; nome: string; duracao_minutos: number } | null;
  fisioterapeuta: { id: string; nome_completo: string } | null;
  sessoes: SessaoExpandida[];
  saldo: {
    vinculadas: number;
    disponivel: number;
    concluidas: number;
    canceladas: number;
  };
  status: StatusPacote;
};

const SELECT_EXPANDED = `
  *,
  servico:servicos!pacotes_sessao_servico_id_fkey (id, nome, duracao_minutos),
  fisioterapeuta:fisioterapeutas!pacotes_sessao_fisioterapeuta_id_fkey (id, nome_completo),
  sessoes:consultas!consultas_pacote_id_fkey (
    id, inicio_em, fim_em, status,
    fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo)
  )
`;

type RawPacote = Pacote & {
  servico: PacoteExpandido["servico"];
  fisioterapeuta: PacoteExpandido["fisioterapeuta"];
  sessoes: SessaoExpandida[];
};

function expandir(raw: RawPacote): PacoteExpandido {
  const vinculadas = raw.sessoes.length;
  const concluidas = raw.sessoes.filter((s) => s.status === "concluida").length;
  const canceladas = raw.sessoes.filter(
    (s) => s.status === "cancelada" || s.status === "falta",
  ).length;
  return {
    ...raw,
    saldo: {
      vinculadas,
      disponivel: Math.max(0, raw.quantidade_total - (vinculadas - canceladas)),
      concluidas,
      canceladas,
    },
    status: calcularStatusPacote({
      quantidadeTotal: raw.quantidade_total,
      vinculadas,
      concluidas,
      canceladas,
    }),
  };
}

export async function listarPacotesDoPaciente(
  paciente_id: string,
): Promise<PacoteExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pacotes_sessao")
    .select(SELECT_EXPANDED)
    .eq("paciente_id", paciente_id)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as RawPacote[]).map(expandir);
}

export async function buscarPacotePorId(
  id: string,
): Promise<PacoteExpandido | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("pacotes_sessao")
    .select(SELECT_EXPANDED)
    .eq("id", id)
    .maybeSingle();
  return data ? expandir(data as unknown as RawPacote) : null;
}

export async function listarCobrancasAbertasDoPacote(
  pacote_id: string,
): Promise<Array<{ cobranca_id: string; valor_em_aberto: number }>> {
  const supabase = await createSupabaseServerClient();
  const { data: consultas } = await supabase
    .from("consultas")
    .select("id")
    .eq("pacote_id", pacote_id);
  const ids = (consultas ?? []).map((c) => c.id);
  if (ids.length === 0) return [];

  const { data: cobrancas } = await supabase
    .from("vw_cobrancas")
    .select("id, valor, valor_alocado")
    .in("consulta_id", ids)
    .in("status", ["aberta", "parcial"]);

  return (cobrancas ?? [])
    .filter((c) => c.id !== null)
    .map((c) => ({
      cobranca_id: c.id as string,
      valor_em_aberto: Number(c.valor) - Number(c.valor_alocado),
    }));
}
