import "server-only";

import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";
import {
  taxaDeConclusao,
  tendenciaMensal,
  ticketMedio,
} from "../domain/servico-stats";

import { listarConsultasDoServico } from "./servico-queries";

export type KpisServico = {
  consultas_mes: number;
  receita_mes: number;
  ticket_medio: number | null;
  taxa_conclusao: number | null;
  tendencia: number[];
};

function anoMesBR(d: Date): { ano: number; mes: number } {
  const br = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  return { ano: br.getUTCFullYear(), mes: br.getUTCMonth() + 1 };
}

function noMesCorrente(iso: string | null, ano: number, mes: number): boolean {
  if (!iso) return false;
  const ym = anoMesBR(new Date(iso));
  return ym.ano === ano && ym.mes === mes;
}

export async function carregarKpisDoServico({
  servico_id,
  agora,
  consultas,
}: {
  servico_id: string;
  agora: Date;
  consultas?: ConsultaExpandida[];
}): Promise<KpisServico> {
  const lista = consultas ?? (await listarConsultasDoServico(servico_id, 400));
  const { ano, mes } = anoMesBR(agora);
  const noventaMs = 90 * 24 * 60 * 60 * 1000;

  const concluidasDoMes = lista.filter(
    (c) => c.status === "concluida" && noMesCorrente(c.concluida_em, ano, mes),
  );

  const consultas_mes = concluidasDoMes.length;
  const receita_mes = concluidasDoMes.reduce(
    (s, c) => s + Number(c.preco_cobrado),
    0,
  );
  const ticket_medio = ticketMedio(
    concluidasDoMes.map((c) => ({
      preco_cobrado: Number(c.preco_cobrado),
      status: c.status,
    })),
  );

  const corte = agora.getTime() - noventaMs;
  const ultimas90d = lista.filter(
    (c) => new Date(c.inicio_em).getTime() >= corte,
  );
  const taxa_conclusao = taxaDeConclusao(
    ultimas90d.map((c) => ({ status: c.status })),
  );

  const tendencia = tendenciaMensal(
    lista.map((c) => ({ concluida_em: c.concluida_em, status: c.status })),
    agora,
  );

  return { consultas_mes, receita_mes, ticket_medio, taxa_conclusao, tendencia };
}
