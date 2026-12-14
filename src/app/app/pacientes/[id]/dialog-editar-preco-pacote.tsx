"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CircleDollarSign } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { editarPrecoPacote } from "@/modules/packages/server/pacote-actions";
import { formatarMoeda } from "@/lib/money";

export function DialogEditarPrecoPacote({
  open,
  onOpenChange,
  pacoteId,
  precoAtual,
  quantidadeTotal,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pacoteId: string;
  precoAtual: number;
  quantidadeTotal: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [valor, setValor] = useState<string>(precoAtual.toFixed(2));

  useEffect(() => {
    if (open) setValor(precoAtual.toFixed(2));
  }, [open, precoAtual]);

  const precoNumero = (() => {
    const n = Number(valor.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : 0;
  })();
  const novoTotal = precoNumero * quantidadeTotal;

  function salvar() {
    const fd = new FormData();
    fd.set("pacote_id", pacoteId);
    fd.set("preco_por_sessao", precoNumero.toFixed(2));

    startTransition(async () => {
      const r = await editarPrecoPacote(fd);
      if (r.ok) {
        toast.success("Preço do pacote atualizado.");
        onOpenChange(false);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar preço do pacote</DialogTitle>
          <DialogDescription>
            Novo preço vale para todas as {quantidadeTotal} sessões do pacote.
            Sessões com pagamento alocado bloqueiam a edição — estorne antes.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="preco">Preço por sessão</Label>
            <div className="relative">
              <Input
                id="preco"
                type="number"
                step="0.01"
                min="0.01"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="pl-9"
                autoFocus
              />
              <CircleDollarSign className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>
          <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Preço atual</span>
              <span className="tabular-nums">{formatarMoeda(precoAtual)}</span>
            </div>
            <div className="mt-1 flex justify-between font-medium">
              <span>Novo total ({quantidadeTotal} sessões)</span>
              <span className="tabular-nums">{formatarMoeda(novoTotal)}</span>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button
            onClick={salvar}
            disabled={
              pending || precoNumero <= 0 || precoNumero === precoAtual
            }
          >
            {pending ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
