"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Fisioterapeuta } from "@/modules/therapists/domain/fisioterapeuta-types";
import {
  atualizarFisioterapeuta,
  criarFisioterapeuta,
} from "@/modules/therapists/server/fisioterapeuta-actions";

type Props =
  | { modo: "criar" }
  | { modo: "editar"; fisioterapeuta: Fisioterapeuta };

export function FormularioFisioterapeuta(props: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const f = props.modo === "editar" ? props.fisioterapeuta : null;

  function handleSubmit(formData: FormData) {
    setErros({});
    startTransition(async () => {
      const resultado =
        props.modo === "criar"
          ? await criarFisioterapeuta(formData)
          : await atualizarFisioterapeuta(formData);
      if (resultado.ok) {
        toast.success(
          props.modo === "criar"
            ? "Fisioterapeuta cadastrado."
            : "Fisioterapeuta atualizado.",
        );
        router.push(`/app/fisioterapeutas/${resultado.dados.id}`);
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
          <input type="hidden" name="id" value={f!.id} />
          <input type="hidden" name="atualizado_em" value={f!.atualizado_em} />
        </>
      )}

      <Campo
        label="Nome completo *"
        name="nome_completo"
        defaultValue={f?.nome_completo}
        erros={erros.nome_completo}
        required
      />
      <Campo
        label="Registro profissional (CREFITO)"
        name="registro_profissional"
        defaultValue={f?.registro_profissional ?? ""}
        erros={erros.registro_profissional}
      />
      <Campo
        label="E-mail"
        name="email"
        type="email"
        defaultValue={f?.email ?? ""}
        erros={erros.email}
      />
      <Campo
        label="Telefone"
        name="telefone"
        defaultValue={f?.telefone ?? ""}
        erros={erros.telefone}
        placeholder="(11) 98765-4321"
      />
      <Campo
        label="ID do usuário do sistema (opcional)"
        name="user_id"
        defaultValue={f?.user_id ?? ""}
        erros={erros.user_id}
        placeholder="UUID do usuário no Supabase Auth"
      />
      <p className="text-xs text-muted-foreground">
        O ID do usuário é necessário apenas se este fisioterapeuta vai usar o
        sistema para ver a própria agenda. Caso contrário, deixe em branco.
      </p>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/30 p-4">
        <Campo
          label="Valor por turno (R$) *"
          name="valor_turno"
          type="number"
          defaultValue={f?.valor_turno?.toString() ?? "70.00"}
          erros={erros.valor_turno}
          required
        />
        <Campo
          label="% por consulta percentual *"
          name="percentual_consulta"
          type="number"
          defaultValue={f?.percentual_consulta?.toString() ?? "0"}
          erros={erros.percentual_consulta}
          required
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Valores novos valem para turnos e consultas criados a partir de agora.
        Turnos e consultas antigos mantêm os valores do momento em que foram
        criados.
      </p>

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? "Salvando..." : props.modo === "criar" ? "Cadastrar" : "Salvar"}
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

function Campo({
  label,
  name,
  type = "text",
  defaultValue,
  erros,
  placeholder,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  erros?: string[];
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
      />
      {erros?.length ? (
        <p className="text-sm text-destructive">{erros[0]}</p>
      ) : null}
    </div>
  );
}
