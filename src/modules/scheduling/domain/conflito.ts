export function calcularFim(inicio: Date, duracaoMinutos: number): Date {
  const fim = new Date(inicio);
  fim.setMinutes(fim.getMinutes() + duracaoMinutos);
  return fim;
}

export function conflita(
  a: { inicio: Date; fim: Date },
  b: { inicio: Date; fim: Date },
): boolean {
  return a.inicio < b.fim && b.inicio < a.fim;
}
