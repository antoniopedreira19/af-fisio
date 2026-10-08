import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MeioPagamento } from "@/modules/billing/domain/pagamento-types";

export type Credito = {
  pagamento_id: string;
  valor_total: number;
  valor_alocado: number;
  valor_disponivel: number;
  meio: MeioPagamento;
  recebido_em: string;
};

type RawPagamentoCredito = {
  id: string;
  valor_total: number | string;
  meio: MeioPagamento;
  recebido_em: string;
  alocacoes: Array<{ valor_alocado: number | string }>;
};

export async function listarCreditosDisponiveis(
  paciente_id: string,
): Promise<Credito[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pagamentos")
    .select(
      `id, valor_total, meio, recebido_em,
       alocacoes:alocacoes_pagamento (valor_alocado)`,
    )
    .eq("paciente_id", paciente_id)
    .eq("status", "ativo");
  if (error) throw error;
  return ((data ?? []) as unknown as RawPagamentoCredito[])
    .map((p) => {
      const alocado = p.alocacoes.reduce(
        (s, a) => s + Number(a.valor_alocado),
        0,
      );
      return {
        pagamento_id: p.id,
        valor_total: Number(p.valor_total),
        valor_alocado: alocado,
        valor_disponivel: Number(p.valor_total) - alocado,
        meio: p.meio,
        recebido_em: p.recebido_em,
      };
    })
    .filter((c) => c.valor_disponivel > 0.009)
    .sort((a, b) => a.recebido_em.localeCompare(b.recebido_em));
}
