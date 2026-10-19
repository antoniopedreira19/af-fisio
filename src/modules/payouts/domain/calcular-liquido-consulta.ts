export function calcularLiquidoConsulta(args: {
  preco: number;
  imposto_pct: number;
  taxa_cartao_pct: number;
}): number {
  if (args.imposto_pct + args.taxa_cartao_pct > 100) {
    throw new Error("aliquotas_invalidas");
  }
  const bruto = args.preco * (1 - args.imposto_pct / 100 - args.taxa_cartao_pct / 100);
  return Math.round(bruto * 100) / 100;
}
