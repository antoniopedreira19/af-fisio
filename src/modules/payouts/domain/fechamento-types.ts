// Tipo retornado pela função SQL fechamento_do_mes(fisio, mes, ano).
// Fechamento dinâmico (sem persistência) — ver TASK 008.

export type TipoLinhaFechamento = "turno" | "consulta";

export type LinhaFechamento = {
  tipo: TipoLinhaFechamento;
  origem_id: string;
  data_referencia: string;
  valor_cobrado: number;
  valor_recebido: number;
  recebido_cartao: number;
  imposto_pct_snap: number | null;
  taxa_cartao_pct_snap: number | null;
  percentual_dono_snap: number | null;
  valor_liquido: number;
  repasse_dono: number;
  paciente_nome: string | null;
  dono_nome: string | null;
  pago: boolean;
};

export type ResumoFechamentoFisio = {
  fisio_id: string;
  fisio_nome: string;
  total_turnos: number;
  total_consultas_pagas: number;
  total_consultas_nao_pagas: number;
  total_repasse: number;
};
