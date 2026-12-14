"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  CalendarRange,
  CircleDollarSign,
  Hash,
  NotebookText,
  Package,
  Plus,
  User,
  Wand2,
  Wrench,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { DatePicker, DateTimePicker } from "@/components/ui/date-picker";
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
import { criarPacote } from "@/modules/packages/server/pacote-actions";
import { formatarMoeda } from "@/lib/money";
import { formatarTelefone } from "@/lib/telefone";
import {
  DIAS_SEMANA,
  gerarDatasRecorrentes,
  type DiaSemana,
} from "@/modules/packages/domain/gerador-datas";

const ROTULO_DIA: Record<DiaSemana, string> = {
  seg: "Seg",
  ter: "Ter",
  qua: "Qua",
  qui: "Qui",
  sex: "Sex",
  sab: "Sáb",
  dom: "Dom",
};

type Props = {
  pacientes: Array<{ id: string; nome: string; telefone: string }>;
  servicos: Array<{ id: string; nome: string; duracao: number; preco: number }>;
  fisios: Array<{ id: string; nome: string }>;
};

export function FormularioPacote({ pacientes, servicos, fisios }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const [pacienteId, setPacienteId] = useState("");
  const [servicoId, setServicoId] = useState("");
  const [fisioId, setFisioId] = useState("");
  const [quantidade, setQuantidade] = useState<string>("5");
  const [precoPorSessao, setPrecoPorSessao] = useState<string>("");
  const [precoEditadoManualmente, setPrecoEditadoManualmente] = useState(false);
  const [observacao, setObservacao] = useState("");

  const [diasSelecionados, setDiasSelecionados] = useState<DiaSemana[]>([
    "ter",
    "qui",
  ]);
  const [horario, setHorario] = useState("15:00");
  const [dataInicio, setDataInicio] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const [sessoes, setSessoes] = useState<string[]>([]);

  const servicoSel = useMemo(
    () => servicos.find((s) => s.id === servicoId),
    [servicos, servicoId],
  );

  useEffect(() => {
    if (!servicoSel) return;
    if (precoEditadoManualmente) return;
    setPrecoPorSessao(servicoSel.preco.toFixed(2));
  }, [servicoSel, precoEditadoManualmente]);

  const precoNumero = useMemo(() => {
    const n = Number(precoPorSessao.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [precoPorSessao]);

  const total = useMemo(() => {
    const q = Number(quantidade) || 0;
    return q * precoNumero;
  }, [quantidade, precoNumero]);

  function alternarDia(d: DiaSemana) {
    setDiasSelecionados((xs) =>
      xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d],
    );
  }

  function gerar() {
    const q = Math.max(0, Math.min(500, Number(quantidade) || 0));
    const datas = gerarDatasRecorrentes({
      diasSemana: diasSelecionados,
      horario,
      inicio: dataInicio,
      quantidade: q,
    });
    setSessoes(datas);
  }

  function atualizarSessao(idx: number, valor: string) {
    setSessoes((xs) => xs.map((s, i) => (i === idx ? valor : s)));
  }

  function removerSessao(idx: number) {
    setSessoes((xs) => xs.filter((_, i) => i !== idx));
  }

  function adicionarSessao() {
    setSessoes((xs) => [...xs, `${dataInicio}T${horario}`]);
  }

  function handleSubmit() {
    setErros({});
    const fd = new FormData();
    fd.set("idempotency_key", idempotencyKey);
    fd.set("paciente_id", pacienteId);
    fd.set("servico_id", servicoId);
    if (fisioId) fd.set("fisioterapeuta_id", fisioId);
    fd.set("quantidade_total", quantidade);
    fd.set("preco_por_sessao", precoNumero.toFixed(2));
    if (observacao) fd.set("observacao", observacao);
    fd.set(
      "sessoes",
      JSON.stringify(sessoes.map((s) => ({ inicio_local: s }))),
    );

    startTransition(async () => {
      const r = await criarPacote(fd);
      if (r.ok) {
        toast.success(`${sessoes.length} sessões criadas.`);
        router.push(`/app/pacientes/${pacienteId}`);
      } else {
        if (r.detalhes) setErros(r.detalhes);
        toast.error(
          `${r.mensagem}${r.codigo === "erro_interno" ? ` Código: ${r.requestId}.` : ""}`,
        );
      }
    });
  }

  const quantidadeOk =
    sessoes.length > 0 && sessoes.length === Number(quantidade);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
      noValidate
    >
      <FormCard max="md">
        <FormCardHeader
          icone={Package}
          titulo="Novo pacote"
          descricao="Crie um bloco de sessões recorrentes com cobrança única."
        />
        <FormCardBody>
          <FormSection
            icone={User}
            titulo="Dados básicos"
            descricao="Paciente, serviço e quem vai atender."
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>
                  Serviço <span className="text-destructive">*</span>
                </Label>
                <Select value={servicoId} onValueChange={setServicoId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o serviço" />
                  </SelectTrigger>
                  <SelectContent>
                    {servicos.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nome} · {formatarMoeda(s.preco)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="quantidade">
                  Quantidade de sessões <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="quantidade"
                    type="number"
                    min="1"
                    max="500"
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    className="pl-9"
                  />
                  <Hash className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="preco">
                  Preço por sessão <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="preco"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={precoPorSessao}
                    onChange={(e) => {
                      setPrecoEditadoManualmente(true);
                      setPrecoPorSessao(e.target.value);
                    }}
                    placeholder={
                      servicoSel ? servicoSel.preco.toFixed(2) : "0,00"
                    }
                    className="pl-9"
                  />
                  <CircleDollarSign className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {servicoSel && precoEditadoManualmente ? (
                  <p className="text-xs text-muted-foreground">
                    Padrão do serviço: {formatarMoeda(servicoSel.preco)}
                  </p>
                ) : null}
                {erros.preco_por_sessao ? (
                  <p className="text-sm text-destructive">
                    {erros.preco_por_sessao[0]}
                  </p>
                ) : null}
              </div>
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={Wand2}
            titulo="Gerador de datas"
            descricao="Escolha dias da semana e horário; geramos a grade pra você."
          >
            <div className="space-y-1.5">
              <Label>Dias da semana</Label>
              <div className="flex flex-wrap gap-2">
                {DIAS_SEMANA.map((d) => (
                  <button
                    type="button"
                    key={d}
                    onClick={() => alternarDia(d)}
                    className={
                      diasSelecionados.includes(d)
                        ? "rounded-md border border-primary bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary"
                        : "rounded-md border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted/50"
                    }
                  >
                    {ROTULO_DIA[d]}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="horario">Horário</Label>
                <Input
                  id="horario"
                  type="time"
                  value={horario}
                  onChange={(e) => setHorario(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dataInicio">A partir de</Label>
                <DatePicker id="dataInicio" value={dataInicio} onChange={setDataInicio} />
              </div>
            </div>
            <Button type="button" variant="outline" onClick={gerar}>
              <Wand2 className="size-4" /> Gerar datas
            </Button>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={CalendarRange}
            titulo={`Sessões · ${sessoes.length} de ${quantidade || 0}`}
            descricao="Ajuste individualmente ou adicione linhas extras."
          >
            {sessoes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                Nenhuma sessão ainda. Clique em{" "}
                <strong className="text-foreground">Gerar datas</strong> acima.
              </div>
            ) : (
              <ul className="space-y-2">
                {sessoes.map((s, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="w-10 shrink-0 text-xs font-medium text-muted-foreground">
                      #{i + 1}
                    </span>
                    <DateTimePicker
                      value={s}
                      onChange={(v) => atualizarSessao(i, v)}
                      className="flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => removerSessao(i)}
                      aria-label="Remover sessão"
                      className="rounded-md p-1.5 text-rose-700 hover:bg-rose-50 hover:text-rose-900"
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={adicionarSessao}
              >
                <Plus className="size-4" /> Adicionar linha
              </Button>
              {!quantidadeOk && sessoes.length > 0 ? (
                <p className="text-xs text-amber-700">
                  Quantidade informada ({quantidade}) não bate com {sessoes.length} sessões.
                </p>
              ) : null}
            </div>
          </FormSection>

          <FormSectionDivider />

          <FormSection
            icone={NotebookText}
            titulo="Observação"
            descricao="Opcional — pode registrar combinados internos."
          >
            <div className="space-y-1.5">
              <Label htmlFor="observacao" className="sr-only">
                Observação
              </Label>
              <textarea
                id="observacao"
                rows={2}
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder="Ex: desconto negociado por indicação."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </FormSection>

          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                <Wrench className="size-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  {quantidade || 0} sessões × {formatarMoeda(precoNumero)}
                </span>
              </div>
              <div className="text-right">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  Total do pacote
                </div>
                <div className="text-xl font-semibold">{formatarMoeda(total)}</div>
              </div>
            </div>
            {!pacienteId || !servicoId ? (
              <FormHint>
                Complete paciente e serviço para habilitar o cadastro.
              </FormHint>
            ) : !quantidadeOk ? (
              <FormHint>
                Gere ou ajuste as sessões até bater com a quantidade informada.
              </FormHint>
            ) : null}
          </div>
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
          <Button
            type="submit"
            disabled={
              pending ||
              !pacienteId ||
              !servicoId ||
              !quantidadeOk ||
              precoNumero <= 0
            }
            aria-busy={pending}
          >
            {pending ? "Criando…" : "Criar pacote e sessões"}
          </Button>
        </FormActions>
      </FormCard>
    </form>
  );
}
