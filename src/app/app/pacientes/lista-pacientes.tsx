"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition, useState } from "react";
import { ChevronRight, Phone, Plus, Search, User } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { Paciente } from "@/modules/patients/domain/paciente-types";

function formatarCpf(cpf: string | null): string | null {
  if (!cpf || cpf.length !== 11) return cpf;
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

function iniciais(nome: string): string {
  const parts = nome.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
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
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          {pacientes.map((p) => (
            <li key={p.id}>
              <Link
                href={`/app/pacientes/${p.id}`}
                className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-accent/50"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                  {iniciais(p.nome_completo)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">
                      {p.nome_completo}
                    </span>
                    {!p.ativo ? (
                      <Badge variant="secondary" className="text-[10px]">
                        arquivado
                      </Badge>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone className="size-3" />
                      {p.telefone}
                    </span>
                    {p.cpf ? (
                      <span className="tabular-nums">
                        CPF {formatarCpf(p.cpf)}
                      </span>
                    ) : null}
                  </div>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
