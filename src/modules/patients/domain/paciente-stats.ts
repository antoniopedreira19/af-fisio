const STATUS_COMPUTAVEIS = new Set(["concluida", "falta", "cancelada"]);
const STATUS_ATIVO_FUTURO_EXCLUIDOS = new Set(["concluida", "falta", "cancelada"]);

export function calcularTaxaComparecimento(
  consultas: { status: string }[],
): number | null {
  const computaveis = consultas.filter((c) => STATUS_COMPUTAVEIS.has(c.status));
  if (computaveis.length === 0) return null;
  const concluidas = computaveis.filter((c) => c.status === "concluida").length;
  return concluidas / computaveis.length;
}

export function proximaConsulta<T extends { inicio_em: string; status: string }>(
  consultas: T[],
  agora: Date,
): T | null {
  const agoraMs = agora.getTime();
  const futuras = consultas
    .filter(
      (c) =>
        !STATUS_ATIVO_FUTURO_EXCLUIDOS.has(c.status) &&
        new Date(c.inicio_em).getTime() > agoraMs,
    )
    .sort(
      (a, b) =>
        new Date(a.inicio_em).getTime() - new Date(b.inicio_em).getTime(),
    );
  return futuras[0] ?? null;
}
