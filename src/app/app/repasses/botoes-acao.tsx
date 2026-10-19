"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { calcularFechamentoDoMesTodosFisios } from "@/modules/payouts/server/fechamento-actions";
import { criarVigenciaConfiguracao } from "@/modules/payouts/server/configuracao-actions";
import type { ConfiguracaoRepasse } from "@/modules/payouts/domain/configuracao-repasse-types";

export function BotoesAcao({
  mes,
  ano,
  configuracoes,
}: {
  mes: number;
  ano: number;
  configuracoes: ConfiguracaoRepasse[];
}) {
  const [pending, startTransition] = useTransition();
  const [dialogOpen, setDialogOpen] = useState(false);

  function calcular() {
    startTransition(async () => {
      const r = await calcularFechamentoDoMesTodosFisios({ mes, ano });
      if (!r.ok) {
        toast.error(r.mensagem);
        return;
      }
      const totais = r.dados.ids.length;
      const falhas = r.dados.erros.length;
      if (falhas === 0) {
        toast.success(`Calculado para ${totais} fisioterapeuta${totais === 1 ? "" : "s"}.`);
      } else {
        toast.warning(`Calculado ${totais}; ${falhas} falha${falhas === 1 ? "" : "s"}.`);
      }
    });
  }

  function salvarConfig(fd: FormData) {
    startTransition(async () => {
      const r = await criarVigenciaConfiguracao(fd);
      if (!r.ok) {
        toast.error(r.mensagem);
        return;
      }
      toast.success("Nova configuração registrada.");
      setDialogOpen(false);
    });
  }

  const atual = configuracoes[0];

  return (
    <>
      <Button type="button" onClick={calcular} disabled={pending}>
        {pending ? "Calculando..." : "Calcular mês"}
      </Button>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogTrigger asChild>
          <Button type="button" variant="outline">
            Nova configuração
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova vigência de configuração</DialogTitle>
            <DialogDescription>
              Cria uma nova vigência de alíquotas e valor de turno. Afeta consultas concluídas a partir da data informada.
              {atual
                ? ` Atual: desde ${atual.vigente_desde} — turno R$ ${Number(atual.valor_turno_default).toFixed(2)}, imposto ${atual.imposto_pct}%, taxa cartão ${atual.taxa_cartao_pct}%.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form action={salvarConfig} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="vigente_desde">Vigente desde</Label>
              <Input
                id="vigente_desde"
                name="vigente_desde"
                type="date"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="valor_turno_default">Valor do turno (R$)</Label>
              <Input
                id="valor_turno_default"
                name="valor_turno_default"
                type="number"
                step="0.01"
                required
                defaultValue={atual?.valor_turno_default ?? 70}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="imposto_pct">Imposto (%)</Label>
                <Input
                  id="imposto_pct"
                  name="imposto_pct"
                  type="number"
                  step="0.01"
                  required
                  defaultValue={atual?.imposto_pct ?? 14.33}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="taxa_cartao_pct">Taxa cartão (%)</Label>
                <Input
                  id="taxa_cartao_pct"
                  name="taxa_cartao_pct"
                  type="number"
                  step="0.01"
                  required
                  defaultValue={atual?.taxa_cartao_pct ?? 7.5}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
