"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatarMoeda } from "@/lib/money";
import { registrarAjuste } from "@/modules/payouts/server/fechamento-actions";
import type { AjusteExpandido } from "@/modules/payouts/server/fechamento-queries";
import { cn } from "@/lib/utils";

export function ListaAjustes({
  ajustes,
  fechamento_id,
  podeAjustar,
}: {
  ajustes: AjusteExpandido[];
  fechamento_id: string;
  podeAjustar: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  function salvar(fd: FormData) {
    fd.set("fechamento_id", fechamento_id);
    startTransition(async () => {
      const r = await registrarAjuste(fd);
      if (!r.ok) {
        toast.error(r.mensagem);
        return;
      }
      toast.success("Ajuste registrado.");
      setOpen(false);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {ajustes.length === 0
            ? "Nenhum ajuste registrado."
            : `${ajustes.length} ajuste${ajustes.length === 1 ? "" : "s"} registrado${ajustes.length === 1 ? "" : "s"}.`}
        </p>
        {podeAjustar ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                Novo ajuste
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Novo ajuste</DialogTitle>
              </DialogHeader>
              <form action={salvar} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="motivo">Motivo</Label>
                  <textarea
                    id="motivo"
                    name="motivo"
                    required
                    rows={3}
                    minLength={3}
                    maxLength={500}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="valor">Valor (R$ — use sinal negativo para estorno)</Label>
                  <Input
                    id="valor"
                    name="valor"
                    type="number"
                    step="0.01"
                    required
                    placeholder="-50.00"
                  />
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={pending}>
                    {pending ? "Salvando..." : "Registrar ajuste"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>
      {ajustes.length > 0 ? (
        <div className="rounded-lg border border-border divide-y divide-border bg-card">
          {ajustes.map((a) => (
            <div key={a.id} className="p-3 flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{a.motivo}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(a.criado_em).toLocaleString("pt-BR")}
                </p>
              </div>
              <p
                className={cn(
                  "font-semibold",
                  a.valor < 0 ? "text-red-600" : "text-emerald-700",
                )}
              >
                {formatarMoeda(Number(a.valor))}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
