import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Coins } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import {
  autorizar,
  carregarSessaoAtual,
} from "@/modules/identity/server/carregar-sessao";
import {
  listarFisiosComFechamento,
  listarFechamentoDoMes,
  listarConfiguracoesRepasse,
} from "@/modules/payouts/server/fechamento-queries";
import { formatarMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

import { SeletorMes } from "./seletor-mes";

export const metadata = { title: "Repasses — AF Fisio" };

export default async function RepassesPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; ano?: string; fisio?: string }>;
}) {
  const auth = await autorizar("repasses.ler.proprios");
  const auth2 = !auth.ok ? await autorizar("repasses.ler.todos") : null;
  if (!auth.ok && (!auth2 || !auth2.ok)) {
    const motivo = auth2?.motivo ?? auth.motivo;
    if (motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const sessao = await carregarSessaoAtual();
  const podeVerTodos = sessao?.capacidades.has("repasses.ler.todos") ?? false;

  const hoje = new Date();
  const params = await searchParams;
  const mes = Number(params.mes ?? hoje.getMonth() + 1);
  const ano = Number(params.ano ?? hoje.getFullYear());
  const fisioSelecionado = params.fisio;

  // Fisio logado só vê o próprio — buscamos id do fisio dele
  let fisioAtivoId: string | undefined = fisioSelecionado;
  if (!podeVerTodos && sessao) {
    // Com RLS, chamar fechamento_do_mes retorna só o do próprio fisio.
    // Mas precisamos do fisio_id — usar fisioterapeuta_do_usuario_atual.
    const supabase = await import("@/lib/supabase/server").then((m) =>
      m.createSupabaseServerClient(),
    );
    const { data } = await (await supabase).rpc("fisioterapeuta_do_usuario_atual");
    fisioAtivoId = (data as string | null) ?? undefined;
  }

  const configuracoes = await listarConfiguracoesRepasse();
  const atual = configuracoes[0];

  // Modo detalhe: se fisioAtivoId existe, mostra linhas desse fisio.
  // Modo lista: resumo por fisio.
  const linhas = fisioAtivoId
    ? await listarFechamentoDoMes({ fisio_id: fisioAtivoId, mes, ano })
    : [];
  const resumos = fisioAtivoId ? [] : podeVerTodos ? await listarFisiosComFechamento({ mes, ano }) : [];

  const turnos = linhas.filter((l) => l.tipo === "turno");
  const consultas = linhas.filter((l) => l.tipo === "consulta");
  const totalTurnos = turnos.reduce((acc, l) => acc + Number(l.repasse_dono), 0);
  const totalConsultasPagas = consultas
    .filter((l) => l.pago)
    .reduce((acc, l) => acc + Number(l.repasse_dono), 0);
  const totalRepasse = totalTurnos + totalConsultasPagas;

  return (
    <>
      <Topbar
        titulo="Repasses"
        descricao="Visualização mensal — dinâmico, sem fechamento. Reflete o estado atual."
      />
      <main className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-end gap-4 justify-between">
          <SeletorMes mes={mes} ano={ano} />
          {atual ? (
            <p className="text-xs text-muted-foreground">
              Vigência atual: desde {atual.vigente_desde} · turno R$ {Number(atual.valor_turno_default).toFixed(2)}
              {" · "}imposto {atual.imposto_pct}%{" · "}taxa cartão {atual.taxa_cartao_pct}%
            </p>
          ) : null}
        </div>

        {fisioAtivoId ? (
          <>
            {podeVerTodos ? (
              <Link
                href={`/app/repasses?mes=${mes}&ano=${ano}`}
                className="text-sm text-primary hover:underline"
              >
                ← Voltar para a lista
              </Link>
            ) : null}

            <div className="rounded-lg border border-border bg-card p-4">
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Turnos</p>
                  <p className="font-semibold">{formatarMoeda(totalTurnos)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Consultas pagas (dono)</p>
                  <p className="font-semibold">{formatarMoeda(totalConsultasPagas)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Total do mês</p>
                  <p className="text-xl font-bold">{formatarMoeda(totalRepasse)}</p>
                </div>
              </div>
            </div>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Turnos trabalhados</h2>
              {turnos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum turno escalado neste mês.</p>
              ) : (
                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr className="text-left">
                        <th className="px-3 py-2 font-medium">Data</th>
                        <th className="px-3 py-2 font-medium">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {turnos.map((l) => (
                        <tr key={l.origem_id}>
                          <td className="px-3 py-2">
                            {new Date(l.data_referencia).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                          </td>
                          <td className="px-3 py-2 font-medium">{formatarMoeda(Number(l.repasse_dono))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Consultas (dono do paciente)</h2>
              {consultas.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma consulta deste dono neste mês.</p>
              ) : (
                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr className="text-left">
                        <th className="px-3 py-2 font-medium">Data</th>
                        <th className="px-3 py-2 font-medium">Paciente</th>
                        <th className="px-3 py-2 font-medium text-right">Cobrado</th>
                        <th className="px-3 py-2 font-medium text-right">Recebido</th>
                        <th className="px-3 py-2 font-medium text-right">% dono</th>
                        <th className="px-3 py-2 font-medium text-right">Repasse</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {consultas.map((l) => (
                        <tr key={l.origem_id} className={cn(!l.pago && "opacity-60")}>
                          <td className="px-3 py-2">
                            {new Date(l.data_referencia).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                          </td>
                          <td className="px-3 py-2">{l.paciente_nome ?? "—"}</td>
                          <td className="px-3 py-2 text-right">{formatarMoeda(Number(l.valor_cobrado))}</td>
                          <td className="px-3 py-2 text-right">{formatarMoeda(Number(l.valor_recebido))}</td>
                          <td className="px-3 py-2 text-right">
                            {l.percentual_dono_snap !== null ? `${Number(l.percentual_dono_snap).toFixed(2)}%` : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-medium">
                            {formatarMoeda(Number(l.repasse_dono))}
                          </td>
                          <td className="px-3 py-2">
                            <Badge variant={l.pago ? "outline" : "secondary"}>
                              {l.pago ? "paga" : "não paga"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : resumos.length === 0 ? (
          <EmptyState
            icon={Coins}
            titulo="Nenhuma movimentação neste mês"
            descricao="Nenhum fisio tem turnos escalados nem é dono de pacientes com consultas feitas no mês."
          />
        ) : (
          <div className="rounded-lg border border-border divide-y divide-border bg-card">
            {resumos.map((r) => (
              <Link
                key={r.fisio_id}
                href={`/app/repasses?mes=${mes}&ano=${ano}&fisio=${r.fisio_id}`}
                className="flex items-center justify-between gap-4 p-4 hover:bg-accent/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium">{r.fisio_nome}</p>
                  <p className="text-sm text-muted-foreground">
                    Turnos {formatarMoeda(r.total_turnos)} · consultas pagas {formatarMoeda(r.total_consultas_pagas)}
                    {r.total_consultas_nao_pagas > 0
                      ? ` · ${r.total_consultas_nao_pagas} consulta${r.total_consultas_nao_pagas === 1 ? "" : "s"} pendente${r.total_consultas_nao_pagas === 1 ? "" : "s"} de pagamento`
                      : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatarMoeda(r.total_repasse)}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
