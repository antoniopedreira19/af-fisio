"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Paciente } from "@/modules/patients/domain/paciente-types";
import {
  arquivarPaciente,
  reativarPaciente,
} from "@/modules/patients/server/paciente-actions";

export function DialogArquivar({ paciente }: { paciente: Paciente }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const estaAtivo = paciente.ativo;

  function confirmar() {
    startTransition(async () => {
      const resultado = estaAtivo
        ? await arquivarPaciente(paciente.id, paciente.atualizado_em)
        : await reativarPaciente(paciente.id, paciente.atualizado_em);
      if (resultado.ok) {
        toast.success(estaAtivo ? "Paciente arquivado." : "Paciente reativado.");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(resultado.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={estaAtivo ? "outline" : "default"}>
          {estaAtivo ? "Arquivar" : "Reativar"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {estaAtivo ? "Arquivar paciente?" : "Reativar paciente?"}
          </DialogTitle>
          <DialogDescription>
            {estaAtivo
              ? `O paciente ${paciente.nome_completo} ficará oculto da lista principal. Nenhuma consulta anterior é afetada.`
              : `O paciente ${paciente.nome_completo} voltará a aparecer na lista e poderá ser escolhido em novas consultas.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={pending} aria-busy={pending}>
            {pending ? "Processando..." : estaAtivo ? "Arquivar" : "Reativar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
