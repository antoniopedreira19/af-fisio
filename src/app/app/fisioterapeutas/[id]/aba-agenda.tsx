"use client";

import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarDataCurta, formatarDataHora } from "@/lib/data-br";
import { CalendarClock } from "lucide-react";
import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";
import type { TurnoEscala } from "@/modules/schedule/domain/turno-types";

const ROTULO_TURNO: Record<string, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
};

export function AbaAgenda({
  proximasConsultas,
  turnos,
}: {
  proximasConsultas: ConsultaExpandida[];
  turnos: TurnoEscala[];
}) {
  const router = useRouter();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Próximas consultas</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {proximasConsultas.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={CalendarClock}
                titulo="Nenhuma consulta futura."
                descricao="Este fisioterapeuta não tem consultas agendadas."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Data/hora</TableHead>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Serviço</TableHead>
                  <TableHead className="w-28">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proximasConsultas.map((c) => (
                  <TableRow
                    key={c.id}
                    onClick={() => router.push(`/app/agenda/${c.id}`)}
                    className="cursor-pointer"
                  >
                    <TableCell className="text-muted-foreground">
                      {formatarDataHora(c.inicio_em)}
                    </TableCell>
                    <TableCell className="font-medium">
                      {c.paciente?.nome_completo ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {c.servico?.nome ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="capitalize">
                        {c.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Turnos escalados — próximas 4 semanas
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {turnos.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={CalendarClock}
                titulo="Sem turnos escalados."
                descricao="Nada na escala para os próximos 28 dias."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Data</TableHead>
                  <TableHead>Turno</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {turnos.map((t) => (
                  <TableRow key={t.id} className="hover:bg-transparent">
                    <TableCell className="tabular-nums">
                      {formatarDataCurta(t.data)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {ROTULO_TURNO[t.turno as string] ?? t.turno}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
