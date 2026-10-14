"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { atualizarProntuario } from "@/modules/clinical/server/prontuario-actions";

export function EditorProntuario({
  prontuarioId,
  corpoInicial,
  atualizadoEmInicial,
  podeEditar,
}: {
  prontuarioId: string;
  pacienteId: string;
  corpoInicial: string;
  atualizadoEmInicial: string;
  podeEditar: boolean;
}) {
  const [corpo, setCorpo] = useState(corpoInicial);
  const [atualizadoEm, setAtualizadoEm] = useState(atualizadoEmInicial);
  const [pending, startTransition] = useTransition();
  const dirty = corpo !== corpoInicial;

  function salvar() {
    const fd = new FormData();
    fd.set("id", prontuarioId);
    fd.set("atualizado_em", atualizadoEm);
    fd.set("corpo", corpo);
    startTransition(async () => {
      const r = await atualizarProntuario(fd);
      if (r.ok) {
        toast.success("Prontuário salvo.");
        setAtualizadoEm(r.dados.atualizado_em);
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  if (!podeEditar) {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Avaliação / plano
        </h3>
        <pre className="whitespace-pre-wrap text-sm">{corpo || "— vazio —"}</pre>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Avaliação / plano
      </h3>
      <textarea
        rows={20}
        value={corpo}
        onChange={(e) => setCorpo(e.target.value)}
        className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        placeholder="Avaliação inicial, histórico, plano de tratamento. Suporta Markdown."
        maxLength={50000}
      />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{corpo.length} / 50.000 caracteres</span>
        <Button onClick={salvar} disabled={!dirty || pending} size="sm">
          {pending ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </div>
  );
}
