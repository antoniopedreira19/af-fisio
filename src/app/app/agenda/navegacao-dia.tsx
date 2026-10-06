"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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

export function NavegacaoDia({ dataAtual }: { dataAtual: string }) {
  const router = useRouter();
  const hoje = dataHojeBR();

  function ir(iso: string) {
    router.push(`/app/agenda?data=${iso}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        onClick={() => ir(somarDias(dataAtual, -1))}
        aria-label="Dia anterior"
      >
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        variant={dataAtual === hoje ? "default" : "outline"}
        onClick={() => ir(hoje)}
      >
        Hoje
      </Button>
      <Button
        variant="outline"
        size="icon"
        onClick={() => ir(somarDias(dataAtual, 1))}
        aria-label="Próximo dia"
      >
        <ChevronRight className="size-4" />
      </Button>
      <div className="relative">
        <CalendarIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="date"
          value={dataAtual}
          onChange={(e) => e.target.value && ir(e.target.value)}
          className="pl-9"
        />
      </div>
    </div>
  );
}
