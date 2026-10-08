export type StatusPacote = "ativo" | "concluido" | "encerrado";

export function calcularStatusPacote(input: {
  quantidadeTotal: number;
  vinculadas: number; // consultas com pacote_id, qualquer status
  concluidas: number; // consultas com status = 'concluida'
  canceladas: number; // consultas com status in ('cancelada', 'falta')
}): StatusPacote {
  const { quantidadeTotal, vinculadas, concluidas, canceladas } = input;
  const emAndamento = vinculadas - concluidas - canceladas;

  if (concluidas === quantidadeTotal) return "concluido";
  if (emAndamento === 0 && concluidas + canceladas === vinculadas && vinculadas > 0) {
    return "encerrado";
  }
  return "ativo";
}
