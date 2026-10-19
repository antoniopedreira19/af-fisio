"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

const MESES = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

export function SeletorMes({ mes, ano }: { mes: number; ano: number }) {
  const router = useRouter();
  const [mesSel, setMesSel] = useState(mes);
  const [anoSel, setAnoSel] = useState(ano);

  function ir() {
    router.push(`/app/repasses?mes=${mesSel}&ano=${anoSel}`);
  }

  const anoAtual = new Date().getFullYear();
  const anos: number[] = [];
  for (let a = 2024; a <= anoAtual + 1; a += 1) anos.push(a);

  return (
    <div className="flex items-end gap-2">
      <div className="space-y-1.5">
        <label htmlFor="mes" className="text-sm text-muted-foreground">Mês</label>
        <select
          id="mes"
          value={mesSel}
          onChange={(e) => setMesSel(Number(e.target.value))}
          className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {MESES.map((nome, i) => (
            <option key={i + 1} value={i + 1}>
              {nome}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="ano" className="text-sm text-muted-foreground">Ano</label>
        <select
          id="ano"
          value={anoSel}
          onChange={(e) => setAnoSel(Number(e.target.value))}
          className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {anos.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
      <Button type="button" onClick={ir}>
        Ir
      </Button>
    </div>
  );
}
