import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { KpiCard } from "@/components/shell/kpi-card";
import { MiniBarras } from "@/components/shell/mini-barras";
import { formatarMoeda } from "@/lib/money";
import { rotulosMesesRecentes } from "@/modules/services/domain/servico-stats";
import type { KpisServico } from "@/modules/services/server/servico-kpis";
import type { Servico } from "@/modules/services/domain/servico-types";

function formatarPercentual(valor: number | null): string {
  if (valor === null) return "—";
  return `${Math.round(valor * 100)}%`;
}

export function AbaVisaoGeralServico({
  servico,
  kpis,
  agora,
}: {
  servico: Servico;
  kpis: KpisServico;
  agora: Date;
}) {
  const rotulos = rotulosMesesRecentes(agora);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          rotulo="Consultas no mês"
          valor={String(kpis.consultas_mes)}
          legenda="concluídas"
        />
        <KpiCard
          rotulo="Receita no mês"
          valor={formatarMoeda(kpis.receita_mes)}
        />
        <KpiCard
          rotulo="Ticket médio"
          valor={
            kpis.ticket_medio === null ? "—" : formatarMoeda(kpis.ticket_medio)
          }
          legenda="média do mês"
        />
        <KpiCard
          rotulo="Conclusão"
          valor={formatarPercentual(kpis.taxa_conclusao)}
          legenda={kpis.taxa_conclusao !== null ? "últimos 90 dias" : "sem dados"}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados do serviço</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Linha
              rotulo="Duração"
              valor={`${servico.duracao_minutos} min`}
            />
            <Linha rotulo="Preço" valor={formatarMoeda(servico.preco)} />
            <Linha
              rotulo="Status"
              valor={servico.ativo ? "Ativo" : "Arquivado"}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Tendência — últimos 12 meses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <MiniBarras valores={kpis.tendencia} titulos={rotulos} />
            <div className="mt-2 flex justify-between text-xs tabular-nums text-muted-foreground">
              <span>{rotulos[0]}</span>
              <span>{rotulos[rotulos.length - 1]}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {servico.descricao ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Descrição</CardTitle>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm">
            {servico.descricao}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="text-right tabular-nums">{valor}</span>
    </div>
  );
}
