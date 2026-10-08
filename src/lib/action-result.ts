export type CodigoErroAcao =
  | "nao_autenticado"
  | "sem_permissao"
  | "validacao"
  | "conflito_dado_unico"
  | "conflito_atualizacao"
  | "conflito_agenda"
  | "estado_invalido"
  | "nao_encontrado"
  | "erro_interno"
  | "saldo_insuficiente"
  | "valor_excede_cobranca"
  | "pagamento_estornado"
  | "pagamento_ja_estornado"
  | "cobranca_cancelada";

export type ResultadoAcao<T> =
  | { ok: true; dados: T }
  | {
      ok: false;
      codigo: CodigoErroAcao;
      mensagem: string;
      requestId: string;
      detalhes?: Record<string, string[]>;
    };

export function erro<T>(
  codigo: CodigoErroAcao,
  mensagem: string,
  requestId: string,
  detalhes?: Record<string, string[]>,
): ResultadoAcao<T> {
  return { ok: false, codigo, mensagem, requestId, detalhes };
}
