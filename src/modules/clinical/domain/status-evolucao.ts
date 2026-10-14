export type StatusEvolucao = "pendente" | "preenchida" | "removida";

export function calcularStatusEvolucao(input: {
  corpo: string;
  removido_em: string | null;
}): StatusEvolucao {
  if (input.removido_em !== null) return "removida";
  if (input.corpo.trim() === "") return "pendente";
  return "preenchida";
}
