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
}: {
  dataAtual: string;
  modo?: "semana";
}) {
  const router = useRouter();
  const hoje = dataHojeBR();

  function ir(iso: string) {
    router.push(`/app/agenda?data=${iso}`);
  }

  const [ano, mes] = dataAtual.split("-").map(Number);
  const rotulo = `${MESES_PT[(mes ?? 1) - 1]} ${ano}`;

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
          onClick={() => ir(somarDias(dataAtual, -7))}
          aria-label="Semana anterior"
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() => ir(somarDias(dataAtual, 7))}
          aria-label="Próxima semana"
        >
          <ChevronRight className="size-4" />
        </Button>
        <span className="ml-2 text-lg font-semibold text-foreground">
          {rotulo}
        </span>
      </div>
      <DatePicker
        value={dataAtual}
        onChange={(iso) => iso && ir(iso)}
        aria-label="Escolher semana"
        className="w-[180px]"
      />
    </div>
  );
}
