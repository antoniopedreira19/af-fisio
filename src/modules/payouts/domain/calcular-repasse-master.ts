export function calcularRepasseMaster(args: {
  liquido: number;
  percentual_master: number;
}): number {
  const valor = args.liquido * (args.percentual_master / 100);
  return Math.round(valor * 100) / 100;
}
