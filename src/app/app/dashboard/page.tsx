import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Clock,
  Coins,
  DollarSign,
  Stethoscope,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertCallout } from "@/components/ui/alert-callout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { carregarMetricasDashboard } from "@/modules/identity/server/dashboard-metricas";
import { formatarDataCurta, formatarHora } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata = { title: "Dashboard — AF Fisio" };

const CORES_STATUS: Record<string, string> = {
  agendada: "bg-slate-100 text-slate-700 border-slate-200",
  confirmada: "bg-sky-100 text-sky-800 border-sky-200",
};

export default async function DashboardPage() {
  const resultado = await autorizar("acesso.app");

  if (!resultado.ok) {
    if (resultado.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { sessao } = resultado;

  // Dashboard operacional é só para quem lê todas as consultas (recepção/gestor/admin).
  // Fisioterapeuta vai direto para a agenda.
  if (!sessao.capacidades.has("consultas.ler.todas")) {
    redirect("/app/agenda");
  }

  const podeVerFinanceiro = sessao.capacidades.has("cobrancas.ler");
  const metricas = await carregarMetricasDashboard();
  const { hoje, pacientes, equipe, financeiro } = metricas;

  return (
    <>
      <Topbar
        titulo="Dashboard"
        descricao="Panorama da clínica em tempo real"
        acoes={
          <Button asChild variant="outline">
            <Link href="/app/agenda">
              <CalendarDays className="size-4" /> Ir para a agenda
            </Link>
          </Button>
        }
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <section>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Hoje — {formatarDataCurta(hoje.data_iso)}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Visão geral da clínica
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Indicadores operacionais do dia e do mês. Use os cards para navegar
            até os módulos correspondentes.
          </p>
        </section>

        {hoje.consultas_sem_fisio > 0 ? (
          <AlertCallout
            icon={AlertTriangle}
            variante="aviso"
            titulo="Consultas sem fisioterapeuta"
            descricao={`${hoje.consultas_sem_fisio} consulta${
              hoje.consultas_sem_fisio > 1 ? "s" : ""
            } de hoje ainda ${
              hoje.consultas_sem_fisio > 1 ? "precisam" : "precisa"
            } de atribuição.`}
            acao={
              <Button asChild size="sm" variant="outline">
                <Link href="/app/agenda">Abrir agenda</Link>
              </Button>
            }
          />
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <CardMetrica
            icone={CalendarDays}
            cor="bg-emerald-100 text-emerald-700"
            titulo="Consultas hoje"
            valor={hoje.consultas_total}
            detalhe={`${hoje.consultas_pendentes} pendentes · ${hoje.consultas_concluidas} concluídas`}
            href="/app/agenda"
          />
          <CardMetrica
            icone={CalendarCheck}
            cor="bg-sky-100 text-sky-700"
            titulo="Concluídas hoje"
            valor={hoje.consultas_concluidas}
            detalhe={
              hoje.consultas_canceladas_ou_falta > 0
                ? `${hoje.consultas_canceladas_ou_falta} cancelada(s)/falta(s)`
                : "Sem cancelamentos"
            }
          />
          <CardMetrica
            icone={Users}
            cor="bg-violet-100 text-violet-700"
            titulo="Pacientes ativos"
            valor={pacientes.total}
            detalhe={`${pacientes.novos_30d} novo(s) em 30 dias`}
            href="/app/pacientes"
          />
          <CardMetrica
            icone={Stethoscope}
            cor="bg-amber-100 text-amber-700"
            titulo="Fisioterapeutas"
            valor={equipe.fisioterapeutas_ativos}
            detalhe={`${equipe.servicos_ativos} serviço(s) ativo(s)`}
            href="/app/fisioterapeutas"
          />
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardDescription>Próxima consulta</CardDescription>
                <CardTitle className="mt-1 text-lg">
                  {hoje.proxima ? (
                    <span className="inline-flex items-center gap-2">
                      <Clock className="size-4 text-muted-foreground" />
                      <span className="font-mono tabular-nums">
                        {formatarHora(hoje.proxima.inicio_em)}
                      </span>
                      <span className="truncate">
                        {hoje.proxima.paciente_nome ?? "—"}
                      </span>
                    </span>
                  ) : (
                    "Sem próxima consulta hoje"
                  )}
                </CardTitle>
              </div>
              {hoje.proxima ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "border px-2 text-[11px] font-medium",
                    CORES_STATUS[hoje.proxima.status] ??
                      "bg-slate-100 text-slate-700 border-slate-200",
                  )}
                >
                  {hoje.proxima.status === "confirmada"
                    ? "Confirmada"
                    : "Agendada"}
                </Badge>
              ) : null}
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {hoje.proxima ? (
                <div className="space-y-1">
                  <div>
                    <span className="text-foreground">Serviço: </span>
                    {hoje.proxima.servico_nome ?? "—"}
                  </div>
                  <div>
                    <span className="text-foreground">Fisioterapeuta: </span>
                    {hoje.proxima.fisioterapeuta_nome ?? (
                      <span className="font-medium text-amber-700">
                        sem atribuição
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p>
                  As próximas consultas aparecem aqui conforme o dia avança.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Novos pacientes (30d)</CardDescription>
              <CardTitle className="text-3xl tabular-nums">
                {pacientes.novos_30d}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Total na base: <strong>{pacientes.total}</strong>
              </span>
              <Button asChild size="sm" variant="ghost">
                <Link href="/app/pacientes/novo">
                  <UserPlus className="size-4" /> Novo
                </Link>
              </Button>
            </CardContent>
          </Card>
        </section>

        {podeVerFinanceiro ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <CardFinanceiro
              icone={DollarSign}
              cor="bg-emerald-100 text-emerald-700"
              titulo="Recebido no mês"
              valor={formatarMoeda(financeiro.recebido_mes)}
              descricao="Pagamentos ativos recebidos desde o dia 1."
            />
            <CardFinanceiro
              icone={Coins}
              cor="bg-amber-100 text-amber-700"
              titulo="Saldo em aberto"
              valor={formatarMoeda(financeiro.saldo_aberto)}
              descricao={`${financeiro.cobrancas_abertas_qtd} cobrança(s) aguardando pagamento.`}
              href="/app/financeiro"
            />
            <CardFinanceiro
              icone={Wrench}
              cor="bg-sky-100 text-sky-700"
              titulo="Capacidade da equipe"
              valor={`${equipe.fisioterapeutas_ativos} fisio · ${equipe.servicos_ativos} serviços`}
              descricao="Profissionais e serviços ativos para atendimento."
              href="/app/servicos"
            />
          </section>
        ) : null}
      </main>
    </>
  );
}

function CardMetrica({
  icone: Icone,
  cor,
  titulo,
  valor,
  detalhe,
  href,
}: {
  icone: React.ElementType;
  cor: string;
  titulo: string;
  valor: number | string;
  detalhe: string;
  href?: string;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between">
        <span className={`grid size-10 place-items-center rounded-xl ${cor}`}>
          <Icone className="size-5" />
        </span>
        {href ? (
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
        ) : null}
      </div>
      <div className="mt-4 text-3xl font-semibold tabular-nums tracking-tight">
        {valor}
      </div>
      <h3 className="mt-1 text-sm font-medium">{titulo}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
      >
        {inner}
      </Link>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm">
      {inner}
    </div>
  );
}

function CardFinanceiro({
  icone: Icone,
  cor,
  titulo,
  valor,
  descricao,
  href,
}: {
  icone: React.ElementType;
  cor: string;
  titulo: string;
  valor: string;
  descricao: string;
  href?: string;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between">
        <span className={`grid size-10 place-items-center rounded-xl ${cor}`}>
          <Icone className="size-5" />
        </span>
        {href ? (
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
        ) : null}
      </div>
      <h3 className="mt-4 text-sm font-medium text-muted-foreground">
        {titulo}
      </h3>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
        {valor}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{descricao}</p>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
      >
        {inner}
      </Link>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm">
      {inner}
    </div>
  );
}
