"use client";

import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarMoeda } from "@/lib/money";
import type { Servico } from "@/modules/services/domain/servico-types";

export function TabelaServicos({ servicos }: { servicos: Servico[] }) {
  const router = useRouter();

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Nome</TableHead>
            <TableHead className="w-28">Duração</TableHead>
            <TableHead className="w-32">Preço</TableHead>
            <TableHead>Descrição</TableHead>
            <TableHead className="w-28">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {servicos.map((s) => (
            <TableRow
              key={s.id}
              onClick={() => router.push(`/app/servicos/${s.id}`)}
              className="cursor-pointer"
            >
              <TableCell className="font-medium">{s.nome}</TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {s.duracao_minutos} min
              </TableCell>
              <TableCell className="tabular-nums">
                {formatarMoeda(s.preco)}
              </TableCell>
              <TableCell className="max-w-md truncate text-muted-foreground">
                {s.descricao ?? "—"}
              </TableCell>
              <TableCell>
                {s.ativo ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 text-emerald-800"
                  >
                    ativo
                  </Badge>
                ) : (
                  <Badge variant="secondary">arquivado</Badge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
