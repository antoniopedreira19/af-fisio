"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";

import { Button } from "@/components/ui/button";

function dataSegundaFeira(iso: string): string {
  const d = new Date(`${iso}T12:00:00-03:00`);
  const diaSemana = d.getDay();
  const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
  const seg = new Date(d);
  seg.setDate(seg.getDate() + offset);
  return seg.toISOString().slice(0, 10);
}

function adicionarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00-03:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function NavegacaoSemana({ semanaAtual }: { semanaAtual: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function navegar(novaSemana: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("semana", novaSemana);
    router.push(`/app/escala?${params.toString()}`);
  }

  const hoje = new Date().toISOString().slice(0, 10);
  const semanaDeHoje = dataSegundaFeira(hoje);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" onClick={() => navegar(adicionarDias(semanaAtual, -7))}>
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        variant={semanaAtual === semanaDeHoje ? "default" : "outline"}
        onClick={() => navegar(semanaDeHoje)}
      >
        Esta semana
      </Button>
      <Button variant="outline" size="icon" onClick={() => navegar(adicionarDias(semanaAtual, 7))}>
        <ChevronRight className="size-4" />
      </Button>
      <div className="relative">
        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="date"
          value={semanaAtual}
          onChange={(e) => navegar(dataSegundaFeira(e.target.value))}
          className="h-9 rounded-md border border-input bg-background pl-9 pr-3 text-sm"
        />
      </div>
    </div>
  );
}
