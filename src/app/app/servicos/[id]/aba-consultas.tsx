"use client";

import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarDataHora } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import { Calendar } from "lucide-react";
import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";

export function AbaConsultasServico({
  consultas,
}: {
  consultas: ConsultaExpandida[];
}) {
  const router = useRouter();

  if (consultas.length === 0) {
    return (
      <EmptyState
        icon={Calendar}
        titulo="Nenhuma consulta com esse serviço."
        descricao="Esse serviço ainda não foi usado em nenhuma consulta."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-64">Data/hora</TableHead>
            <TableHead>Paciente</TableHead>
            <TableHead>Fisio</TableHead>
            <TableHead className="w-32">Valor</TableHead>
            <TableHead className="w-28">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {consultas.map((c) => (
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
                {c.fisioterapeuta?.nome_completo ?? "—"}
              </TableCell>
              <TableCell className="tabular-nums">
                {formatarMoeda(c.preco_cobrado)}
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
    </div>
  );
}
