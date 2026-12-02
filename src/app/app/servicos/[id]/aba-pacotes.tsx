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
import { formatarMoeda } from "@/lib/money";
import { Package } from "lucide-react";
import type { PacoteDoServico } from "@/modules/services/server/servico-queries";

export function AbaPacotesServico({
  pacotes,
}: {
  pacotes: PacoteDoServico[];
}) {
  const router = useRouter();

  if (pacotes.length === 0) {
    return (
      <EmptyState
        icon={Package}
        titulo="Nenhum pacote com esse serviço."
        descricao="Esse serviço ainda não foi vendido como pacote."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Paciente</TableHead>
            <TableHead className="w-32">Sessões</TableHead>
            <TableHead className="w-40">Preço/sessão</TableHead>
            <TableHead className="w-40">Criado em</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pacotes.map((p) => (
            <TableRow
              key={p.id}
              onClick={() =>
                router.push(`/app/pacientes/${p.paciente_id}?tab=financeiro`)
              }
              className="cursor-pointer"
            >
              <TableCell className="font-medium">
                {p.paciente?.nome_completo ?? "—"}
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {p.sessoes_usadas}/{p.quantidade_total}
              </TableCell>
              <TableCell className="tabular-nums">
                {formatarMoeda(Number(p.preco_por_sessao))}
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {formatarDataCurta(p.criado_em)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
