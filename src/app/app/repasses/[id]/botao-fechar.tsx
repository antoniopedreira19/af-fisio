"use client";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fecharFechamento } from "@/modules/payouts/server/fechamento-actions";

export function BotaoFechar({ fechamento_id }: { fechamento_id: string }) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");

  function confirmar() {
    const fd = new FormData();
    fd.set("fechamento_id", fechamento_id);
    startTransition(async () => {
      const r = await fecharFechamento(fd);
      if (!r.ok) {
        toast.error(r.mensagem);
        return;
      }
      toast.success("Fechamento marcado como fechado.");
      setOpen(false);
      setConfirmacao("");
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="destructive">
          Fechar mês
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fechar mês</DialogTitle>
          <DialogDescription>
            Esta ação é irreversível. O fechamento vira imutável; ajustes posteriores só podem ser registrados como ajustes separados.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="confirmacao">Digite FECHAR para confirmar</Label>
          <Input
            id="confirmacao"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            placeholder="FECHAR"
          />
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="destructive"
            onClick={confirmar}
            disabled={pending || confirmacao !== "FECHAR"}
          >
            {pending ? "Fechando..." : "Fechar mês"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
