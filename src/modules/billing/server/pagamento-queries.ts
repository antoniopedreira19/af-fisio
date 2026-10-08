import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Pagamento } from "@/modules/billing/domain/pagamento-types";
import type { AlocacaoPagamento } from "@/modules/billing/domain/alocacao-types";

export type PagamentoExpandido = Pagamento & {
  alocacoes: Array<
    AlocacaoPagamento & {
      cobranca: { id: string; valor: number; consulta_id: string } | null;
    }
  >;
  valor_alocado: number;
};

const SELECT_EXPANDED = `
  *,
  alocacoes:alocacoes_pagamento (
    *,
    cobranca:cobrancas!alocacoes_pagamento_cobranca_id_fkey (id, valor, consulta_id)
  )
`;

type RawAlocacao = { valor_alocado: number | string };
type RawPagamento = Pagamento & { alocacoes: RawAlocacao[] };

function somarAlocacoes(p: RawPagamento): number {
  if (p.status === "estornado") return 0;
  return p.alocacoes.reduce((s, a) => s + Number(a.valor_alocado), 0);
}

export async function listarPagamentosDoPaciente(
  paciente_id: string,
): Promise<PagamentoExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pagamentos")
    .select(SELECT_EXPANDED)
    .eq("paciente_id", paciente_id)
    .order("recebido_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as RawPagamento[]).map((p) => ({
    ...p,
    valor_alocado: somarAlocacoes(p),
  })) as PagamentoExpandido[];
}

export async function listarPagamentosDaCobranca(
  cobranca_id: string,
): Promise<PagamentoExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data: alocacoes } = await supabase
    .from("alocacoes_pagamento")
    .select("pagamento_id")
    .eq("cobranca_id", cobranca_id);
  const ids = alocacoes?.map((r) => r.pagamento_id) ?? [];
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from("pagamentos")
    .select(SELECT_EXPANDED)
    .in("id", ids)
    .order("recebido_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as RawPagamento[]).map((p) => ({
    ...p,
    valor_alocado: somarAlocacoes(p),
  })) as PagamentoExpandido[];
}
