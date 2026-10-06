"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition, useState } from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import type { Paciente } from "@/modules/patients/domain/paciente-types";

function formatarCpf(cpf: string | null): string | null {
  if (!cpf || cpf.length !== 11) return cpf;
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

export function ListaPacientes({
  pacientes,
  termoInicial,
  podeGerenciar,
}: {
  pacientes: Paciente[];
  termoInicial: string;
  podeGerenciar: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [termo, setTermo] = useState(termoInicial);
  const [pending, startTransition] = useTransition();

  function atualizar(valor: string) {
    setTermo(valor);
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (valor) params.set("busca", valor);
      else params.delete("busca");
      router.replace(`/app/pacientes${params.toString() ? `?${params}` : ""}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por nome, telefone ou CPF"
          value={termo}
          onChange={(e) => atualizar(e.target.value)}
          className="pl-9"
          aria-busy={pending}
        />
      </div>

      {pacientes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">
          {termo
            ? `Nenhum paciente encontrado para "${termo}".`
            : "Nenhum paciente cadastrado ainda."}
          {podeGerenciar && !termo ? (
            <p className="mt-2 text-sm">
              Clique em "Novo paciente" para começar.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>CPF</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pacientes.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">
                    <Link
                      className="hover:underline"
                      href={`/app/pacientes/${p.id}`}
                    >
                      {p.nome_completo}
                    </Link>
                    {!p.ativo ? (
                      <Badge variant="secondary" className="ml-2">
                        arquivado
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>{p.telefone}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatarCpf(p.cpf) ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      className="text-sm text-primary hover:underline"
                      href={`/app/pacientes/${p.id}`}
                    >
                      Ver detalhes →
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
