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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  alocarCredito,
  registrarPagamento,
} from "@/modules/billing/server/pagamento-actions";
import { formatarMoeda } from "@/lib/money";

type Credito = {
  pagamento_id: string;
  valor_total: number;
  valor_disponivel: number;
  meio: "pix" | "cartao";
  recebido_em: string;
};

export function DialogRegistrarPagamento({
  open,
  onOpenChange,
  cobrancaId,
  pacienteId,
  valorEmAberto,
  creditos,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cobrancaId: string;
  pacienteId: string;
  valorEmAberto: number;
  creditos: Credito[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [valor, setValor] = useState(valorEmAberto.toFixed(2));
  const [meio, setMeio] = useState<"pix" | "cartao">("pix");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [observacao, setObservacao] = useState("");
  const [creditoSelecionado, setCreditoSelecionado] = useState<string>("");

  function registrar() {
    const idempKey = typeof crypto !== "undefined" ? crypto.randomUUID() : "";

    if (creditoSelecionado) {
      const credito = creditos.find((c) => c.pagamento_id === creditoSelecionado);
      if (!credito) return;
      const alocar = Math.min(credito.valor_disponivel, valorEmAberto);
      const fd = new FormData();
      fd.set("idempotency_key", idempKey);
      fd.set("pagamento_id", creditoSelecionado);
      fd.set("cobranca_id", cobrancaId);
      fd.set("valor_alocado", alocar.toFixed(2));
      startTransition(async () => {
        const r = await alocarCredito(fd);
        if (r.ok) {
          toast.success("Crédito alocado.");
          onOpenChange(false);
          router.refresh();
        } else {
          toast.error(r.mensagem);
        }
      });
      return;
    }

    const fd = new FormData();
    fd.set("idempotency_key", idempKey);
    fd.set("paciente_id", pacienteId);
    fd.set("valor_total", valor);
    fd.set("meio", meio);
    fd.set("recebido_em", data);
    if (observacao) fd.set("observacao", observacao);
    fd.set(
      "alocacoes",
      JSON.stringify([{ cobranca_id: cobrancaId, valor_alocado: Number(valor) }]),
    );
    startTransition(async () => {
      const r = await registrarPagamento(fd);
      if (r.ok) {
        toast.success("Pagamento registrado.");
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
          <DialogTitle>Registrar pagamento</DialogTitle>
          <DialogDescription>
            Em aberto: <strong>{formatarMoeda(valorEmAberto)}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {creditos.length > 0 ? (
            <div className="space-y-1.5">
              <Label>Usar crédito disponível</Label>
              <Select
                value={creditoSelecionado}
                onValueChange={setCreditoSelecionado}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Novo pagamento (não usar crédito)" />
                </SelectTrigger>
                <SelectContent>
                  {creditos.map((c) => (
                    <SelectItem key={c.pagamento_id} value={c.pagamento_id}>
                      {formatarMoeda(c.valor_disponivel)} (
                      {c.meio === "pix" ? "Pix" : "Cartão"} de{" "}
                      {c.recebido_em.slice(8, 10)}/{c.recebido_em.slice(5, 7)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {!creditoSelecionado ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="valor">Valor (R$)</Label>
                <Input
                  id="valor"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Meio</Label>
                <Select
                  value={meio}
                  onValueChange={(v) => setMeio(v as "pix" | "cartao")}
                >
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
                <Input
                  id="data"
                  type="date"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obs">Observação (opcional)</Label>
                <Input
                  id="obs"
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                />
              </div>
            </>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button onClick={registrar} disabled={pending}>
            {pending
              ? "Registrando..."
              : creditoSelecionado
                ? "Alocar crédito"
                : "Registrar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
