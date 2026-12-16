"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Filter, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const STATUS_OPCOES = [
  { valor: "agendada", rotulo: "Agendada" },
  { valor: "confirmada", rotulo: "Confirmada" },
  { valor: "concluida", rotulo: "Concluída" },
  { valor: "falta", rotulo: "Falta" },
  { valor: "cancelada", rotulo: "Cancelada" },
] as const;

const PAGAMENTO_OPCOES = [
  { valor: "aberta", rotulo: "Aberta" },
  { valor: "parcial", rotulo: "Parcial" },
  { valor: "quitada", rotulo: "Quitada" },
  { valor: "cancelada", rotulo: "Cancelada" },
] as const;

type Opcao = { id: string; nome: string };

function dataHojeBR(): string {
  const agora = new Date();
  const offset = agora.getTimezoneOffset();
  const local = new Date(agora.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

function somarDias(iso: string, dias: number): string {
  if (!iso) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  const data = new Date(y, m - 1, d);
  data.setDate(data.getDate() + dias);
  return data.toISOString().slice(0, 10);
}

function primeiroDiaDoMes(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

function ultimoDiaDoMes(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  const data = new Date(y, m, 0);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function inicioDaSemanaISO(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const data = new Date(y, m - 1, d);
  const diaSemana = data.getDay();
  const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
  return somarDias(iso, offset);
}

export type FiltrosConsultasProps = {
  valores: {
    de: string;
    ate: string;
    paciente: string;
    status: string[];
    pagamento: string[];
    fisio_id: string;
  };
  fisioterapeutas: Opcao[];
};

export function FiltrosConsultas({ valores, fisioterapeutas }: FiltrosConsultasProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [de, setDe] = useState(valores.de);
  const [ate, setAte] = useState(valores.ate);
  const [paciente, setPaciente] = useState(valores.paciente);
  const [status, setStatus] = useState<string[]>(valores.status);
  const [pagamento, setPagamento] = useState<string[]>(valores.pagamento);
  const [fisioId, setFisioId] = useState(valores.fisio_id);

  const hoje = dataHojeBR();
  const pacienteUltimoAplicado = useRef(valores.paciente);

  const quickRangeAtivo = useMemo(() => {
    if (de === hoje && ate === hoje) return "hoje";
    const semIni = inicioDaSemanaISO(hoje);
    const semFim = somarDias(semIni, 6);
    if (de === semIni && ate === semFim) return "semana";
    const mesIni = primeiroDiaDoMes(hoje);
    const mesFim = ultimoDiaDoMes(hoje);
    if (de === mesIni && ate === mesFim) return "mes";
    if (!de && !ate) return "tudo";
    return "";
  }, [de, ate, hoje]);

  function aplicar(overrides?: Partial<typeof valores>) {
    const final = {
      de: overrides?.de ?? de,
      ate: overrides?.ate ?? ate,
      paciente: overrides?.paciente ?? paciente,
      status: overrides?.status ?? status,
      pagamento: overrides?.pagamento ?? pagamento,
      fisio_id: overrides?.fisio_id ?? fisioId,
    };
    const p = new URLSearchParams(searchParams.toString());
    p.delete("pagina");
    const setOrDel = (chave: string, v: string) => {
      if (v) p.set(chave, v);
      else p.delete(chave);
    };
    setOrDel("de", final.de);
    setOrDel("ate", final.ate);
    setOrDel("paciente", final.paciente);
    setOrDel("fisio_id", final.fisio_id);
    p.delete("status");
    for (const s of final.status) p.append("status", s);
    p.delete("pagamento");
    for (const g of final.pagamento) p.append("pagamento", g);
    pacienteUltimoAplicado.current = final.paciente;
    router.replace(`${pathname}?${p.toString()}`);
  }

  const aplicarRef = useRef(aplicar);
  aplicarRef.current = aplicar;
  useEffect(() => {
    if (paciente === pacienteUltimoAplicado.current) return;
    const timer = setTimeout(() => {
      aplicarRef.current({ paciente });
    }, 300);
    return () => clearTimeout(timer);
  }, [paciente]);

  function limpar() {
    setDe("");
    setAte("");
    setPaciente("");
    setStatus([]);
    setPagamento([]);
    setFisioId("");
    router.replace(pathname);
  }

  function aplicarRange(tipo: "hoje" | "semana" | "mes" | "tudo") {
    if (tipo === "hoje") {
      setDe(hoje);
      setAte(hoje);
      aplicar({ de: hoje, ate: hoje });
    } else if (tipo === "semana") {
      const ini = inicioDaSemanaISO(hoje);
      const fim = somarDias(ini, 6);
      setDe(ini);
      setAte(fim);
      aplicar({ de: ini, ate: fim });
    } else if (tipo === "mes") {
      const ini = primeiroDiaDoMes(hoje);
      const fim = ultimoDiaDoMes(hoje);
      setDe(ini);
      setAte(fim);
      aplicar({ de: ini, ate: fim });
    } else {
      setDe("");
      setAte("");
      aplicar({ de: "", ate: "" });
    }
  }

  function toggleItem(lista: string[], valor: string): string[] {
    return lista.includes(valor)
      ? lista.filter((x) => x !== valor)
      : [...lista, valor];
  }

  const totalAtivos =
    (de ? 1 : 0) +
    (ate ? 1 : 0) +
    (paciente ? 1 : 0) +
    (fisioId ? 1 : 0) +
    (status.length > 0 ? 1 : 0) +
    (pagamento.length > 0 ? 1 : 0);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <ChipRange
          ativo={quickRangeAtivo === "hoje"}
          onClick={() => aplicarRange("hoje")}
        >
          Hoje
        </ChipRange>
        <ChipRange
          ativo={quickRangeAtivo === "semana"}
          onClick={() => aplicarRange("semana")}
        >
          Esta semana
        </ChipRange>
        <ChipRange
          ativo={quickRangeAtivo === "mes"}
          onClick={() => aplicarRange("mes")}
        >
          Este mês
        </ChipRange>
        <ChipRange
          ativo={quickRangeAtivo === "tudo"}
          onClick={() => aplicarRange("tudo")}
        >
          Tudo
        </ChipRange>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="space-y-1.5">
          <Label htmlFor="f-de">De</Label>
          <DatePicker
            id="f-de"
            value={de}
            onChange={(v) => {
              setDe(v);
              aplicar({ de: v });
            }}
            max={ate || undefined}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-ate">Até</Label>
          <DatePicker
            id="f-ate"
            value={ate}
            onChange={(v) => {
              setAte(v);
              aplicar({ ate: v });
            }}
            min={de || undefined}
          />
        </div>
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="f-paciente">Paciente</Label>
          <Input
            id="f-paciente"
            type="text"
            value={paciente}
            onChange={(e) => setPaciente(e.target.value)}
            placeholder="Nome parcial"
          />
        </div>
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="f-fisio">Fisioterapeuta</Label>
          <Select
            value={fisioId || "todos"}
            onValueChange={(v) => {
              const novo = v === "todos" ? "" : v;
              setFisioId(novo);
              aplicar({ fisio_id: novo });
            }}
          >
            <SelectTrigger id="f-fisio">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              {fisioterapeutas.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FiltroMultiplo
          rotulo="Status"
          opcoes={STATUS_OPCOES as unknown as Array<{ valor: string; rotulo: string }>}
          selecionados={status}
          onToggle={(v) => {
            const novo = toggleItem(status, v);
            setStatus(novo);
            aplicar({ status: novo });
          }}
          onLimpar={() => {
            setStatus([]);
            aplicar({ status: [] });
          }}
        />
        <FiltroMultiplo
          rotulo="Pagamento"
          opcoes={PAGAMENTO_OPCOES as unknown as Array<{ valor: string; rotulo: string }>}
          selecionados={pagamento}
          onToggle={(v) => {
            const novo = toggleItem(pagamento, v);
            setPagamento(novo);
            aplicar({ pagamento: novo });
          }}
          onLimpar={() => {
            setPagamento([]);
            aplicar({ pagamento: [] });
          }}
        />

        {totalAtivos > 0 ? (
          <div className="ml-auto">
            <Button size="sm" variant="outline" onClick={limpar}>
              <X className="size-3.5" /> Limpar
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ChipRange({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-8 rounded-full border px-3 text-xs font-medium transition-colors",
        ativo
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function FiltroMultiplo({
  rotulo,
  opcoes,
  selecionados,
  onToggle,
  onLimpar,
}: {
  rotulo: string;
  opcoes: Array<{ valor: string; rotulo: string }>;
  selecionados: string[];
  onToggle: (valor: string) => void;
  onLimpar: () => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-1.5">
          <Filter className="size-3.5" />
          {rotulo}
          {selecionados.length > 0 ? (
            <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
              {selecionados.length}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-2">
        <div className="space-y-1">
          {opcoes.map((o) => {
            const marcado = selecionados.includes(o.valor);
            return (
              <button
                key={o.valor}
                type="button"
                onClick={() => onToggle(o.valor)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                  marcado && "bg-primary/5",
                )}
              >
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded border",
                    marcado
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border",
                  )}
                >
                  {marcado ? "✓" : ""}
                </span>
                {o.rotulo}
              </button>
            );
          })}
          {selecionados.length > 0 ? (
            <button
              type="button"
              onClick={onLimpar}
              className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted"
            >
              Limpar seleção
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
