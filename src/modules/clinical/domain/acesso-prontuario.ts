export function temAcessoAoProntuario(input: {
  papeis: readonly string[];
  fisioId: string | null;
  consultasDoPaciente: ReadonlyArray<{ fisioterapeuta_id: string | null }>;
}): boolean {
  const { papeis, fisioId, consultasDoPaciente } = input;

  if (papeis.includes("gestor") || papeis.includes("admin_tecnico")) return true;

  if (!papeis.includes("fisioterapeuta") || fisioId === null) return false;

  return consultasDoPaciente.some((c) => c.fisioterapeuta_id === fisioId);
}
