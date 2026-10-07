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
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { criarTurno } from "@/modules/schedule/server/turno-actions";
import { rotuloTurno, type Turno } from "@/modules/schedule/domain/turno";

export function DialogAdicionarTurno({
  data,
  turno,
  fisiosDisponiveis,
  onClose,
}: {
  data: string;
  turno: Turno;
  fisiosDisponiveis: Array<{ id: string; nome: string }>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [fisioId, setFisioId] = useState("");
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );
  const [pending, startTransition] = useTransition();

  function confirmar() {
    if (!fisioId) return;
    const fd = new FormData();
    fd.set("idempotency_key", idempotencyKey);
    fd.set("fisioterapeuta_id", fisioId);
    fd.set("data", data);
    fd.set("turno", turno);
    startTransition(async () => {
      const r = await criarTurno(fd);
      if (r.ok) {
        toast.success("Turno adicionado.");
        onClose();
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar fisio ao turno</DialogTitle>
          <DialogDescription>
            {data.slice(8, 10)}/{data.slice(5, 7)}/{data.slice(0, 4)} — {rotuloTurno(turno)}
          </DialogDescription>
        </DialogHeader>
        <Select value={fisioId} onValueChange={setFisioId}>
          <SelectTrigger>
            <SelectValue placeholder="Selecione o fisioterapeuta" />
          </SelectTrigger>
          <SelectContent>
            {fisiosDisponiveis.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={!fisioId || pending}>
            {pending ? "Adicionando..." : "Adicionar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
