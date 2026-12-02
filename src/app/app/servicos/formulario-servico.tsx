"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Wrench, Clock, DollarSign } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FormActions,
  FormCard,
  FormCardBody,
  FormCardHeader,
  FormHint,
  FormSection,
  FormSectionDivider,
} from "@/components/shell/form-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatarMoeda } from "@/lib/money";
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
  const [nome, setNome] = useState(s?.nome ?? "");
  const [duracao, setDuracao] = useState(String(s?.duracao_minutos ?? 50));
  const [preco, setPreco] = useState(String(s?.preco ?? 0));

  const precoNumero = useMemo(() => {
    const n = Number(preco);
    return Number.isFinite(n) ? n : 0;
  }, [preco]);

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
    <form action={handleSubmit} noValidate>
      <FormCard max="sm">
        <FormCardHeader
          icone={Wrench}
          titulo={props.modo === "criar" ? "Novo serviço" : "Editar serviço"}
          descricao={
            props.modo === "criar"
              ? "Cadastre um atendimento que será oferecido aos pacientes."
              : "Alterações valem para consultas marcadas a partir de agora."
          }
        />
        <FormCardBody>
          {props.modo === "criar" ? (
            <input type="hidden" name="idempotency_key" value={idempotencyKey} />
          ) : (
            <>
              <input type="hidden" name="id" value={s!.id} />
              <input type="hidden" name="atualizado_em" value={s!.atualizado_em} />
            </>
          )}

          <FormSection
            titulo="Dados do serviço"
            descricao="Nome e descrição aparecem para o paciente ao agendar."
          >
            <div className="space-y-1.5">
              <Label htmlFor="nome">
                Nome <span className="text-destructive">*</span>
              </Label>
              <Input
                id="nome"
                name="nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Pilates clínico"
                required
                autoFocus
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
                placeholder="Opcional. Ex: Sessão individual de 50 min focada em reabilitação."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={DollarSign}
            titulo="Duração e preço"
            descricao="Valores iniciais. Podem ser ajustados na hora de marcar a consulta."
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="duracao_minutos">
                  Duração (min) <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="duracao_minutos"
                    name="duracao_minutos"
                    type="number"
                    step="1"
                    min="1"
                    max="480"
                    value={duracao}
                    onChange={(e) => setDuracao(e.target.value)}
                    required
                    className="pl-9"
                  />
                  <Clock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.duracao_minutos ? (
                  <p className="text-sm text-destructive">{erros.duracao_minutos[0]}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="preco">
                  Preço (R$) <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="preco"
                    name="preco"
                    type="number"
                    step="0.01"
                    min="0"
                    value={preco}
                    onChange={(e) => setPreco(e.target.value)}
                    required
                    className="pl-9"
                  />
                  <DollarSign className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.preco ? (
                  <p className="text-sm text-destructive">{erros.preco[0]}</p>
                ) : null}
              </div>
            </div>
            <FormHint>
              {nome.trim() ? (
                <>
                  Prévia na agenda:{" "}
                  <Badge variant="outline" className="font-normal">
                    {nome.trim()} · {duracao || "?"} min · {formatarMoeda(precoNumero)}
                  </Badge>
                </>
              ) : (
                "Comece pelo nome para ver a prévia."
              )}
            </FormHint>
          </FormSection>
        </FormCardBody>
        <FormActions>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.back()}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending
              ? "Salvando…"
              : props.modo === "criar"
                ? "Criar serviço"
                : "Salvar alterações"}
          </Button>
        </FormActions>
      </FormCard>
    </form>
  );
}
