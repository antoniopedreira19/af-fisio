"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Servico } from "@/modules/services/domain/servico-types";
import {
  atualizarServico,
  criarServico,
} from "@/modules/services/server/servico-actions";

type Props = { modo: "criar" } | { modo: "editar"; servico: Servico };

export function FormularioServico(props: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const s = props.modo === "editar" ? props.servico : null;

  function handleSubmit(formData: FormData) {
    setErros({});
    startTransition(async () => {
      const resultado =
        props.modo === "criar"
          ? await criarServico(formData)
          : await atualizarServico(formData);
      if (resultado.ok) {
        toast.success(
          props.modo === "criar" ? "Serviço criado." : "Serviço atualizado.",
        );
        router.push(`/app/servicos/${resultado.dados.id}`);
      } else {
        if (resultado.detalhes) setErros(resultado.detalhes);
        toast.error(resultado.mensagem);
      }
    });
  }

  return (
    <form action={handleSubmit} className="space-y-4" noValidate>
      {props.modo === "criar" ? (
        <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      ) : (
        <>
          <input type="hidden" name="id" value={s!.id} />
          <input type="hidden" name="atualizado_em" value={s!.atualizado_em} />
        </>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="nome">Nome *</Label>
        <Input
          id="nome"
          name="nome"
          defaultValue={s?.nome ?? ""}
          placeholder="Pilates clínico"
          required
        />
        {erros.nome ? (
          <p className="text-sm text-destructive">{erros.nome[0]}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="descricao">Descrição</Label>
        <textarea
          id="descricao"
          name="descricao"
          defaultValue={s?.descricao ?? ""}
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="duracao_minutos">Duração (min) *</Label>
          <Input
            id="duracao_minutos"
            name="duracao_minutos"
            type="number"
            step="1"
            min="1"
            max="480"
            defaultValue={s?.duracao_minutos ?? 50}
            required
          />
          {erros.duracao_minutos ? (
            <p className="text-sm text-destructive">{erros.duracao_minutos[0]}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="preco">Preço (R$) *</Label>
          <Input
            id="preco"
            name="preco"
            type="number"
            step="0.01"
            min="0"
            defaultValue={s?.preco ?? 0}
            required
          />
          {erros.preco ? (
            <p className="text-sm text-destructive">{erros.preco[0]}</p>
          ) : null}
        </div>
      </div>

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? "Salvando..." : props.modo === "criar" ? "Criar serviço" : "Salvar alterações"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={pending}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
