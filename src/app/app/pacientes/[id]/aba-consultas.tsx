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
import { formatarMoeda } from "@/lib/money";
import { formatarDataHora } from "@/lib/data-br";
import { Calendar } from "lucide-react";
import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";

export function AbaConsultas({ consultas }: { consultas: ConsultaExpandida[] }) {
  const router = useRouter();

  if (consultas.length === 0) {
    return (
      <EmptyState
        icon={Calendar}
        titulo="Nenhuma consulta registrada."
        descricao="Esse paciente ainda não tem consultas na agenda."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Serviço</TableHead>
            <TableHead className="w-64">Data/hora</TableHead>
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
              <TableCell className="font-medium">
                {c.servico?.nome ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatarDataHora(c.inicio_em)}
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
