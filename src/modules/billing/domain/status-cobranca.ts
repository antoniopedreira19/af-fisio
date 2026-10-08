export type StatusCobranca = "aberta" | "parcial" | "quitada" | "cancelada";

export const STATUS_COBRANCA = ["aberta", "parcial", "quitada", "cancelada"] as const;

export function calcularStatusCobranca(input: {
  valor: number;
  cancelada: boolean;
  valorAlocadoAtivo: number;
}): StatusCobranca {
  const { valor, cancelada, valorAlocadoAtivo } = input;
  if (valor > 0 && valorAlocadoAtivo >= valor) return "quitada";
  if (cancelada && valorAlocadoAtivo === 0) return "cancelada";
  if (valorAlocadoAtivo > 0) return "parcial";
  return "aberta";
}
