"use client";

import { useRouter } from "next/navigation";

import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarDataCurta } from "@/lib/data-br";
import { Users } from "lucide-react";
import type { PacienteDonoResumo } from "@/modules/therapists/server/fisioterapeuta-queries";

export function AbaPacientes({
  pacientesDonos,
}: {
  pacientesDonos: PacienteDonoResumo[];
}) {
  const router = useRouter();

  if (pacientesDonos.length === 0) {
    return (
      <EmptyState
        icon={Users}
        titulo="Nenhum paciente sob sua responsabilidade."
        descricao="Pacientes ficam vinculados pelo campo fisioterapeuta_dono."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Nome</TableHead>
            <TableHead className="w-40">Consultas</TableHead>
            <TableHead className="w-40">Última consulta</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pacientesDonos.map(({ paciente, consultas_count, ultima_em }) => (
            <TableRow
              key={paciente.id}
              onClick={() => router.push(`/app/pacientes/${paciente.id}`)}
              className="cursor-pointer"
            >
              <TableCell className="font-medium">
                {paciente.nome_completo}
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {consultas_count}
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {ultima_em ? formatarDataCurta(ultima_em) : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
