"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";

const MESES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function dataHojeBR(): string {
  const agora = new Date();
  const offset = agora.getTimezoneOffset();
  const local = new Date(agora.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

function somarDias(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const data = new Date(y, m - 1, d);
  data.setDate(data.getDate() + dias);
  return data.toISOString().slice(0, 10);
}

export function NavegacaoDia({
  dataAtual,
  modo = "dia",
  rotuloSemana,
}: {
  dataAtual: string;
  modo?: "dia" | "semana";
  rotuloSemana?: string;
}) {
  const router = useRouter();
  const hoje = dataHojeBR();
  const passo = modo === "semana" ? 7 : 1;

  function ir(iso: string) {
    router.push(`/app/agenda?data=${iso}&modo=${modo === "semana" ? "calendario" : "lista"}`);
  }

  const [ano, mes] = dataAtual.split("-").map(Number);
  const rotulo =
    modo === "semana"
      ? (rotuloSemana ?? `${MESES_PT[(mes ?? 1) - 1]} ${ano}`)
      : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={dataAtual === hoje ? "default" : "outline"}
          onClick={() => ir(hoje)}
        >
          Hoje
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() => ir(somarDias(dataAtual, -passo))}
          aria-label={modo === "semana" ? "Semana anterior" : "Dia anterior"}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() => ir(somarDias(dataAtual, passo))}
          aria-label={modo === "semana" ? "Próxima semana" : "Próximo dia"}
        >
          <ChevronRight className="size-4" />
        </Button>
        {rotulo ? (
          <span className="ml-2 text-lg font-semibold text-foreground">
            {rotulo}
          </span>
        ) : null}
      </div>
      <DatePicker
        value={dataAtual}
        onChange={(iso) => iso && ir(iso)}
        aria-label={modo === "semana" ? "Escolher semana" : "Escolher data"}
        className="w-[180px]"
      />
    </div>
  );
}
