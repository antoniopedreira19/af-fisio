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
import type { Fisioterapeuta } from "@/modules/therapists/domain/fisioterapeuta-types";
import {
  arquivarFisioterapeuta,
  reativarFisioterapeuta,
} from "@/modules/therapists/server/fisioterapeuta-actions";

export function DialogArquivarFisio({
  fisioterapeuta,
}: {
  fisioterapeuta: Fisioterapeuta;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const estaAtivo = fisioterapeuta.ativo;

  function confirmar() {
    startTransition(async () => {
      const resultado = estaAtivo
        ? await arquivarFisioterapeuta(fisioterapeuta.id, fisioterapeuta.atualizado_em)
        : await reativarFisioterapeuta(fisioterapeuta.id, fisioterapeuta.atualizado_em);
      if (resultado.ok) {
        toast.success(estaAtivo ? "Fisioterapeuta arquivado." : "Fisioterapeuta reativado.");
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
            {estaAtivo ? "Arquivar fisioterapeuta?" : "Reativar fisioterapeuta?"}
          </DialogTitle>
          <DialogDescription>
            {estaAtivo
              ? `${fisioterapeuta.nome_completo} deixará de aparecer em novas atribuições de consulta. Se houver consultas futuras ativas, o arquivamento é bloqueado — reatribua ou cancele antes.`
              : `${fisioterapeuta.nome_completo} voltará a estar disponível para atribuições.`}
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
