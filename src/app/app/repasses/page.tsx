import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Coins } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import {
  listarFechamentos,
  listarConfiguracoesRepasse,
} from "@/modules/payouts/server/fechamento-queries";
import { formatarMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

import { SeletorMes } from "./seletor-mes";
import { BotoesAcao } from "./botoes-acao";

export const metadata = { title: "Repasses — AF Fisio" };

const CORES_STATUS: Record<string, string> = {
  aberto: "bg-slate-100 text-slate-700 border-slate-200",
  fechado: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export default async function RepassesPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; ano?: string }>;
}) {
  const auth = await autorizar("repasses.ler.proprios");
  const auth2 = !auth.ok ? await autorizar("repasses.ler.todos") : null;
  if (!auth.ok && (!auth2 || !auth2.ok)) {
    const motivo = auth2?.motivo ?? auth.motivo;
    if (motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const sessao = await carregarSessaoAtual();
  const podeGerenciar = sessao?.capacidades.has("repasses.calcular") ?? false;

  const hoje = new Date();
  const params = await searchParams;
  const mes = Number(params.mes ?? hoje.getMonth() + 1);
  const ano = Number(params.ano ?? hoje.getFullYear());

  const [fechamentos, configuracoes] = await Promise.all([
    listarFechamentos({ mes, ano }),
    listarConfiguracoesRepasse(),
  ]);

  return (
    <>
      <Topbar
        titulo="Repasses"
        descricao="Fechamento mensal de repasse por fisioterapeuta."
      />
      <main className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-end gap-4">
          <SeletorMes mes={mes} ano={ano} />
          {podeGerenciar ? <BotoesAcao mes={mes} ano={ano} configuracoes={configuracoes} /> : null}
        </div>

        {fechamentos.length === 0 ? (
          <EmptyState
            icon={Coins}
            titulo="Nenhum fechamento neste mês"
            descricao={
              podeGerenciar
                ? "Use 'Calcular mês' para gerar os fechamentos dos fisioterapeutas ativos."
                : "Nenhum repasse foi calculado para este mês ainda."
            }
          />
        ) : (
          <div className="rounded-lg border border-border divide-y divide-border bg-card">
            {fechamentos.map((f) => (
              <Link
                key={f.id}
                href={`/app/repasses/${f.id}`}
                className="flex items-center justify-between gap-4 p-4 hover:bg-accent/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium">{f.fisio_nome}</p>
                  <p className="text-sm text-muted-foreground">
                    {String(f.mes).padStart(2, "0")}/{f.ano} · Bruto {formatarMoeda(Number(f.total_bruto))} · Descontos {formatarMoeda(Number(f.total_descontos))}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">
                    {formatarMoeda(Number(f.total_liquido) + Number(f.total_ajustes))}
                  </p>
                  {f.total_ajustes !== 0 ? (
                    <p className={cn("text-xs", f.total_ajustes < 0 ? "text-red-600" : "text-emerald-700")}>
                      ajuste {formatarMoeda(Number(f.total_ajustes))}
                    </p>
                  ) : null}
                </div>
                <Badge variant="outline" className={cn("border", CORES_STATUS[f.status])}>
                  {f.status}
                </Badge>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
