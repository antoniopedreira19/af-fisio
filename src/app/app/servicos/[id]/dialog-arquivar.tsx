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
import type { Servico } from "@/modules/services/domain/servico-types";
import {
  arquivarServico,
  reativarServico,
} from "@/modules/services/server/servico-actions";

export function DialogArquivarServico({ servico }: { servico: Servico }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const estaAtivo = servico.ativo;

  function confirmar() {
    startTransition(async () => {
      const resultado = estaAtivo
        ? await arquivarServico(servico.id, servico.atualizado_em)
        : await reativarServico(servico.id, servico.atualizado_em);
      if (resultado.ok) {
        toast.success(estaAtivo ? "Serviço arquivado." : "Serviço reativado.");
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
            {estaAtivo ? "Arquivar serviço?" : "Reativar serviço?"}
          </DialogTitle>
          <DialogDescription>
            {estaAtivo
              ? `${servico.nome} deixará de aparecer ao criar novas consultas. Se houver consultas futuras ativas usando este serviço, o arquivamento é bloqueado.`
              : `${servico.nome} voltará a estar disponível para novas consultas.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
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
