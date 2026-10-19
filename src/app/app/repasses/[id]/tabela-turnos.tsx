import { formatarMoeda } from "@/lib/money";
import { rotuloTurno, type Turno } from "@/modules/schedule/domain/turno";
import type { ItemRepasseExpandido } from "@/modules/payouts/server/fechamento-queries";

export function TabelaTurnos({ itens }: { itens: ItemRepasseExpandido[] }) {
  if (itens.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhum turno trabalhado neste mês.
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Data</th>
            <th className="px-3 py-2 font-medium">Turno</th>
            <th className="px-3 py-2 font-medium text-right">Valor</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {itens.map((i) => (
            <tr key={i.id}>
              <td className="px-3 py-2">
                {i.turno_data
                  ? new Date(i.turno_data).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
                  : "—"}
              </td>
              <td className="px-3 py-2">
                {i.turno_nome ? rotuloTurno(i.turno_nome as Turno) : "—"}
              </td>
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
