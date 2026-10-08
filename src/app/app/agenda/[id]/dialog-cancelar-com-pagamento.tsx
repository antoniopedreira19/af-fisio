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
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cancelarConsultaComPagamento } from "@/modules/billing/server/pagamento-actions";
import { formatarMoeda } from "@/lib/money";

export function DialogCancelarComPagamento({
  open,
  onOpenChange,
  consultaId,
  atualizadoEm,
  valorPago,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  consultaId: string;
  atualizadoEm: string;
  valorPago: number;
  onDone: () => void;
}) {
  const [modo, setModo] = useState<"estornar" | "manter_credito">("estornar");
  const [motivo, setMotivo] = useState("");
  const [pending, startTransition] = useTransition();

  function confirmar() {
    const fd = new FormData();
    fd.set(
      "idempotency_key",
      typeof crypto !== "undefined" ? crypto.randomUUID() : "",
    );
    fd.set("consulta_id", consultaId);
    fd.set("atualizado_em", atualizadoEm);
    fd.set("modo", modo);
    if (motivo) fd.set("motivo", motivo);
    startTransition(async () => {
      const r = await cancelarConsultaComPagamento(fd);
      if (r.ok) {
        toast.success(
          modo === "estornar"
            ? "Consulta cancelada e pagamento estornado."
            : "Consulta cancelada; valor mantido como crédito do paciente.",
        );
        onOpenChange(false);
        onDone();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar consulta paga</DialogTitle>
          <DialogDescription>
            Esta consulta tem <strong>{formatarMoeda(valorPago)}</strong> já alocados.
            O que fazer com o dinheiro?
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-3 hover:bg-muted/50">
            <input
              type="radio"
              name="modo"
              value="estornar"
              checked={modo === "estornar"}
              onChange={() => setModo("estornar")}
              className="mt-1"
            />
            <div>
              <div className="font-medium">Estornar o pagamento</div>
              <div className="text-xs text-muted-foreground">
                Pagamento marcado como estornado; registre o reembolso ao paciente fora do sistema.
              </div>
            </div>
          </label>
          <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-3 hover:bg-muted/50">
            <input
              type="radio"
              name="modo"
              value="manter_credito"
              checked={modo === "manter_credito"}
              onChange={() => setModo("manter_credito")}
              className="mt-1"
            />
            <div>
              <div className="font-medium">Manter como crédito do paciente</div>
              <div className="text-xs text-muted-foreground">
                O valor fica disponível para alocar em outra consulta.
              </div>
            </div>
          </label>
          <div className="space-y-1.5 pt-2">
            <Label htmlFor="motivo">Motivo (opcional)</Label>
            <input
              id="motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex: paciente desistiu"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Voltar
          </Button>
          <Button onClick={confirmar} disabled={pending}>
            {pending ? "Processando..." : "Confirmar cancelamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
