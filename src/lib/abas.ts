export function parsearAba<T extends string>(
  valor: string | undefined,
  abas: readonly T[],
  fallback: T,
): T {
  return valor !== undefined && abas.includes(valor as T) ? (valor as T) : fallback;
}
