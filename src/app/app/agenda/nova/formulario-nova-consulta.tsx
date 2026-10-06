"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { criarConsulta } from "@/modules/scheduling/server/consulta-actions";
import { formatarMoeda } from "@/lib/money";

type Props = {
  pacientes: Array<{ id: string; nome: string; telefone: string }>;
  servicos: Array<{ id: string; nome: string; duracao: number; preco: number }>;
  fisios: Array<{ id: string; nome: string }>;
};

export function FormularioNovaConsulta({ pacientes, servicos, fisios }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const [servicoId, setServicoId] = useState<string>("");
  const [pacienteId, setPacienteId] = useState<string>("");
  const [fisioId, setFisioId] = useState<string>("");
  const [preco, setPreco] = useState<string>("");

  const servicoSelecionado = useMemo(
    () => servicos.find((s) => s.id === servicoId),
    [servicos, servicoId],
  );

  function selecionarServico(id: string) {
    setServicoId(id);
    const s = servicos.find((x) => x.id === id);
    if (s) setPreco(s.preco.toFixed(2));
  }

  function handleSubmit(formData: FormData) {
    setErros({});
    startTransition(async () => {
      const resultado = await criarConsulta(formData);
      if (resultado.ok) {
        toast.success("Consulta marcada.");
        router.push(`/app/agenda/${resultado.dados.id}`);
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
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <input type="hidden" name="paciente_id" value={pacienteId} />
      <input type="hidden" name="servico_id" value={servicoId} />
      {fisioId ? (
        <input type="hidden" name="fisioterapeuta_id" value={fisioId} />
      ) : null}

      <div className="space-y-1.5">
        <Label>Paciente *</Label>
        <Select value={pacienteId} onValueChange={setPacienteId}>
          <SelectTrigger>
            <SelectValue placeholder="Selecione o paciente" />
          </SelectTrigger>
          <SelectContent>
            {pacientes.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.nome} · {p.telefone}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {erros.paciente_id ? (
          <p className="text-sm text-destructive">{erros.paciente_id[0]}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label>Serviço *</Label>
        <Select value={servicoId} onValueChange={selecionarServico}>
          <SelectTrigger>
            <SelectValue placeholder="Selecione o serviço" />
          </SelectTrigger>
          <SelectContent>
            {servicos.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.nome} · {s.duracao} min · {formatarMoeda(s.preco)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {erros.servico_id ? (
          <p className="text-sm text-destructive">{erros.servico_id[0]}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label>Fisioterapeuta (opcional)</Label>
        <Select value={fisioId} onValueChange={setFisioId}>
          <SelectTrigger>
            <SelectValue placeholder="Atribuir depois" />
          </SelectTrigger>
          <SelectContent>
            {fisios.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="inicio_em">Início *</Label>
        <Input id="inicio_em" name="inicio_em" type="datetime-local" required />
        {erros.inicio_em ? (
          <p className="text-sm text-destructive">{erros.inicio_em[0]}</p>
        ) : null}
        {servicoSelecionado ? (
          <p className="text-xs text-muted-foreground">
            Duração do serviço: {servicoSelecionado.duracao} min
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="preco_cobrado">Preço cobrado (R$) *</Label>
        <Input
          id="preco_cobrado"
          name="preco_cobrado"
          type="number"
          step="0.01"
          min="0"
          value={preco}
          onChange={(e) => setPreco(e.target.value)}
          required
        />
        {erros.preco_cobrado ? (
          <p className="text-sm text-destructive">{erros.preco_cobrado[0]}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="observacoes">Observações</Label>
        <textarea
          id="observacoes"
          name="observacoes"
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? "Marcando..." : "Marcar consulta"}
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
