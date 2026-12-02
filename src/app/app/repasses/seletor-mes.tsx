"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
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
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="mes" className="text-sm text-muted-foreground">Mês</Label>
        <Select
          value={String(mesSel)}
          onValueChange={(v) => setMesSel(Number(v))}
        >
          <SelectTrigger id="mes" className="h-9 w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MESES.map((nome, i) => (
              <SelectItem key={i + 1} value={String(i + 1)}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ano" className="text-sm text-muted-foreground">Ano</Label>
        <Select
          value={String(anoSel)}
          onValueChange={(v) => setAnoSel(Number(v))}
        >
          <SelectTrigger id="ano" className="h-9 w-[110px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {anos.map((a) => (
              <SelectItem key={a} value={String(a)}>
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="button" onClick={ir}>
        Ir
      </Button>
    </div>
  );
}
