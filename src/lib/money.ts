const formatador = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatarMoeda(valor: number): string {
  return formatador.format(valor);
}

export function parseMoedaInput(entrada: string): number {
  const limpo = entrada
    .replace(/[^\d,.-]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  if (limpo === "" || limpo === "-" || limpo === ".") {
    throw new Error("Valor monetário inválido.");
  }
  const n = Number(limpo);
  if (Number.isNaN(n)) {
    throw new Error("Valor monetário inválido.");
  }
  return n;
}
