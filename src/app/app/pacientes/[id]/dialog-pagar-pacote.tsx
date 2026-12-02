"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { registrarPagamento } from "@/modules/billing/server/pagamento-actions";
import { obterCobrancasAbertasDoPacote } from "@/modules/packages/server/pacote-actions";
import { formatarMoeda } from "@/lib/money";

export function DialogPagarPacote({
  open,
  onOpenChange,
  pacoteId,
  pacienteId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pacoteId: string;
  pacienteId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cobrancas, setCobrancas] = useState<
    Array<{ cobranca_id: string; valor_em_aberto: number }>
  >([]);
  const [meio, setMeio] = useState<"pix" | "cartao">("pix");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [observacao, setObservacao] = useState("");

  useEffect(() => {
    if (!open) return;
    obterCobrancasAbertasDoPacote(pacoteId).then(setCobrancas);
  }, [open, pacoteId]);

  const total = cobrancas.reduce((s, c) => s + c.valor_em_aberto, 0);

  function registrar() {
    if (cobrancas.length === 0) {
      toast.info("Pacote já está quitado.");
      onOpenChange(false);
      return;
    }
    const fd = new FormData();
    fd.set(
      "idempotency_key",
      typeof crypto !== "undefined" ? crypto.randomUUID() : "",
    );
    fd.set("paciente_id", pacienteId);
    fd.set("valor_total", total.toFixed(2));
    fd.set("meio", meio);
    fd.set("recebido_em", data);
    if (observacao) fd.set("observacao", observacao);
    fd.set(
      "alocacoes",
      JSON.stringify(
        cobrancas.map((c) => ({
          cobranca_id: c.cobranca_id,
          valor_alocado: c.valor_em_aberto,
        })),
      ),
    );
    startTransition(async () => {
      const r = await registrarPagamento(fd);
      if (r.ok) {
        toast.success("Pacote quitado.");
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
          <DialogTitle>Pagar pacote inteiro</DialogTitle>
          <DialogDescription>
            {cobrancas.length} cobrança(s) em aberto · total{" "}
            <strong>{formatarMoeda(total)}</strong>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Meio</Label>
            <Select value={meio} onValueChange={(v) => setMeio(v as "pix" | "cartao")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">Pix</SelectItem>
                <SelectItem value="cartao">Cartão</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="data">Recebido em</Label>
            <DatePicker id="data" value={data} onChange={setData} max={new Date().toISOString().slice(0, 10)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obs">Observação (opcional)</Label>
            <Input
              id="obs"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
            />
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
            onClick={registrar}
            disabled={pending || cobrancas.length === 0 || total <= 0}
          >
            {pending ? "Registrando..." : `Registrar ${formatarMoeda(total)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
