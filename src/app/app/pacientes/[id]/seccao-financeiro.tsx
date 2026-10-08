import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CobrancaExpandida } from "@/modules/billing/server/cobranca-queries";
import type { PagamentoExpandido } from "@/modules/billing/server/pagamento-queries";
import type { Credito } from "@/modules/billing/server/credito-queries";
import { formatarMoeda } from "@/lib/money";
import { formatarDataCurta } from "@/lib/data-br";
import { cn } from "@/lib/utils";

const CORES_STATUS: Record<string, string> = {
  aberta: "bg-slate-100 text-slate-700 border-slate-200",
  parcial: "bg-amber-100 text-amber-800 border-amber-200",
  quitada: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelada: "bg-rose-100 text-rose-800 border-rose-200",
};

export function SeccaoFinanceiro({
  cobrancas,
  pagamentos,
  creditos,
}: {
  cobrancas: CobrancaExpandida[];
  pagamentos: PagamentoExpandido[];
  creditos: Credito[];
}) {
  const abertas = cobrancas.filter(
    (c) => c.status === "aberta" || c.status === "parcial",
  );

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Financeiro</h2>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Cobranças abertas ({abertas.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {abertas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma cobrança em aberto.
            </p>
          ) : (
            abertas.map((c) => (
              <Link
                key={c.id}
                href={`/app/agenda/${c.consulta_id}`}
                className="flex items-center justify-between rounded-md border border-border p-3 text-sm hover:bg-muted/40"
              >
                <div>
                  <div className="font-medium">
                    {c.consulta?.servico?.nome ?? "—"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {c.consulta?.inicio_em
                      ? formatarDataCurta(c.consulta.inicio_em)
                      : "—"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono tabular-nums">
                    {formatarMoeda(Number(c.valor_alocado))} /{" "}
                    {formatarMoeda(Number(c.valor))}
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1 border px-2 text-[11px] capitalize",
                      c.status ? CORES_STATUS[c.status] : "",
                    )}
                  >
                    {c.status}
                  </Badge>
                </div>
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Créditos disponíveis ({creditos.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {creditos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sem créditos disponíveis.
            </p>
          ) : (
            creditos.map((c) => (
              <div
                key={c.pagamento_id}
                className="flex items-center justify-between rounded-md border border-border p-3 text-sm"
              >
                <div>
                  <div className="font-medium">
                    {formatarMoeda(c.valor_disponivel)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {c.meio === "pix" ? "Pix" : "Cartão"} de{" "}
                    {c.recebido_em.slice(8, 10)}/{c.recebido_em.slice(5, 7)}
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">
                  Use ao marcar nova consulta.
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Histórico de pagamentos</CardTitle>
        </CardHeader>
        <CardContent>
          {pagamentos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem pagamentos.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {pagamentos.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    "flex items-center justify-between border-b border-border py-2 last:border-0",
                    p.status === "estornado" && "line-through opacity-60",
                  )}
                >
                  <div>
                    {p.meio === "pix" ? "Pix" : "Cartão"} ·{" "}
                    {p.recebido_em.slice(8, 10)}/{p.recebido_em.slice(5, 7)}
                  </div>
                  <div className="font-mono tabular-nums">
                    {formatarMoeda(Number(p.valor_total))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
