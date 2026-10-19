import { formatarMoeda } from "@/lib/money";
import type { ItemRepasseExpandido } from "@/modules/payouts/server/fechamento-queries";

export function TabelaPercentual({ itens }: { itens: ItemRepasseExpandido[] }) {
  if (itens.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma consulta deste master foi concluída neste mês.
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Consulta</th>
            <th className="px-3 py-2 font-medium">Paciente</th>
            <th className="px-3 py-2 font-medium text-right">Bruto</th>
            <th className="px-3 py-2 font-medium text-right">Imposto</th>
            <th className="px-3 py-2 font-medium text-right">Taxa cartão</th>
            <th className="px-3 py-2 font-medium text-right">% master</th>
            <th className="px-3 py-2 font-medium text-right">Líquido</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {itens.map((i) => (
            <tr key={i.id}>
              <td className="px-3 py-2">
                {i.consulta_inicio
                  ? new Date(i.consulta_inicio).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
                  : "—"}
              </td>
              <td className="px-3 py-2">{i.consulta_paciente ?? "—"}</td>
              <td className="px-3 py-2 text-right">{formatarMoeda(Number(i.valor_bruto))}</td>
              <td className="px-3 py-2 text-right">{Number(i.imposto_pct_snap ?? 0).toFixed(2)}%</td>
              <td className="px-3 py-2 text-right">{Number(i.taxa_cartao_pct_snap ?? 0).toFixed(2)}%</td>
              <td className="px-3 py-2 text-right">{Number(i.percentual_master_snap ?? 0).toFixed(2)}%</td>
              <td className="px-3 py-2 text-right font-medium">
                {formatarMoeda(Number(i.valor_liquido))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
