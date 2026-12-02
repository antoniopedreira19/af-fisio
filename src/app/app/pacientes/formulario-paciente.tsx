"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Paciente } from "@/modules/patients/domain/paciente-types";
import {
  criarPaciente,
  atualizarPaciente,
} from "@/modules/patients/server/paciente-actions";

type FisioOption = { id: string; nome_completo: string };

type Props =
  | { modo: "criar"; fisioterapeutas: FisioOption[] }
  | { modo: "editar"; paciente: Paciente; fisioterapeutas: FisioOption[] };

export function FormularioPaciente(props: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const p = props.modo === "editar" ? props.paciente : null;
  const [dataNascimento, setDataNascimento] = useState(p?.data_nascimento ?? "");
  const hojeIso = new Date().toISOString().slice(0, 10);

  function handleSubmit(formData: FormData) {
    setErros({});
    startTransition(async () => {
      const resultado =
        props.modo === "criar"
          ? await criarPaciente(formData)
          : await atualizarPaciente(formData);

      if (resultado.ok) {
        toast.success(
          props.modo === "criar"
            ? "Paciente cadastrado com sucesso."
            : "Paciente atualizado.",
        );
        router.push(`/app/pacientes/${resultado.dados.id}`);
      } else {
        if (resultado.detalhes) setErros(resultado.detalhes);
        toast.error(
          `${resultado.mensagem}${resultado.codigo === "erro_interno" ? ` Código: ${resultado.requestId}.` : ""}`,
        );
      }
    });
  }

  return (
    <form action={handleSubmit} className="space-y-4" noValidate>
      {props.modo === "criar" ? (
        <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      ) : (
        <>
          <input type="hidden" name="id" value={p!.id} />
          <input type="hidden" name="atualizado_em" value={p!.atualizado_em} />
        </>
      )}

      <Campo
        label="Nome completo *"
        name="nome_completo"
        defaultValue={p?.nome_completo}
        erros={erros.nome_completo}
        required
      />
      <Campo
        label="Telefone *"
        name="telefone"
        defaultValue={p?.telefone}
        erros={erros.telefone}
        placeholder="(11) 98765-4321"
        required
      />
      <Campo
        label="E-mail"
        name="email"
        type="email"
        defaultValue={p?.email ?? ""}
        erros={erros.email}
      />
      <Campo
        label="CPF"
        name="cpf"
        defaultValue={p?.cpf ?? ""}
        erros={erros.cpf}
        placeholder="000.000.000-00"
      />
      <div className="space-y-1.5">
        <Label htmlFor="data_nascimento">Data de nascimento</Label>
        <DatePicker
          id="data_nascimento"
          name="data_nascimento"
          value={dataNascimento}
          onChange={setDataNascimento}
          max={hojeIso}
        />
        {erros.data_nascimento?.length ? (
          <p className="text-sm text-destructive">{erros.data_nascimento[0]}</p>
        ) : null}
      </div>

      <fieldset className="rounded-lg border border-border p-4 space-y-3">
        <legend className="px-1 text-sm font-medium">
          Responsável (menores de idade)
        </legend>
        <Campo
          label="Nome do responsável"
          name="nome_responsavel"
          defaultValue={p?.nome_responsavel ?? ""}
          erros={erros.nome_responsavel}
        />
        <Campo
          label="Telefone do responsável"
          name="telefone_responsavel"
          defaultValue={p?.telefone_responsavel ?? ""}
          erros={erros.telefone_responsavel}
        />
      </fieldset>

      <fieldset className="rounded-lg border border-border p-4 space-y-3">
        <legend className="px-1 text-sm font-medium">Endereço</legend>
        <Campo
          label="Logradouro"
          name="endereco_logradouro"
          defaultValue={p?.endereco_logradouro ?? ""}
          erros={erros.endereco_logradouro}
        />
        <div className="grid grid-cols-2 gap-3">
          <Campo
            label="Número"
            name="endereco_numero"
            defaultValue={p?.endereco_numero ?? ""}
            erros={erros.endereco_numero}
          />
          <Campo
            label="Complemento"
            name="endereco_complemento"
            defaultValue={p?.endereco_complemento ?? ""}
            erros={erros.endereco_complemento}
          />
        </div>
        <Campo
          label="Bairro"
          name="endereco_bairro"
          defaultValue={p?.endereco_bairro ?? ""}
          erros={erros.endereco_bairro}
        />
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Campo
              label="Cidade"
              name="endereco_cidade"
              defaultValue={p?.endereco_cidade ?? ""}
              erros={erros.endereco_cidade}
            />
          </div>
          <Campo
            label="UF"
            name="endereco_uf"
            defaultValue={p?.endereco_uf ?? ""}
            erros={erros.endereco_uf}
            placeholder="SP"
          />
        </div>
        <Campo
          label="CEP"
          name="endereco_cep"
          defaultValue={p?.endereco_cep ?? ""}
          erros={erros.endereco_cep}
          placeholder="00000-000"
        />
      </fieldset>

      <fieldset className="rounded-lg border border-border p-4 space-y-3">
        <legend className="px-1 text-sm font-medium">Repasse</legend>
        <div className="space-y-1.5">
          <Label htmlFor="fisioterapeuta_dono_id">Dono do paciente *</Label>
          <select
            id="fisioterapeuta_dono_id"
            name="fisioterapeuta_dono_id"
            defaultValue={p?.fisioterapeuta_dono_id ?? ""}
            required={props.modo === "criar"}
            className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">— sem dono definido —</option>
            {props.fisioterapeutas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome_completo}
              </option>
            ))}
          </select>
          {erros.fisioterapeuta_dono_id?.length ? (
            <p className="text-sm text-destructive">{erros.fisioterapeuta_dono_id[0]}</p>
          ) : null}
        </div>
        <Campo
          label="Percentual do dono (%)"
          name="percentual_dono"
          type="number"
          defaultValue={String(p?.percentual_dono ?? 60)}
          erros={erros.percentual_dono}
          placeholder="60"
        />
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="observacoes">Observações</Label>
        <textarea
          id="observacoes"
          name="observacoes"
          defaultValue={p?.observacoes ?? ""}
          rows={4}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {erros.observacoes ? (
          <p className="text-sm text-destructive">{erros.observacoes[0]}</p>
        ) : null}
      </div>

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending
            ? "Salvando..."
            : props.modo === "criar"
              ? "Cadastrar paciente"
              : "Salvar alterações"}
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
