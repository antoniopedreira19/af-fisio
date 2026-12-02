"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DatePicker, DateTimePicker } from "@/components/ui/date-picker";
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
  const total = useMemo(() => {
    const q = Number(quantidade) || 0;
    const p = servicoSel?.preco ?? 0;
    return q * p;
  }, [quantidade, servicoSel]);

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
      className="space-y-5"
      noValidate
    >
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Dados básicos
        </h3>
        <div className="space-y-1.5">
          <Label>Paciente *</Label>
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
          <Label>Serviço *</Label>
          <Select value={servicoId} onValueChange={setServicoId}>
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
          <Label htmlFor="quantidade">Quantidade de sessões *</Label>
          <Input
            id="quantidade"
            type="number"
            min="1"
            max="500"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
          />
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Gerador de datas
        </h3>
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
                    ? "rounded-md border border-primary bg-primary/10 px-3 py-1 text-sm font-medium text-primary"
                    : "rounded-md border border-border bg-card px-3 py-1 text-sm text-muted-foreground hover:bg-muted/50"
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
          Gerar datas
        </Button>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Sessões ({sessoes.length} / {quantidade})
          </h3>
          <Button type="button" size="sm" variant="ghost" onClick={adicionarSessao}>
            <Plus className="size-4" /> Adicionar linha
          </Button>
        </div>
        {sessoes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Clique em &quot;Gerar datas&quot; ou &quot;Adicionar linha&quot;.
          </p>
        ) : (
          <ul className="space-y-2">
            {sessoes.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-xs text-muted-foreground">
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
                  className="text-rose-700 hover:text-rose-900"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {!quantidadeOk && sessoes.length > 0 ? (
          <p className="text-sm text-amber-700">
            A quantidade informada ({quantidade}) não bate com o número de
            sessões ({sessoes.length}).
          </p>
        ) : null}
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Observação (opcional)
        </h3>
        <textarea
          rows={2}
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span className="text-muted-foreground">
            {quantidade} sessões × {formatarMoeda(servicoSel?.preco ?? 0)}
          </span>
          <span className="text-lg font-semibold">{formatarMoeda(total)}</span>
        </div>
      </section>

      <div className="flex gap-2 pt-2">
        <Button
          type="submit"
          disabled={pending || !pacienteId || !servicoId || !quantidadeOk}
          aria-busy={pending}
        >
          {pending ? "Criando..." : "Criar pacote e sessões"}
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
