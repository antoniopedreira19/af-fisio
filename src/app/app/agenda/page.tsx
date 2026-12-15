import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CalendarDays, ChevronRight, Package, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertCallout } from "@/components/ui/alert-callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  inicioDaSemanaBR,
  listarConsultasDaSemana,
  listarConsultasDoDia,
} from "@/modules/scheduling/server/consulta-queries";
import { formatarHora, formatarDataCurta } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

import { CalendarioSemana } from "./calendario-semana";
import { NavegacaoDia } from "./navegacao-dia";
import { ToggleModo } from "./toggle-modo";

export const metadata = { title: "Agenda — AF Fisio" };

function dataHojeBR(): string {
  const agora = new Date();
  const offset = agora.getTimezoneOffset();
  const local = new Date(agora.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

const CORES_STATUS: Record<
  string,
  { badge: string; borda: string; rotulo: string }
> = {
  agendada: {
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    borda: "border-l-slate-300",
    rotulo: "Agendada",
  },
  confirmada: {
    badge: "bg-sky-100 text-sky-800 border-sky-200",
    borda: "border-l-sky-400",
    rotulo: "Confirmada",
  },
  concluida: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    borda: "border-l-emerald-400",
    rotulo: "Concluída",
  },
  cancelada: {
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    borda: "border-l-rose-300",
    rotulo: "Cancelada",
  },
  falta: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    borda: "border-l-amber-400",
    rotulo: "Falta",
  },
};

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; modo?: string }>;
}) {
  const auth = await autorizar("consultas.ler.todas");
  const authProprias = !auth.ok
    ? await autorizar("consultas.ler.proprias")
    : null;
  if (!auth.ok && (!authProprias || !authProprias.ok)) {
    if ((authProprias?.motivo ?? auth.motivo) === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const sessao = auth.ok
    ? auth.sessao
    : authProprias!.ok
      ? authProprias!.sessao
      : null;
  if (!sessao) redirect("/app/sem-permissao");

  const params = await searchParams;
  const data = params.data?.trim() || dataHojeBR();
  const modo = params.modo === "lista" ? "lista" : "calendario";

  const todas =
    modo === "calendario"
      ? await listarConsultasDaSemana(data)
      : await listarConsultasDoDia(data);
  const inicioSemana = inicioDaSemanaBR(data);
  const semFisio = todas.filter((c) => !c.fisioterapeuta_id).length;
  const podeGerenciar = sessao.capacidades.has("consultas.gerenciar");

  return (
    <>
      <Topbar
        titulo="Agenda"
        descricao={
          modo === "calendario"
            ? "Visão semanal — clique em uma consulta para abrir."
            : formatarDataCurta(`${data}T12:00:00Z`)
        }
        acoes={
          <div className="flex items-center gap-2">
            <ToggleModo modoAtual={modo} />
            {podeGerenciar ? (
              <Button asChild>
                <Link href="/app/agenda/nova">
                  <Plus className="size-4" /> Nova consulta
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 p-4 sm:p-6 lg:p-8">
        <NavegacaoDia dataAtual={data} modo={modo === "calendario" ? "semana" : "dia"} />

        {semFisio > 0 ? (
          <AlertCallout
            icon={AlertTriangle}
            variante="aviso"
            titulo="Precisam de atenção"
            descricao={
              modo === "calendario"
                ? `${semFisio} consulta${semFisio > 1 ? "s" : ""} da semana ${semFisio > 1 ? "estão" : "está"} sem fisioterapeuta atribuído.`
                : `${semFisio} consulta${semFisio > 1 ? "s" : ""} de hoje ${semFisio > 1 ? "estão" : "está"} sem fisioterapeuta atribuído.`
            }
          />
        ) : null}

        {modo === "calendario" ? (
          <CalendarioSemana
            consultas={todas}
            inicioSemana={inicioSemana}
            hoje={dataHojeBR()}
          />
        ) : todas.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            titulo="Nenhuma consulta marcada para este dia."
            descricao={
              podeGerenciar
                ? "Clique em 'Nova consulta' para começar a montar a agenda."
                : "Nenhuma consulta prevista para você neste dia."
            }
            acao={
              podeGerenciar ? (
                <Button asChild>
                  <Link href="/app/agenda/nova">
                    <Plus className="size-4" /> Nova consulta
                  </Link>
                </Button>
              ) : null
            }
          />
        ) : (
          <ul className="space-y-2">
            {todas.map((c) => {
              const estilo = CORES_STATUS[c.status];
              return (
                <li key={c.id}>
                  <Link
                    href={`/app/agenda/${c.id}`}
                    className={cn(
                      "group flex items-stretch gap-4 overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all hover:-translate-y-[1px] hover:border-primary/40 hover:shadow-md",
                    )}
                  >
                    <div
                      className={cn(
                        "flex w-24 shrink-0 flex-col items-center justify-center border-l-4 bg-muted/40 py-3",
                        estilo.borda,
                      )}
                    >
                      <span className="font-mono text-xl font-semibold tabular-nums tracking-tight">
                        {formatarHora(c.inicio_em)}
                      </span>
                      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                        {c.servico?.duracao_minutos ?? "—"} min
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">
                          {c.paciente?.nome_completo ?? "—"}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {c.servico?.nome ?? "—"} ·{" "}
                          {c.fisioterapeuta?.nome_completo ?? (
                            <span className="font-medium text-amber-700">
                              sem fisio
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="hidden text-sm font-medium tabular-nums text-muted-foreground sm:inline">
                        {formatarMoeda(c.preco_cobrado)}
                      </span>
                      {c.pacote ? (
                        <span
                          aria-label={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total}`}
                          title={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total} do pacote de ${c.pacote.servico?.nome ?? "—"}`}
                          className="inline-flex items-center text-muted-foreground"
                        >
                          <Package className="size-3.5" />
                        </span>
                      ) : null}
                      {c.cobranca_status ? (
                        <span
                          aria-label={`Pagamento: ${c.cobranca_status}`}
                          title={`Pagamento: ${c.cobranca_status}`}
                          className={cn(
                            "inline-block size-2 shrink-0 rounded-full",
                            c.cobranca_status === "quitada" && "bg-emerald-500",
                            c.cobranca_status === "parcial" && "bg-amber-500",
                            c.cobranca_status === "aberta" && "bg-slate-400",
                            c.cobranca_status === "cancelada" && "bg-rose-500",
                          )}
                        />
                      ) : null}
                      <Badge
                        variant="outline"
                        className={cn("border px-2 text-[11px] font-medium", estilo.badge)}
                      >
                        {estilo.rotulo}
                      </Badge>
                      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
