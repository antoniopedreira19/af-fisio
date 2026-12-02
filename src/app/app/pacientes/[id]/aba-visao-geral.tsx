import Link from "next/link";
import { CalendarClock, ChevronRight, Stethoscope } from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { KpiCard } from "@/components/shell/kpi-card";
import { formatarMoeda } from "@/lib/money";
import { formatarDataHora, formatarDataCurta } from "@/lib/data-br";
import { formatarTelefone } from "@/lib/telefone";
import type { Paciente } from "@/modules/patients/domain/paciente-types";
import type { KpisPaciente } from "@/modules/patients/server/paciente-kpis";

function formatarCpf(cpf: string | null): string {
  if (!cpf || cpf.length !== 11) return cpf ?? "—";
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

function formatarPercentual(valor: number | null): string {
  if (valor === null) return "—";
  return `${Math.round(valor * 100)}%`;
}

export function AbaVisaoGeralPaciente({
  paciente,
  kpis,
  fisioDono,
}: {
  paciente: Paciente;
  kpis: KpisPaciente;
  fisioDono: { id: string; nome_completo: string } | null;
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard rotulo="Total pago" valor={formatarMoeda(kpis.total_pago)} />
        <KpiCard
          rotulo="Saldo em aberto"
          valor={formatarMoeda(kpis.saldo_aberto)}
          legenda={kpis.saldo_aberto > 0 ? "a receber" : undefined}
        />
        <KpiCard
          rotulo="Consultas realizadas"
          valor={String(kpis.concluidas)}
        />
        <KpiCard
          rotulo="Comparecimento"
          valor={formatarPercentual(kpis.taxa_comparecimento)}
          legenda={kpis.taxa_comparecimento !== null ? "últimas 200" : "sem dados"}
        />
      </div>

      {kpis.proxima ? (
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <CalendarClock className="size-4 text-primary" />
            <CardTitle className="text-base">Próxima consulta</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <div className="font-medium">{kpis.proxima.servico ?? "—"}</div>
            <div className="text-muted-foreground">
              {formatarDataHora(kpis.proxima.inicio_em)}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados pessoais</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Linha rotulo="Telefone" valor={formatarTelefone(paciente.telefone)} />
            <Linha rotulo="E-mail" valor={paciente.email ?? "—"} />
            <Linha rotulo="CPF" valor={formatarCpf(paciente.cpf)} />
            <Linha
              rotulo="Nascimento"
              valor={paciente.data_nascimento ? formatarDataCurta(paciente.data_nascimento) : "—"}
            />
            {paciente.nome_responsavel ? (
              <>
                <Linha rotulo="Responsável" valor={paciente.nome_responsavel} />
                <Linha
                  rotulo="Tel. responsável"
                  valor={formatarTelefone(paciente.telefone_responsavel)}
                />
              </>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Endereço</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {paciente.endereco_logradouro ? (
              <>
                <p>
                  {paciente.endereco_logradouro}
                  {paciente.endereco_numero
                    ? `, ${paciente.endereco_numero}`
                    : ""}
                  {paciente.endereco_complemento
                    ? ` - ${paciente.endereco_complemento}`
                    : ""}
                </p>
                <p>
                  {paciente.endereco_bairro
                    ? `${paciente.endereco_bairro}, `
                    : ""}
                  {paciente.endereco_cidade}
                  {paciente.endereco_uf ? ` - ${paciente.endereco_uf}` : ""}
                </p>
                {paciente.endereco_cep ? (
                  <p>CEP {paciente.endereco_cep}</p>
                ) : null}
              </>
            ) : (
              <p className="text-muted-foreground">Endereço não cadastrado.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {fisioDono ? (
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Stethoscope className="size-4 text-primary" />
            <CardTitle className="text-base">Fisioterapeuta responsável</CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              href={`/app/fisioterapeutas/${fisioDono.id}`}
              className="group flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm hover:bg-accent/40"
            >
              <span className="font-medium">{fisioDono.nome_completo}</span>
              <ChevronRight className="size-4 text-muted-foreground group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {paciente.observacoes ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Observações</CardTitle>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm">
            {paciente.observacoes}
          </CardContent>
        </Card>
      ) : null}
    </div>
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
