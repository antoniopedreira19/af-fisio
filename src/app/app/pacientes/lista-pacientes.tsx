"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition, useState } from "react";
import { Plus, Search, User } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarTelefone } from "@/lib/telefone";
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
        <EmptyState
          icon={User}
          titulo={
            termo
              ? `Nenhum paciente encontrado para "${termo}".`
              : "Nenhum paciente cadastrado ainda."
          }
          descricao={
            termo
              ? "Tente outro nome, CPF ou telefone."
              : "Comece agora: cadastre o primeiro paciente para montar sua agenda."
          }
          acao={
            podeGerenciar && !termo ? (
              <Button asChild>
                <Link href="/app/pacientes/novo">
                  <Plus className="size-4" /> Novo paciente
                </Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Nome</TableHead>
                <TableHead className="w-40">Telefone</TableHead>
                <TableHead className="w-40">CPF</TableHead>
                <TableHead>Cidade</TableHead>
                <TableHead className="w-28">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pacientes.map((p) => (
                <TableRow
                  key={p.id}
                  onClick={() => router.push(`/app/pacientes/${p.id}`)}
                  className="cursor-pointer"
                >
                  <TableCell className="font-medium">{p.nome_completo}</TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {formatarTelefone(p.telefone)}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {p.cpf ? formatarCpf(p.cpf) : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {p.endereco_cidade
                      ? `${p.endereco_cidade}${p.endereco_uf ? `/${p.endereco_uf}` : ""}`
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {p.ativo ? (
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
      )}
    </div>
  );
}
