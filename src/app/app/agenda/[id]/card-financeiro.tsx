"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CircleDollarSign, Undo2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { estornarPagamento } from "@/modules/billing/server/pagamento-actions";
import { formatarMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

import { DialogRegistrarPagamento } from "./dialog-registrar-pagamento";

type Pagamento = {
  id: string;
  valor_total: number;
  valor_alocado: number;
  meio: "pix" | "cartao";
  recebido_em: string;
  status: "ativo" | "estornado";
};

type Credito = {
  pagamento_id: string;
  valor_total: number;
  valor_disponivel: number;
  meio: "pix" | "cartao";
  recebido_em: string;
};

const CORES_STATUS: Record<string, string> = {
  aberta: "bg-slate-100 text-slate-700 border-slate-200",
  parcial: "bg-amber-100 text-amber-800 border-amber-200",
  quitada: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelada: "bg-rose-100 text-rose-800 border-rose-200",
};

export function CardFinanceiro({
  cobrancaId,
  pacienteId,
  valor,
  valorAlocado,
  status,
  pagamentos,
  creditos,
  podeGerenciar,
  podeEstornar,
}: {
  cobrancaId: string;
  pacienteId: string;
  valor: number;
  valorAlocado: number;
  status: "aberta" | "parcial" | "quitada" | "cancelada";
  pagamentos: Pagamento[];
  creditos: Credito[];
  podeGerenciar: boolean;
  podeEstornar: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const emAberto = valor - valorAlocado;

  function handleEstornar(pagamentoId: string) {
    if (
      !confirm(
        "Confirmar estorno deste pagamento? Essa ação não pode ser desfeita.",
      )
    )
      return;
    const fd = new FormData();
    fd.set(
      "idempotency_key",
      typeof crypto !== "undefined" ? crypto.randomUUID() : "",
    );
    fd.set("pagamento_id", pagamentoId);
    startTransition(async () => {
      const r = await estornarPagamento(fd);
      if (r.ok) toast.success("Pagamento estornado.");
      else toast.error(r.mensagem);
    });
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CircleDollarSign className="size-4 text-muted-foreground" />
            Financeiro
          </CardTitle>
          <CardDescription>
            Cobrança{" "}
            <Badge
              variant="outline"
              className={cn("ml-1 px-2 text-[11px] capitalize", CORES_STATUS[status])}
            >
              {status}
            </Badge>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Valor</span>
            <span className="tabular-nums">{formatarMoeda(valor)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Pago</span>
            <span className="tabular-nums">{formatarMoeda(valorAlocado)}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span>Em aberto</span>
            <span className="tabular-nums">{formatarMoeda(emAberto)}</span>
          </div>

          {pagamentos.length > 0 ? (
            <div className="space-y-1 border-t border-border pt-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Pagamentos
              </div>
              {pagamentos.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-xs"
                >
                  <div
                    className={cn(p.status === "estornado" && "line-through opacity-60")}
                  >
                    {p.meio === "pix" ? "Pix" : "Cartão"} ·{" "}
                    {p.recebido_em.slice(8, 10)}/{p.recebido_em.slice(5, 7)} ·{" "}
                    {formatarMoeda(p.valor_alocado)}
                  </div>
                  {podeEstornar && p.status === "ativo" ? (
                    <button
                      aria-label="Estornar"
                      onClick={() => handleEstornar(p.id)}
                      className="text-rose-700 hover:underline disabled:opacity-50"
                      disabled={pending}
                    >
                      <Undo2 className="size-3" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {podeGerenciar && status !== "quitada" && status !== "cancelada" ? (
            <Button
              className="w-full"
              onClick={() => setDialogOpen(true)}
              disabled={pending}
            >
              Registrar pagamento
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <DialogRegistrarPagamento
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        cobrancaId={cobrancaId}
        pacienteId={pacienteId}
        valorEmAberto={emAberto}
        creditos={creditos}
      />
    </>
  );
}
