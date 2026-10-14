"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ClipboardList, Undo2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  atualizarEvolucao,
  removerEvolucao,
  restaurarEvolucao,
} from "@/modules/clinical/server/evolucao-actions";
import { calcularStatusEvolucao } from "@/modules/clinical/domain/status-evolucao";
import { cn } from "@/lib/utils";

type Evolucao = {
  id: string;
  corpo: string;
  atualizado_em: string;
  removido_em: string | null;
  motivo_remocao: string | null;
  autor_id: string | null;
};

export function CardEvolucao({
  evolucao,
  podeEditar,
}: {
  evolucao: Evolucao;
  podeEditar: boolean;
}) {
  const router = useRouter();
  const [corpo, setCorpo] = useState(evolucao.corpo);
  const [atualizadoEm, setAtualizadoEm] = useState(evolucao.atualizado_em);
  const [pending, startTransition] = useTransition();
  const status = calcularStatusEvolucao({
    corpo: evolucao.corpo,
    removido_em: evolucao.removido_em,
  });
  const dirty = corpo !== evolucao.corpo;

  function salvar() {
    const fd = new FormData();
    fd.set("id", evolucao.id);
    fd.set("atualizado_em", atualizadoEm);
    fd.set("corpo", corpo);
    startTransition(async () => {
      const r = await atualizarEvolucao(fd);
      if (r.ok) {
        toast.success("Evolução salva.");
        setAtualizadoEm(r.dados.atualizado_em);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  function remover() {
    const motivo = window.prompt("Motivo da remoção (opcional):") ?? "";
    const fd = new FormData();
    fd.set("id", evolucao.id);
    fd.set("atualizado_em", atualizadoEm);
    if (motivo.trim()) fd.set("motivo", motivo.trim());
    startTransition(async () => {
      const r = await removerEvolucao(fd);
      if (r.ok) {
        toast.success("Evolução removida.");
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  function restaurar() {
    const fd = new FormData();
    fd.set("id", evolucao.id);
    fd.set("atualizado_em", atualizadoEm);
    startTransition(async () => {
      const r = await restaurarEvolucao(fd);
      if (r.ok) {
        toast.success("Evolução restaurada.");
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardList className="size-4 text-muted-foreground" />
          Evolução
          <Badge
            variant="outline"
            className={cn(
              "ml-auto px-2 text-[11px]",
              status === "pendente" &&
                "border-amber-300 bg-amber-50 text-amber-800",
              status === "preenchida" &&
                "border-emerald-300 bg-emerald-50 text-emerald-800",
              status === "removida" &&
                "border-rose-300 bg-rose-50 text-rose-800",
            )}
          >
            {status}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {status === "removida" ? (
          <>
            <p className="whitespace-pre-wrap text-muted-foreground line-through">
              {evolucao.corpo || "— vazio —"}
            </p>
            {evolucao.motivo_remocao ? (
              <p className="text-xs text-rose-700">
                Motivo: {evolucao.motivo_remocao}
              </p>
            ) : null}
            {podeEditar ? (
              <Button
                variant="outline"
                className="w-full"
                onClick={restaurar}
                disabled={pending}
              >
                <Undo2 className="size-4" /> Restaurar
              </Button>
            ) : null}
          </>
        ) : podeEditar ? (
          <>
            <textarea
              rows={10}
              value={corpo}
              onChange={(e) => setCorpo(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
              placeholder="Procedimentos, resposta do paciente, próximo passo."
              maxLength={10000}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {corpo.length} / 10.000
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={remover}
                  disabled={pending}
                >
                  Remover
                </Button>
                <Button
                  size="sm"
                  onClick={salvar}
                  disabled={!dirty || pending}
                >
                  {pending ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <p className="whitespace-pre-wrap">{corpo || "— vazio —"}</p>
        )}
      </CardContent>
    </Card>
  );
}
