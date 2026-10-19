import { notFound, redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import {
  autorizar,
  carregarSessaoAtual,
} from "@/modules/identity/server/carregar-sessao";
import {
  buscarFechamentoPorId,
  listarItensDoFechamento,
  listarAjustesDoFechamento,
} from "@/modules/payouts/server/fechamento-queries";
import { formatarMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

import { TabelaTurnos } from "./tabela-turnos";
import { TabelaPercentual } from "./tabela-percentual";
import { ListaAjustes } from "./lista-ajustes";
import { BotaoFechar } from "./botao-fechar";

export const metadata = { title: "Detalhe do fechamento — AF Fisio" };

const CORES_STATUS: Record<string, string> = {
  aberto: "bg-slate-100 text-slate-700 border-slate-200",
  fechado: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export default async function DetalheFechamentoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await autorizar("repasses.ler.proprios");
  const auth2 = !auth.ok ? await autorizar("repasses.ler.todos") : null;
  if (!auth.ok && (!auth2 || !auth2.ok)) {
    const motivo = auth2?.motivo ?? auth.motivo;
    if (motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  const fechamento = await buscarFechamentoPorId(id);
  if (!fechamento) notFound();

  const [itens, ajustes] = await Promise.all([
    listarItensDoFechamento(id),
    listarAjustesDoFechamento(id),
  ]);
  const sessao = await carregarSessaoAtual();
  const podeAjustar = sessao?.capacidades.has("repasses.ajustar") ?? false;
  const podeFechar = sessao?.capacidades.has("repasses.fechar") ?? false;

  const itensTurno = itens.filter((i) => i.tipo === "turno");
  const itensPct = itens.filter((i) => i.tipo === "percentual");
  const totalFinal = Number(fechamento.total_liquido) + fechamento.total_ajustes;

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/repasses" rotulo="Voltar para repasses" />}
        titulo={`${fechamento.fisio_nome} — ${String(fechamento.mes).padStart(2, "0")}/${fechamento.ano}`}
      />
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Badge variant="outline" className={cn("border", CORES_STATUS[fechamento.status])}>
              {fechamento.status}
            </Badge>
            {fechamento.fechado_em ? (
              <span className="text-sm text-muted-foreground">
                Fechado em {new Date(fechamento.fechado_em).toLocaleString("pt-BR")}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
            <div>
              <p className="text-muted-foreground">Bruto</p>
              <p className="font-semibold">{formatarMoeda(Number(fechamento.total_bruto))}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Descontos</p>
              <p className="font-semibold">{formatarMoeda(Number(fechamento.total_descontos))}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Líquido (itens)</p>
              <p className="font-semibold">{formatarMoeda(Number(fechamento.total_liquido))}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Ajustes</p>
              <p className={cn("font-semibold", fechamento.total_ajustes < 0 ? "text-red-600" : fechamento.total_ajustes > 0 ? "text-emerald-700" : "")}>
                {formatarMoeda(fechamento.total_ajustes)}
              </p>
            </div>
          </div>
          <div className="pt-2 border-t">
            <p className="text-sm text-muted-foreground">Total a pagar</p>
            <p className="text-2xl font-bold">{formatarMoeda(totalFinal)}</p>
          </div>
          {podeFechar && fechamento.status === "aberto" ? (
            <BotaoFechar fechamento_id={fechamento.id} />
          ) : null}
        </div>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Turnos trabalhados</h2>
          <TabelaTurnos itens={itensTurno} />
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Consultas (master)</h2>
          <TabelaPercentual itens={itensPct} />
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Ajustes</h2>
          <ListaAjustes
            ajustes={ajustes}
            fechamento_id={fechamento.id}
            podeAjustar={podeAjustar}
          />
        </section>
      </main>
    </>
  );
}
