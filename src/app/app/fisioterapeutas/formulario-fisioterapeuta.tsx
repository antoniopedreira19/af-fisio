"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Stethoscope,
  User,
  Mail,
  Phone,
  KeyRound,
  Coins,
  Percent,
} from "lucide-react";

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
import type { Fisioterapeuta } from "@/modules/therapists/domain/fisioterapeuta-types";
import {
  atualizarFisioterapeuta,
  criarFisioterapeuta,
} from "@/modules/therapists/server/fisioterapeuta-actions";

type Props =
  | { modo: "criar" }
  | { modo: "editar"; fisioterapeuta: Fisioterapeuta };

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

export function FormularioFisioterapeuta(props: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const f = props.modo === "editar" ? props.fisioterapeuta : null;
  const [nome, setNome] = useState(f?.nome_completo ?? "");

  const avatarIniciais = useMemo(() => iniciais(nome || "?"), [nome]);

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
    <form action={handleSubmit} noValidate>
      <FormCard max="md">
        <FormCardHeader
          icone={Stethoscope}
          titulo={
            props.modo === "criar"
              ? "Novo fisioterapeuta"
              : `Editar ${f?.nome_completo ?? ""}`
          }
          descricao={
            props.modo === "criar"
              ? "Cadastre um profissional da clínica."
              : "Alterações em valores valem para novos turnos e consultas."
          }
          acoes={
            <div className="hidden size-11 items-center justify-center rounded-xl bg-primary/10 text-sm font-semibold text-primary sm:flex">
              {avatarIniciais}
            </div>
          }
        />
        <FormCardBody>
          {props.modo === "criar" ? (
            <input type="hidden" name="idempotency_key" value={idempotencyKey} />
          ) : (
            <>
              <input type="hidden" name="id" value={f!.id} />
              <input type="hidden" name="atualizado_em" value={f!.atualizado_em} />
            </>
          )}

          <FormSection
            icone={User}
            titulo="Identificação"
            descricao="Nome como vai aparecer na agenda e no repasse."
          >
            <div className="space-y-1.5">
              <Label htmlFor="nome_completo">
                Nome completo <span className="text-destructive">*</span>
              </Label>
              <Input
                id="nome_completo"
                name="nome_completo"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                autoFocus
              />
              {erros.nome_completo ? (
                <p className="text-sm text-destructive">{erros.nome_completo[0]}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="registro_profissional">Registro CREFITO</Label>
              <Input
                id="registro_profissional"
                name="registro_profissional"
                defaultValue={f?.registro_profissional ?? ""}
                placeholder="Ex: 12345-F"
              />
              {erros.registro_profissional ? (
                <p className="text-sm text-destructive">{erros.registro_profissional[0]}</p>
              ) : null}
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Mail}
            titulo="Contato"
            descricao="Opcional — usamos só para comunicação interna."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    defaultValue={f?.email ?? ""}
                    placeholder="nome@exemplo.com"
                    className="pl-9"
                    autoComplete="email"
                  />
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.email ? (
                  <p className="text-sm text-destructive">{erros.email[0]}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="telefone">Telefone</Label>
                <div className="relative">
                  <Input
                    id="telefone"
                    name="telefone"
                    type="tel"
                    defaultValue={f?.telefone ?? ""}
                    placeholder="(11) 98765-4321"
                    inputMode="tel"
                    autoComplete="tel"
                    className="pl-9"
                  />
                  <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.telefone ? (
                  <p className="text-sm text-destructive">{erros.telefone[0]}</p>
                ) : null}
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={KeyRound}
            titulo="Acesso ao sistema"
            descricao="Necessário só se este fisio for usar o sistema para ver a própria agenda."
          >
            <div className="space-y-1.5">
              <Label htmlFor="user_id">ID do usuário (opcional)</Label>
              <Input
                id="user_id"
                name="user_id"
                defaultValue={f?.user_id ?? ""}
                placeholder="UUID do Supabase Auth"
                className="font-mono text-xs"
              />
              {erros.user_id ? (
                <p className="text-sm text-destructive">{erros.user_id[0]}</p>
              ) : null}
              <FormHint>
                Deixe em branco se o fisio não vai acessar o sistema.
              </FormHint>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Coins}
            titulo="Repasse"
            descricao="Define quanto o fisio recebe. Vale para turnos e consultas criados a partir de agora."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="valor_turno">
                  Valor por turno (R$) <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="valor_turno"
                    name="valor_turno"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={f?.valor_turno?.toString() ?? "70.00"}
                    required
                    className="pl-9"
                  />
                  <Coins className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.valor_turno ? (
                  <p className="text-sm text-destructive">{erros.valor_turno[0]}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="percentual_consulta">
                  % por consulta <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="percentual_consulta"
                    name="percentual_consulta"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    defaultValue={f?.percentual_consulta?.toString() ?? "0"}
                    required
                    className="pl-9"
                  />
                  <Percent className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.percentual_consulta ? (
                  <p className="text-sm text-destructive">{erros.percentual_consulta[0]}</p>
                ) : null}
              </div>
            </div>
            <FormHint>
              Turnos e consultas antigos mantêm os valores do momento em que
              foram criados.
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
                ? "Cadastrar fisioterapeuta"
                : "Salvar alterações"}
          </Button>
        </FormActions>
      </FormCard>
    </form>
  );
}
