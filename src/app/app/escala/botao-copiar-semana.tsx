"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { copiarSemana } from "@/modules/schedule/server/turno-actions";

function semanaAnterior(iso: string): string {
  const d = new Date(`${iso}T12:00:00-03:00`);
  d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}

export function BotaoCopiarSemana({ semanaAtual }: { semanaAtual: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const anterior = semanaAnterior(semanaAtual);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  function confirmar() {
    const fd = new FormData();
    fd.set("idempotency_key", idempotencyKey);
    fd.set("semana_origem", anterior);
    fd.set("semana_destino", semanaAtual);
    startTransition(async () => {
      const r = await copiarSemana(fd);
      if (r.ok) {
        if (r.dados.copiados === 0) {
          toast.info("Nada para copiar — a semana anterior está vazia.");
        } else {
          toast.success(`${r.dados.copiados} turno(s) copiado(s) da semana anterior.`);
        }
        setOpen(false);
        setIdempotencyKey(typeof crypto !== "undefined" ? crypto.randomUUID() : "");
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Copy className="size-4" />
        Copiar semana anterior
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Copiar escala da semana anterior?</DialogTitle>
          <DialogDescription>
            Vou duplicar todos os turnos da semana de {anterior.slice(8, 10)}/{anterior.slice(5, 7)} para a semana de {semanaAtual.slice(8, 10)}/{semanaAtual.slice(5, 7)}. Turnos já existentes na semana destino não são duplicados.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={pending}>
            {pending ? "Copiando..." : "Copiar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
