"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Briefcase,
  Loader2,
  User,
  Phone,
  Mail,
  CreditCard,
  Baby,
  MapPin,
  Stethoscope,
  NotebookText,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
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
import {
  buscarCep,
  CepNaoEncontradoError,
  cepCompleto,
  formatarCep,
  normalizarCep,
  type EnderecoCep,
} from "@/lib/cep";
import { cn } from "@/lib/utils";
import type { Paciente } from "@/modules/patients/domain/paciente-types";
import {
  criarPaciente,
  atualizarPaciente,
} from "@/modules/patients/server/paciente-actions";

type FisioOption = { id: string; nome_completo: string };

type Props =
  | { modo: "criar"; fisioterapeutas: FisioOption[] }
  | { modo: "editar"; paciente: Paciente; fisioterapeutas: FisioOption[] };

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

export function FormularioPaciente(props: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const p = props.modo === "editar" ? props.paciente : null;
  const [nome, setNome] = useState(p?.nome_completo ?? "");
  const [dataNascimento, setDataNascimento] = useState(p?.data_nascimento ?? "");
  const hojeIso = new Date().toISOString().slice(0, 10);
  const avatarIniciais = useMemo(() => iniciais(nome || "?"), [nome]);

  const [cep, setCep] = useState(formatarCep(p?.endereco_cep ?? ""));
  const logradouroRef = useRef<HTMLInputElement>(null);
  const bairroRef = useRef<HTMLInputElement>(null);
  const cidadeRef = useRef<HTMLInputElement>(null);
  const ufRef = useRef<HTMLInputElement>(null);
  const numeroRef = useRef<HTMLInputElement>(null);
  const [buscandoCep, setBuscandoCep] = useState(false);

  // Dispara ViaCEP quando CEP fica completo (8 dígitos), com debounce de 350 ms.
  useEffect(() => {
    const digitos = normalizarCep(cep);
    if (digitos.length !== 8) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBuscandoCep(true);
      try {
        const endereco = await buscarCep(digitos, controller.signal);
        aplicarEndereco(endereco);
        numeroRef.current?.focus();
      } catch (e) {
        if (controller.signal.aborted) return;
        if (e instanceof CepNaoEncontradoError) {
          toast.info("CEP não encontrado. Preencha o endereço manualmente.");
        } else {
          console.warn("[cep]", e);
        }
      } finally {
        setBuscandoCep(false);
      }
    }, 350);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [cep]);

  function aplicarEndereco(e: EnderecoCep) {
    if (logradouroRef.current) logradouroRef.current.value = e.logradouro;
    if (bairroRef.current) bairroRef.current.value = e.bairro;
    if (cidadeRef.current) cidadeRef.current.value = e.cidade;
    if (ufRef.current) ufRef.current.value = e.uf;
  }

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
    <form action={handleSubmit} noValidate>
      <FormCard max="lg">
        <FormCardHeader
          icone={User}
          titulo={
            props.modo === "criar" ? "Novo paciente" : `Editar ${p?.nome_completo ?? ""}`
          }
          descricao={
            props.modo === "criar"
              ? "Nome e telefone são obrigatórios. O resto pode ficar para depois."
              : "Mantenha os dados atualizados para contato e repasse."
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
              <input type="hidden" name="id" value={p!.id} />
              <input type="hidden" name="atualizado_em" value={p!.atualizado_em} />
            </>
          )}

          <FormSection
            icone={User}
            titulo="Dados pessoais"
            descricao="Como o paciente é identificado nos registros."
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
                autoComplete="name"
              />
              {erros.nome_completo ? (
                <p className="text-sm text-destructive">{erros.nome_completo[0]}</p>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cpf">CPF</Label>
                <div className="relative">
                  <Input
                    id="cpf"
                    name="cpf"
                    defaultValue={p?.cpf ?? ""}
                    placeholder="000.000.000-00"
                    inputMode="numeric"
                    className="pl-9"
                  />
                  <CreditCard className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.cpf ? (
                  <p className="text-sm text-destructive">{erros.cpf[0]}</p>
                ) : null}
              </div>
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profissao">Profissão</Label>
              <div className="relative">
                <Input
                  id="profissao"
                  name="profissao"
                  defaultValue={p?.profissao ?? ""}
                  placeholder="Ex: estudante, professor, aposentado"
                  maxLength={100}
                  autoComplete="organization-title"
                  className="pl-9"
                />
                <Briefcase className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              </div>
              {erros.profissao ? (
                <p className="text-sm text-destructive">{erros.profissao[0]}</p>
              ) : null}
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Phone}
            titulo="Contato"
            descricao="Usado para lembretes e confirmação de consulta."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="telefone">
                  Telefone <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="telefone"
                    name="telefone"
                    type="tel"
                    defaultValue={p?.telefone ?? ""}
                    placeholder="(11) 98765-4321"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    className="pl-9"
                  />
                  <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.telefone ? (
                  <p className="text-sm text-destructive">{erros.telefone[0]}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    defaultValue={p?.email ?? ""}
                    placeholder="nome@exemplo.com"
                    autoComplete="email"
                    className="pl-9"
                  />
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.email ? (
                  <p className="text-sm text-destructive">{erros.email[0]}</p>
                ) : null}
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Baby}
            titulo="Responsável"
            descricao="Preencha só se o paciente for menor de idade."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nome_responsavel">Nome do responsável</Label>
                <Input
                  id="nome_responsavel"
                  name="nome_responsavel"
                  defaultValue={p?.nome_responsavel ?? ""}
                />
                {erros.nome_responsavel ? (
                  <p className="text-sm text-destructive">{erros.nome_responsavel[0]}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="telefone_responsavel">Telefone do responsável</Label>
                <div className="relative">
                  <Input
                    id="telefone_responsavel"
                    name="telefone_responsavel"
                    type="tel"
                    defaultValue={p?.telefone_responsavel ?? ""}
                    placeholder="(11) 98765-4321"
                    inputMode="tel"
                    className="pl-9"
                  />
                  <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {erros.telefone_responsavel ? (
                  <p className="text-sm text-destructive">{erros.telefone_responsavel[0]}</p>
                ) : null}
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={MapPin}
            titulo="Endereço"
            descricao="Comece pelo CEP — preenchemos o resto para você."
          >
            <div className="space-y-1.5">
              <Label htmlFor="endereco_cep">CEP</Label>
              <div className="relative sm:w-56">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="endereco_cep"
                  name="endereco_cep"
                  value={cep}
                  onChange={(e) => setCep(formatarCep(e.target.value))}
                  placeholder="00000-000"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={9}
                  aria-describedby="cep-dica"
                  className={cn("pl-9", buscandoCep && "pr-9")}
                />
                {buscandoCep ? (
                  <Loader2
                    className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
                    aria-label="Buscando endereço"
                  />
                ) : null}
              </div>
              {erros.endereco_cep?.length ? (
                <p className="text-sm text-destructive">{erros.endereco_cep[0]}</p>
              ) : (
                <FormHint>
                  <span id="cep-dica">
                    {cepCompleto(cep)
                      ? "Preenchemos o endereço quando possível."
                      : "Digite o CEP para autocompletar o endereço."}
                  </span>
                </FormHint>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endereco_logradouro">Logradouro</Label>
              <Input
                id="endereco_logradouro"
                name="endereco_logradouro"
                defaultValue={p?.endereco_logradouro ?? ""}
                ref={logradouroRef}
                autoComplete="address-line1"
              />
              {erros.endereco_logradouro ? (
                <p className="text-sm text-destructive">{erros.endereco_logradouro[0]}</p>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr]">
              <div className="space-y-1.5">
                <Label htmlFor="endereco_numero">Número</Label>
                <Input
                  id="endereco_numero"
                  name="endereco_numero"
                  defaultValue={p?.endereco_numero ?? ""}
                  ref={numeroRef}
                  inputMode="numeric"
                />
                {erros.endereco_numero ? (
                  <p className="text-sm text-destructive">{erros.endereco_numero[0]}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endereco_complemento">Complemento</Label>
                <Input
                  id="endereco_complemento"
                  name="endereco_complemento"
                  defaultValue={p?.endereco_complemento ?? ""}
                  placeholder="Apto, bloco, ponto de referência…"
                />
                {erros.endereco_complemento ? (
                  <p className="text-sm text-destructive">{erros.endereco_complemento[0]}</p>
                ) : null}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endereco_bairro">Bairro</Label>
              <Input
                id="endereco_bairro"
                name="endereco_bairro"
                defaultValue={p?.endereco_bairro ?? ""}
                ref={bairroRef}
              />
              {erros.endereco_bairro ? (
                <p className="text-sm text-destructive">{erros.endereco_bairro[0]}</p>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="endereco_cidade">Cidade</Label>
                <Input
                  id="endereco_cidade"
                  name="endereco_cidade"
                  defaultValue={p?.endereco_cidade ?? ""}
                  ref={cidadeRef}
                />
                {erros.endereco_cidade ? (
                  <p className="text-sm text-destructive">{erros.endereco_cidade[0]}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endereco_uf">UF</Label>
                <Input
                  id="endereco_uf"
                  name="endereco_uf"
                  defaultValue={p?.endereco_uf ?? ""}
                  placeholder="SP"
                  maxLength={2}
                  ref={ufRef}
                  className="uppercase"
                />
                {erros.endereco_uf ? (
                  <p className="text-sm text-destructive">{erros.endereco_uf[0]}</p>
                ) : null}
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Stethoscope}
            titulo="Repasse"
            descricao="O dono do paciente é quem recebe o percentual das consultas desse paciente."
          >
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="fisioterapeuta_dono_id">
                  Dono do paciente{" "}
                  {props.modo === "criar" ? (
                    <span className="text-destructive">*</span>
                  ) : null}
                </Label>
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
              <div className="space-y-1.5">
                <Label htmlFor="percentual_dono">Percentual (%)</Label>
                <Input
                  id="percentual_dono"
                  name="percentual_dono"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  defaultValue={String(p?.percentual_dono ?? 60)}
                  placeholder="60"
                />
                {erros.percentual_dono ? (
                  <p className="text-sm text-destructive">{erros.percentual_dono[0]}</p>
                ) : null}
              </div>
            </div>
            <FormHint>
              Padrão: 60%. Pode ser 50% em caso de indicação.
            </FormHint>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={NotebookText}
            titulo="Observações"
            descricao="Anotações livres sobre o paciente."
          >
            <div className="space-y-1.5">
              <Label htmlFor="observacoes" className="sr-only">
                Observações
              </Label>
              <textarea
                id="observacoes"
                name="observacoes"
                defaultValue={p?.observacoes ?? ""}
                rows={4}
                placeholder="Alergias, histórico, preferências…"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {erros.observacoes ? (
                <p className="text-sm text-destructive">{erros.observacoes[0]}</p>
              ) : null}
            </div>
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
                ? "Cadastrar paciente"
                : "Salvar alterações"}
          </Button>
        </FormActions>
      </FormCard>
    </form>
  );
}
