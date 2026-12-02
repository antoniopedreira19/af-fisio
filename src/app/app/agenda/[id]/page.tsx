import { notFound, redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import {
  buscarConsultaPorId,
  listarHistoricoConsulta,
} from "@/modules/scheduling/server/consulta-queries";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";
import { buscarCobrancaDaConsulta } from "@/modules/billing/server/cobranca-queries";
import { listarPagamentosDaCobranca } from "@/modules/billing/server/pagamento-queries";
import { listarCreditosDisponiveis } from "@/modules/billing/server/credito-queries";
import { buscarEvolucaoDaConsulta } from "@/modules/clinical/server/evolucao-queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatarDataHora } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import { formatarTelefone } from "@/lib/telefone";
import { ehUuid } from "@/lib/utils";

import { AcoesConsulta } from "./acoes-consulta";
import { CardFinanceiro } from "./card-financeiro";
import { CardEvolucao } from "./card-evolucao";
import { HistoricoConsulta } from "./historico-consulta";

export default async function ConsultaDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const consulta = await buscarConsultaPorId(id);
  if (!consulta) notFound();

  const podeVerFinanceiro = sessao.capacidades.has("cobrancas.ler");

  const [historico, fisios, cobranca, creditos] = await Promise.all([
    listarHistoricoConsulta(id),
    listarFisioterapeutas(),
    podeVerFinanceiro ? buscarCobrancaDaConsulta(id) : Promise.resolve(null),
    podeVerFinanceiro
      ? listarCreditosDisponiveis(consulta.paciente_id)
      : Promise.resolve([]),
  ]);

  const pagamentos =
    podeVerFinanceiro && cobranca?.id
      ? await listarPagamentosDaCobranca(cobranca.id)
      : [];

  const podeGerenciar = sessao.capacidades.has("consultas.gerenciar");
  const podeMudarStatusProprio =
    sessao.capacidades.has("consultas.atualizar.status.proprias");
  const podeGerenciarFinanceiro = sessao.capacidades.has("pagamentos.gerenciar");
  const podeEstornar = sessao.capacidades.has("pagamentos.estornar");

  const evolucao =
    consulta.status === "concluida" ? await buscarEvolucaoDaConsulta(id) : null;

  let minhaFisioId: string | null = null;
  if (evolucao) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("fisioterapeutas")
      .select("id")
      .eq("user_id", sessao.usuarioId)
      .maybeSingle();
    minhaFisioId = data?.id ?? null;
  }

  const podeEditarEvolucao =
    sessao.capacidades.has("evolucoes.gerenciar.todas") ||
    (sessao.capacidades.has("evolucoes.gerenciar.proprias") &&
      evolucao?.autor_id === minhaFisioId);

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/agenda" rotulo="Voltar para a agenda" />}
        titulo={`Consulta de ${consulta.paciente?.nome_completo ?? "—"}`}
        descricao={formatarDataHora(consulta.inicio_em)}
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardDescription>Status atual</CardDescription>
                <CardTitle className="mt-1 text-2xl capitalize">
                  {consulta.status}
                </CardTitle>
              </div>
              <Badge variant="secondary" className="capitalize">
                {consulta.status}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Linha
                rotulo="Paciente"
                valor={consulta.paciente?.nome_completo ?? "—"}
              />
              <Linha
                rotulo="Telefone"
                valor={formatarTelefone(consulta.paciente?.telefone)}
              />
              <Linha rotulo="Serviço" valor={consulta.servico?.nome ?? "—"} />
              <Linha
                rotulo="Duração"
                valor={`${consulta.servico?.duracao_minutos ?? "—"} min`}
              />
              <Linha
                rotulo="Fisioterapeuta"
                valor={consulta.fisioterapeuta?.nome_completo ?? "Não atribuído"}
              />
              <Linha rotulo="Início" valor={formatarDataHora(consulta.inicio_em)} />
              <Linha rotulo="Fim" valor={formatarDataHora(consulta.fim_em)} />
              <Linha
                rotulo="Preço cobrado"
                valor={formatarMoeda(consulta.preco_cobrado)}
              />
              <Linha
                rotulo="Modalidade de repasse"
                valor={
                  consulta.modalidade_repasse
                    ? consulta.modalidade_repasse === "turno"
                      ? "Turno (coberto pelo turno escalado)"
                      : `Percentual (${consulta.percentual_snapshot ?? 0}%)`
                    : "—"
                }
              />
              {consulta.observacoes ? (
                <div className="pt-3">
                  <p className="text-muted-foreground">Observações</p>
                  <p className="whitespace-pre-wrap">{consulta.observacoes}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <AcoesConsulta
              consulta={{
                ...consulta,
                valor_pago: cobranca ? Number(cobranca.valor_alocado) : 0,
              }}
              fisios={fisios.map((f) => ({ id: f.id, nome: f.nome_completo }))}
              podeGerenciar={podeGerenciar}
              podeMudarStatusProprio={podeMudarStatusProprio}
            />
            {cobranca?.id ? (
              <CardFinanceiro
                cobrancaId={cobranca.id}
                pacienteId={consulta.paciente_id}
                valor={Number(cobranca.valor)}
                valorAlocado={Number(cobranca.valor_alocado)}
                status={cobranca.status ?? "aberta"}
                pagamentos={pagamentos.map((p) => ({
                  id: p.id,
                  valor_total: Number(p.valor_total),
                  valor_alocado: p.valor_alocado,
                  meio: p.meio,
                  recebido_em: p.recebido_em,
                  status: p.status,
                }))}
                creditos={creditos}
                podeGerenciar={podeGerenciarFinanceiro}
                podeEstornar={podeEstornar}
              />
            ) : null}
            {evolucao ? (
              <CardEvolucao
                evolucao={{
                  id: evolucao.id,
                  corpo: evolucao.corpo,
                  atualizado_em: evolucao.atualizado_em,
                  removido_em: evolucao.removido_em,
                  motivo_remocao: evolucao.motivo_remocao,
                  autor_id: evolucao.autor_id,
                }}
                podeEditar={podeEditarEvolucao}
              />
            ) : null}
          </div>
        </div>

        <HistoricoConsulta eventos={historico} />
      </main>
    </>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="text-right">{valor}</span>
    </div>
  );
}
