import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  calcularTaxaComparecimento,
  proximaConsulta,
} from "../domain/paciente-stats";

export type KpisPaciente = {
  total_pago: number;
  saldo_aberto: number;
  concluidas: number;
  taxa_comparecimento: number | null;
  proxima: { inicio_em: string; servico: string | null } | null;
};

export async function carregarKpisDoPaciente(
  paciente_id: string,
): Promise<KpisPaciente> {
  const supabase = await createSupabaseServerClient();

  const [pagamentosResp, cobrancasResp, consultasResp] = await Promise.all([
    supabase
      .from("pagamentos")
      .select("valor_total, status")
      .eq("paciente_id", paciente_id)
      .eq("status", "ativo"),
    supabase
      .from("vw_cobrancas")
      .select("valor, valor_alocado, status")
      .eq("paciente_id", paciente_id)
      .in("status", ["aberta", "parcial"]),
    supabase
      .from("consultas")
      .select(
        "id, inicio_em, status, servico:servicos!consultas_servico_id_fkey (nome)",
      )
      .eq("paciente_id", paciente_id)
      .order("inicio_em", { ascending: false })
      .limit(200),
  ]);

  if (pagamentosResp.error) throw pagamentosResp.error;
  if (cobrancasResp.error) throw cobrancasResp.error;
  if (consultasResp.error) throw consultasResp.error;

  const total_pago = (pagamentosResp.data ?? []).reduce(
    (s, p) => s + Number(p.valor_total),
    0,
  );
  const saldo_aberto = (cobrancasResp.data ?? []).reduce(
    (s, c) => s + (Number(c.valor ?? 0) - Number(c.valor_alocado ?? 0)),
    0,
  );
  const consultas = consultasResp.data ?? [];
  const concluidas = consultas.filter((c) => c.status === "concluida").length;
  const taxa_comparecimento = calcularTaxaComparecimento(
    consultas.map((c) => ({ status: c.status as string })),
  );
  const prox = proximaConsulta(
    consultas.map((c) => ({
      inicio_em: c.inicio_em as string,
      status: c.status as string,
      servico_nome:
        (c.servico as { nome: string } | { nome: string }[] | null) &&
        (Array.isArray(c.servico) ? c.servico[0]?.nome : (c.servico as { nome: string }).nome),
    })),
    new Date(),
  );
  const proxima = prox
    ? {
        inicio_em: prox.inicio_em,
        servico: (prox as { servico_nome: string | null }).servico_nome ?? null,
      }
    : null;

  return { total_pago, saldo_aberto, concluidas, taxa_comparecimento, proxima };
}
