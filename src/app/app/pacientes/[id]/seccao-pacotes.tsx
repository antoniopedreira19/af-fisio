import Link from "next/link";
import { Package } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PacoteExpandido } from "@/modules/packages/server/pacote-queries";
import { formatarMoeda } from "@/lib/money";
import { formatarDataHora } from "@/lib/data-br";
import { cn } from "@/lib/utils";

import { BotaoPagarPacote } from "./botao-pagar-pacote";
import { BotaoEditarPrecoPacote } from "./botao-editar-preco-pacote";

const CORES_STATUS: Record<string, string> = {
  ativo: "bg-sky-100 text-sky-800 border-sky-200",
  concluido: "bg-emerald-100 text-emerald-800 border-emerald-200",
  encerrado: "bg-slate-100 text-slate-700 border-slate-200",
};

export function SeccaoPacotes({
  pacotes,
  pacienteId,
  podePagar,
  podeGerenciar,
}: {
  pacotes: PacoteExpandido[];
  pacienteId: string;
  podePagar: boolean;
  podeGerenciar: boolean;
}) {
  if (pacotes.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <Package className="size-5 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Pacotes</h2>
      </div>

      {pacotes.map((p) => {
        const valorTotal = Number(p.preco_por_sessao) * p.quantidade_total;
        return (
          <Card key={p.id}>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle className="text-base">
                  {p.servico?.nome ?? "—"}
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {p.fisioterapeuta?.nome_completo ?? "Sem fisio fixo"} ·{" "}
                  {formatarMoeda(valorTotal)} total
                </p>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "border px-2 text-[11px] capitalize",
                  CORES_STATUS[p.status],
                )}
              >
                {p.status}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Saldo</span>
                <span className="font-mono tabular-nums">
                  {p.saldo.concluidas} concluídas · {p.saldo.disponivel} disponíveis
                  / {p.quantidade_total} total
                </span>
              </div>

              <div className="space-y-1 border-t border-border pt-3">
                {p.sessoes
                  .slice()
                  .sort((a, b) => a.inicio_em.localeCompare(b.inicio_em))
                  .map((s, i) => (
                    <Link
                      key={s.id}
                      href={`/app/agenda/${s.id}`}
                      className="flex items-center justify-between rounded px-2 py-1 text-xs hover:bg-muted/40"
                    >
                      <span className="font-mono tabular-nums text-muted-foreground">
                        #{i + 1} {formatarDataHora(s.inicio_em)}
                      </span>
                      <Badge variant="secondary" className="capitalize">
                        {s.status}
                      </Badge>
                    </Link>
                  ))}
              </div>

              {podePagar && p.status !== "encerrado" ? (
                <BotaoPagarPacote pacoteId={p.id} pacienteId={pacienteId} />
              ) : null}
              {podeGerenciar && p.status !== "encerrado" ? (
                <BotaoEditarPrecoPacote
                  pacoteId={p.id}
                  precoAtual={Number(p.preco_por_sessao)}
                  quantidadeTotal={p.quantidade_total}
                />
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
