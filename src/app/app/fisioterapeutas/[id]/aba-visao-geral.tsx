import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { KpiCard } from "@/components/shell/kpi-card";
import { formatarMoeda } from "@/lib/money";
import { formatarTelefone } from "@/lib/telefone";
import type { Fisioterapeuta } from "@/modules/therapists/domain/fisioterapeuta-types";
import type { KpisFisio } from "@/modules/therapists/server/fisioterapeuta-kpis";

import { AcessoSistemaCard } from "./acesso-sistema-card";

function formatarPercentual(valor: number | null): string {
  if (valor === null) return "—";
  return `${Math.round(valor * 100)}%`;
}

export function AbaVisaoGeralFisio({
  fisio,
  kpis,
  totalPacientesDonos,
  linkPacientes,
  podeGerenciarAcesso,
  emailDoAcesso,
}: {
  fisio: Fisioterapeuta;
  kpis: KpisFisio;
  totalPacientesDonos: number;
  linkPacientes: string;
  podeGerenciarAcesso: boolean;
  emailDoAcesso: string | null;
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          rotulo="Consultas no mês"
          valor={String(kpis.consultas_mes)}
          legenda="concluídas"
        />
        <KpiCard
          rotulo="Comparecimento"
          valor={formatarPercentual(kpis.taxa_90d)}
          legenda={kpis.taxa_90d !== null ? "últimos 90 dias" : "sem dados"}
        />
        <KpiCard
          rotulo="A receber"
          valor={kpis.a_receber === null ? "—" : formatarMoeda(kpis.a_receber)}
          legenda={kpis.a_receber === null ? "sem permissão" : "fechamento do mês"}
        />
        <KpiCard
          rotulo="Turnos no mês"
          valor={String(kpis.turnos_mes)}
          legenda="escalados"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Linha
              rotulo="Registro"
              valor={fisio.registro_profissional ?? "—"}
            />
            <Linha rotulo="E-mail" valor={fisio.email ?? "—"} />
            <Linha rotulo="Telefone" valor={formatarTelefone(fisio.telefone)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Repasse vigente</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Linha
              rotulo="% por consulta"
              valor={`${Number(fisio.percentual_consulta)}%`}
            />
            <Linha
              rotulo="Valor de turno"
              valor={formatarMoeda(Number(fisio.valor_turno))}
            />
          </CardContent>
        </Card>
      </div>

      {podeGerenciarAcesso ? (
        <AcessoSistemaCard
          fisioId={fisio.id}
          temAcesso={!!fisio.user_id}
          emailAtual={emailDoAcesso}
          emailFisio={fisio.email}
        />
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <Users className="size-4 text-primary" />
          <CardTitle className="text-base">
            Pacientes sob sua responsabilidade
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Link
            href={linkPacientes}
            className="group flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm hover:bg-accent/40"
          >
            <span>
              <span className="font-semibold tabular-nums">
                {totalPacientesDonos}
              </span>{" "}
              <span className="text-muted-foreground">
                paciente{totalPacientesDonos === 1 ? "" : "s"}
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground group-hover:translate-x-0.5 group-hover:text-foreground" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="text-right tabular-nums">{valor}</span>
    </div>
  );
}
