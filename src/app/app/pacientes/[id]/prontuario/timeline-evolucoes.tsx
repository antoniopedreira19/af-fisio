import { Badge } from "@/components/ui/badge";
import type { EvolucaoExpandida } from "@/modules/clinical/server/evolucao-queries";
import { calcularStatusEvolucao } from "@/modules/clinical/domain/status-evolucao";
import { formatarDataHora } from "@/lib/data-br";
import { cn } from "@/lib/utils";

export function TimelineEvolucoes({
  evolucoes,
}: {
  evolucoes: EvolucaoExpandida[];
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Evoluções ({evolucoes.length})
      </h3>
      {evolucoes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma evolução. Evoluções aparecem automaticamente quando consultas são
          concluídas.
        </p>
      ) : (
        <ul className="space-y-3">
          {evolucoes.map((e) => {
            const status = calcularStatusEvolucao({
              corpo: e.corpo,
              removido_em: e.removido_em,
            });
            return (
              <li
                key={e.id}
                className={cn(
                  "rounded-md border border-border p-3 text-sm",
                  status === "removida" && "opacity-60 line-through",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {e.consulta?.inicio_em
                      ? formatarDataHora(e.consulta.inicio_em)
                      : "—"}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "px-2 text-[11px]",
                      status === "pendente" &&
                        "border-amber-300 bg-amber-50 text-amber-800",
                      status === "preenchida" &&
                        "border-emerald-300 bg-emerald-50 text-emerald-800",
                      status === "removida" &&
                        "border-rose-300 bg-rose-50 text-rose-800",
                    )}
                  >
                    {status}
                  </Badge>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  por {e.autor?.nome_completo ?? "—"}
                </div>
                {e.corpo ? (
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm">
                    {e.corpo}
                  </p>
                ) : null}
                {status === "removida" && e.motivo_remocao ? (
                  <p className="mt-2 text-xs text-rose-700">
                    Motivo: {e.motivo_remocao}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
