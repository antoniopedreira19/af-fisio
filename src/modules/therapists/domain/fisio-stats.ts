export function turnosNoMes(
  turnos: { data: string }[],
  anoMes: { ano: number; mes: number },
): number {
  const prefixo = `${anoMes.ano}-${String(anoMes.mes).padStart(2, "0")}`;
  return turnos.filter((t) => t.data.startsWith(prefixo)).length;
}

export function anoMesEmBR(d: Date): { ano: number; mes: number } {
  // Fuso America/Sao_Paulo é UTC-3 (sem horário de verão desde 2019).
  const utc = d.getTime();
  const br = new Date(utc - 3 * 60 * 60 * 1000);
  return { ano: br.getUTCFullYear(), mes: br.getUTCMonth() + 1 };
}
