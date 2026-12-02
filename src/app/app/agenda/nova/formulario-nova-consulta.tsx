"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  CalendarCheck,
  CalendarPlus,
  ClipboardList,
  Clock,
  DollarSign,
  Percent,
  User,
  Users,
  Wrench,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateTimePicker } from "@/components/ui/date-picker";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { criarConsulta } from "@/modules/scheduling/server/consulta-actions";
import { formatarMoeda } from "@/lib/money";
import { formatarTelefone } from "@/lib/telefone";
import { turnoDoHorario, type Turno } from "@/modules/schedule/domain/turno";

type Props = {
  pacientes: Array<{ id: string; nome: string; telefone: string }>;
  servicos: Array<{ id: string; nome: string; duracao: number; preco: number }>;
  fisios: Array<{ id: string; nome: string }>;
  turnosDaSemana: Array<{ fisio_id: string; data: string; turno: Turno }>;
};

function formatarDataHoraLocalBr(v: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  if (!m) return null;
  return `${m[3]}/${m[2]} às ${m[4]}:${m[5]}`;
}

export function FormularioNovaConsulta({
  pacientes,
  servicos,
  fisios,
  turnosDaSemana,
}: Props) {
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
  const [inicioEm, setInicioEm] = useState<string>("");
  const [modalidadeManual, setModalidadeManual] = useState<
    "turno" | "percentual" | null
  >(null);

  const servicoSelecionado = useMemo(
    () => servicos.find((s) => s.id === servicoId),
    [servicos, servicoId],
  );
  const pacienteSelecionado = useMemo(
    () => pacientes.find((p) => p.id === pacienteId),
    [pacientes, pacienteId],
  );
  const fisioSelecionado = useMemo(
    () => fisios.find((f) => f.id === fisioId),
    [fisios, fisioId],
  );

  const modalidadeSugerida = useMemo<"turno" | "percentual" | null>(() => {
    if (!fisioId || !inicioEm) return null;
    const turno = turnoDoHorario(inicioEm);
    if (!turno) return "percentual";
    const dataLocal = inicioEm.slice(0, 10);
    const escalado = turnosDaSemana.some(
      (t) => t.fisio_id === fisioId && t.data === dataLocal && t.turno === turno,
    );
    return escalado ? "turno" : "percentual";
  }, [fisioId, inicioEm, turnosDaSemana]);

  const modalidadeEfetiva = modalidadeManual ?? modalidadeSugerida;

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

  const dataHoraFmt = formatarDataHoraLocalBr(inicioEm);
  const temResumo = Boolean(pacienteSelecionado || servicoSelecionado || dataHoraFmt);

  return (
    <form action={handleSubmit} noValidate>
      <FormCard max="md">
        <FormCardHeader
          icone={CalendarPlus}
          titulo="Nova consulta avulsa"
          descricao="Marque um atendimento único. Para recorrentes, use Pacote."
        />
        <FormCardBody>
          <input type="hidden" name="idempotency_key" value={idempotencyKey} />
          <input type="hidden" name="paciente_id" value={pacienteId} />
          <input type="hidden" name="servico_id" value={servicoId} />
          {fisioId ? (
            <input type="hidden" name="fisioterapeuta_id" value={fisioId} />
          ) : null}

          <FormSection
            icone={User}
            titulo="Paciente e serviço"
            descricao="Quem vai atender e o que será feito."
          >
            <div className="space-y-1.5">
              <Label>
                Paciente <span className="text-destructive">*</span>
              </Label>
              <Select value={pacienteId} onValueChange={setPacienteId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o paciente" />
                </SelectTrigger>
                <SelectContent>
                  {pacientes.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nome} · {formatarTelefone(p.telefone)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {erros.paciente_id ? (
                <p className="text-sm text-destructive">{erros.paciente_id[0]}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>
                Serviço <span className="text-destructive">*</span>
              </Label>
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
              {servicoSelecionado ? (
                <FormHint>
                  Duração: {servicoSelecionado.duracao} min · Preço de tabela:{" "}
                  {formatarMoeda(servicoSelecionado.preco)}
                </FormHint>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Fisioterapeuta</Label>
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
              <FormHint>Opcional — pode atribuir mais tarde na agenda.</FormHint>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Clock}
            titulo="Quando e quanto"
            descricao="Preço é preenchido pelo serviço, mas pode ajustar."
          >
            <div className="space-y-1.5">
              <Label htmlFor="inicio_em">
                Início <span className="text-destructive">*</span>
              </Label>
              <DateTimePicker
                id="inicio_em"
                name="inicio_em"
                value={inicioEm}
                onChange={setInicioEm}
                required
              />
              {erros.inicio_em ? (
                <p className="text-sm text-destructive">{erros.inicio_em[0]}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="preco_cobrado">
                Preço cobrado (R$) <span className="text-destructive">*</span>
              </Label>
              <div className="relative sm:w-56">
                <Input
                  id="preco_cobrado"
                  name="preco_cobrado"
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
              {erros.preco_cobrado ? (
                <p className="text-sm text-destructive">{erros.preco_cobrado[0]}</p>
              ) : null}
            </div>
          </FormSection>

          {fisioId && inicioEm && modalidadeEfetiva ? (
            <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                {modalidadeEfetiva === "turno" ? (
                  <>
                    <CalendarCheck className="size-4 text-emerald-700" />
                    Dentro do turno — pagamento por turno
                  </>
                ) : (
                  <>
                    <Percent className="size-4 text-amber-700" />
                    Fora do turno — pagamento por %
                  </>
                )}
                <Badge variant="outline" className="ml-auto text-xs">
                  {modalidadeManual ? "manual" : "sugerido"}
                </Badge>
              </div>
              <input
                type="hidden"
                name="modalidade_repasse"
                value={modalidadeEfetiva}
              />
              <div className="flex gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setModalidadeManual("turno")}
                  className="text-primary hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                  disabled={modalidadeEfetiva === "turno"}
                >
                  Marcar como turno
                </button>
                <span className="text-muted-foreground">·</span>
                <button
                  type="button"
                  onClick={() => setModalidadeManual("percentual")}
                  className="text-primary hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                  disabled={modalidadeEfetiva === "percentual"}
                >
                  Marcar como %
                </button>
                {modalidadeManual ? (
                  <button
                    type="button"
                    onClick={() => setModalidadeManual(null)}
                    className="text-muted-foreground hover:underline"
                  >
                    Usar sugestão
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <FormSectionDivider />

          <FormSection
            icone={ClipboardList}
            titulo="Observações"
            descricao="Anotações livres sobre a consulta."
          >
            <div className="space-y-1.5">
              <Label htmlFor="observacoes" className="sr-only">
                Observações
              </Label>
              <textarea
                id="observacoes"
                name="observacoes"
                rows={3}
                placeholder="Opcional. Ex: paciente pediu horário mais cedo…"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </FormSection>

          {temResumo ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <CalendarCheck className="size-3.5" /> Prévia
              </div>
              <div className="grid gap-1.5 text-sm">
                {pacienteSelecionado ? (
                  <div className="flex items-center gap-2">
                    <Users className="size-4 text-muted-foreground" />
                    {pacienteSelecionado.nome}
                  </div>
                ) : null}
                {servicoSelecionado ? (
                  <div className="flex items-center gap-2">
                    <Wrench className="size-4 text-muted-foreground" />
                    {servicoSelecionado.nome} · {servicoSelecionado.duracao} min ·{" "}
                    {formatarMoeda(Number(preco) || 0)}
                  </div>
                ) : null}
                {fisioSelecionado ? (
                  <div className="flex items-center gap-2">
                    <User className="size-4 text-muted-foreground" />
                    {fisioSelecionado.nome}
                  </div>
                ) : null}
                {dataHoraFmt ? (
                  <div className="flex items-center gap-2">
                    <Clock className="size-4 text-muted-foreground" />
                    {dataHoraFmt}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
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
            {pending ? "Marcando…" : "Marcar consulta"}
          </Button>
        </FormActions>
      </FormCard>
    </form>
  );
}
