export const STATUS_CONSULTA = [
  "agendada",
  "confirmada",
  "concluida",
  "cancelada",
  "falta",
] as const;

export type StatusConsulta = (typeof STATUS_CONSULTA)[number];

export const STATUS_TERMINAIS: readonly StatusConsulta[] = [
  "concluida",
  "cancelada",
  "falta",
];

export const TRANSICOES_VALIDAS: Record<StatusConsulta, readonly StatusConsulta[]> = {
  agendada: ["confirmada", "concluida", "cancelada", "falta"],
  confirmada: ["concluida", "cancelada", "falta"],
  concluida: ["agendada", "confirmada"],
  cancelada: ["agendada"],
  falta: ["agendada"],
};

export function podeTransicionar(de: StatusConsulta, para: StatusConsulta): boolean {
  if (de === para) return false;
  return TRANSICOES_VALIDAS[de].includes(para);
}

export function ehReversao(de: StatusConsulta, para: StatusConsulta): boolean {
  return STATUS_TERMINAIS.includes(de) && (para === "agendada" || para === "confirmada");
}
