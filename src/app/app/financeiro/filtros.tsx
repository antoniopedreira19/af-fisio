"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FiltrosFinanceiro({ pacienteNome }: { pacienteNome: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [de, setDe] = useState(searchParams.get("de") ?? "");
  const [ate, setAte] = useState(searchParams.get("ate") ?? "");
  const [paciente, setPaciente] = useState(pacienteNome);

  function aplicar() {
    const p = new URLSearchParams();
    if (de) p.set("de", de);
    if (ate) p.set("ate", ate);
    if (paciente) p.set("paciente", paciente);
    router.replace(`${pathname}?${p.toString()}`);
  }

  function limpar() {
    setDe("");
    setAte("");
    setPaciente("");
    router.replace(pathname);
  }

  return (
    <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:grid-cols-4">
      <div className="space-y-1.5">
        <Label htmlFor="de">De</Label>
        <DatePicker id="de" value={de} onChange={setDe} max={ate || undefined} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ate">Até</Label>
        <DatePicker id="ate" value={ate} onChange={setAte} min={de || undefined} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="paciente">Paciente</Label>
        <Input
          id="paciente"
          type="text"
          value={paciente}
          onChange={(e) => setPaciente(e.target.value)}
          placeholder="Nome parcial"
        />
      </div>
      <div className="flex items-end gap-2">
        <Button onClick={aplicar}>Filtrar</Button>
        <Button variant="outline" onClick={limpar}>
          Limpar
        </Button>
      </div>
    </div>
  );
}
