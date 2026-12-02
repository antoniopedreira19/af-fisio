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
import { formatarTelefone } from "@/lib/telefone";
import type { Fisioterapeuta } from "@/modules/therapists/domain/fisioterapeuta-types";

export function TabelaFisioterapeutas({
  fisios,
}: {
  fisios: Fisioterapeuta[];
}) {
  const router = useRouter();

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Nome</TableHead>
            <TableHead className="w-32">CREFITO</TableHead>
            <TableHead>Contato</TableHead>
            <TableHead className="w-44">Repasse</TableHead>
            <TableHead className="w-32">Acesso</TableHead>
            <TableHead className="w-28">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fisios.map((f) => (
            <TableRow
              key={f.id}
              onClick={() => router.push(`/app/fisioterapeutas/${f.id}`)}
              className="cursor-pointer"
            >
              <TableCell className="font-medium">{f.nome_completo}</TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {f.registro_profissional ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                <div className="flex flex-col">
                  {f.email ? <span className="truncate">{f.email}</span> : null}
                  {f.telefone ? (
                    <span className="tabular-nums text-xs">{formatarTelefone(f.telefone)}</span>
                  ) : null}
                  {!f.email && !f.telefone ? "—" : null}
                </div>
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {Number(f.percentual_consulta)}% · {formatarMoeda(Number(f.valor_turno))}
              </TableCell>
              <TableCell>
                {f.user_id ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 text-emerald-800"
                  >
                    com login
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">sem login</span>
                )}
              </TableCell>
              <TableCell>
                {f.ativo ? (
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
