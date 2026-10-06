import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { HistoricoMudanca } from "@/modules/scheduling/server/consulta-queries";
import { formatarDataHora } from "@/lib/data-br";

function descreverEvento(e: HistoricoMudanca): string {
  switch (e.tipo_mudanca) {
    case "criacao":
      return `Consulta criada com status "${e.status_novo}".`;
    case "status":
      return `Status mudou de "${e.status_anterior}" para "${e.status_novo}".`;
    case "remarcacao":
      return `Remarcada: de ${e.inicio_anterior ? formatarDataHora(e.inicio_anterior) : "—"} para ${e.inicio_novo ? formatarDataHora(e.inicio_novo) : "—"}.`;
    case "atribuicao_fisio":
      if (!e.fisioterapeuta_anterior && e.fisioterapeuta_novo) {
        return "Fisioterapeuta atribuído.";
      }
      if (e.fisioterapeuta_anterior && !e.fisioterapeuta_novo) {
        return "Fisioterapeuta removido.";
      }
      return "Fisioterapeuta trocado.";
    default:
      return "Mudança registrada.";
  }
}

export function HistoricoConsulta({ eventos }: { eventos: HistoricoMudanca[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Histórico</CardTitle>
        <CardDescription>
          Trilha imutável de mudanças desta consulta
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {eventos.length === 0 ? (
          <p className="text-muted-foreground">Sem eventos registrados.</p>
        ) : (
          eventos.map((e) => (
            <div key={e.id} className="border-l-2 border-primary/30 pl-3">
              <p className="font-medium">{descreverEvento(e)}</p>
              <p className="text-xs text-muted-foreground">
                {formatarDataHora(e.alterado_em)}
                {e.motivo ? ` · ${e.motivo}` : ""}
              </p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
