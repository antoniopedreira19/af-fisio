import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarMoeda } from "@/lib/money";
import { formatarDataCurta } from "@/lib/data-br";
import { DollarSign } from "lucide-react";
import type { ConfiguracaoRepasse } from "@/modules/payouts/domain/configuracao-repasse-types";

const MES_NOME = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

export type ResumoFechamentoMes = {
  mes: number;
  ano: number;
  total_repasse: number;
  total_pago: number;
  total_pendente: number;
};

export function AbaRepasses({
  fechamentos,
  configuracoes,
}: {
  fechamentos: ResumoFechamentoMes[];
  configuracoes: ConfiguracaoRepasse[];
}) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Fechamentos — últimos 6 meses
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {fechamentos.every((f) => f.total_repasse === 0) ? (
            <div className="p-6">
              <EmptyState
                icon={DollarSign}
                titulo="Sem fechamentos no período."
                descricao="Nenhum repasse apurado nos últimos 6 meses."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Mês</TableHead>
                  <TableHead className="w-40">Total repasse</TableHead>
                  <TableHead className="w-40">Pago</TableHead>
                  <TableHead className="w-40">Pendente</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fechamentos.map((f) => (
                  <TableRow
                    key={`${f.ano}-${f.mes}`}
                    className="hover:bg-transparent"
                  >
                    <TableCell className="font-medium">
                      {MES_NOME[f.mes - 1]}/{String(f.ano).slice(2)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatarMoeda(f.total_repasse)}
                    </TableCell>
                    <TableCell className="tabular-nums text-emerald-700">
                      {formatarMoeda(f.total_pago)}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {formatarMoeda(f.total_pendente)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Histórico de configurações de repasse
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {configuracoes.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={DollarSign}
                titulo="Nenhuma configuração registrada."
                descricao="Configurações vigentes são a base para calcular o repasse."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Vigente desde</TableHead>
                  <TableHead className="w-40">Imposto</TableHead>
                  <TableHead className="w-40">Taxa cartão</TableHead>
                  <TableHead className="w-40">Valor turno</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {configuracoes.map((c) => (
                  <TableRow key={c.id} className="hover:bg-transparent">
                    <TableCell className="tabular-nums">
                      {formatarDataCurta(c.vigente_desde)}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {Number(c.imposto_pct)}%
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {Number(c.taxa_cartao_pct)}%
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatarMoeda(Number(c.valor_turno_default))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
