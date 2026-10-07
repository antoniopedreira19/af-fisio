"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { TURNOS, type Turno, RANGE_TURNO } from "@/modules/schedule/domain/turno";
import type { TurnoEscalaComFisio } from "@/modules/schedule/server/turno-queries";
import { removerTurno } from "@/modules/schedule/server/turno-actions";

import { DialogAdicionarTurno } from "./dialog-adicionar-turno";

const DIAS_SEMANA = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const;
const DIAS_SEMANA_LABEL = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function datasDaSemana(segundaIso: string): string[] {
  const base = new Date(`${segundaIso}T12:00:00-03:00`);
  return DIAS_SEMANA.map((_, i) => {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

function corFisio(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1)
    hash = (hash * 31 + id.charCodeAt(i)) & 0xffffffff;
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 60% 85%)`;
}

export function GridEscala({
  turnos,
  semanaAtual,
  fisiosDisponiveis,
  podeGerenciar,
}: {
  turnos: TurnoEscalaComFisio[];
  semanaAtual: string;
  fisiosDisponiveis: Array<{ id: string; nome: string }>;
  podeGerenciar: boolean;
}) {
  const [dialogAberto, setDialogAberto] = useState<{ data: string; turno: Turno } | null>(null);
  const [pending, startTransition] = useTransition();
  const datas = datasDaSemana(semanaAtual);
  const hoje = new Date().toISOString().slice(0, 10);

  function turnosDaCelula(data: string, turno: Turno): TurnoEscalaComFisio[] {
    return turnos.filter((t) => t.data === data && t.turno === turno);
  }

  function handleRemover(id: string) {
    startTransition(async () => {
      const r = await removerTurno(id);
      if (r.ok) toast.success("Turno removido.");
      else toast.error(r.mensagem);
    });
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="w-28 p-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Turno
              </th>
              {datas.map((data, i) => (
                <th
                  key={data}
                  className={cn(
                    "min-w-[140px] p-3 text-center text-sm font-medium",
                    data === hoje && "bg-primary/10 text-primary",
                  )}
                >
                  <div>{DIAS_SEMANA_LABEL[i]}</div>
                  <div className="text-xs text-muted-foreground">
                    {data.slice(8, 10)}/{data.slice(5, 7)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TURNOS.map((turno) => (
              <tr key={turno} className="border-b border-border last:border-0">
                <td className="p-3 text-sm">
                  <div className="font-medium capitalize">{turno}</div>
                  <div className="text-xs text-muted-foreground">
                    {RANGE_TURNO[turno].rotulo.replace(/^.* /, "")}
                  </div>
                </td>
                {datas.map((data) => {
                  const items = turnosDaCelula(data, turno);
                  return (
                    <td
                      key={data}
                      className={cn(
                        "min-h-[80px] border-l border-border p-2 align-top",
                        data === hoje && "bg-primary/5",
                      )}
                    >
                      <div className="flex flex-wrap gap-1">
                        {items.map((item) => (
                          <span
                            key={item.id}
                            className="group inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-900"
                            style={{ backgroundColor: corFisio(item.fisioterapeuta_id) }}
                          >
                            {item.fisioterapeuta?.nome_completo?.split(" ")[0] ?? "—"}
                            {podeGerenciar ? (
                              <button
                                aria-label="Remover"
                                onClick={() => handleRemover(item.id)}
                                className="opacity-50 hover:opacity-100"
                                disabled={pending}
                              >
                                <X className="size-3" />
                              </button>
                            ) : null}
                          </span>
                        ))}
                        {podeGerenciar ? (
                          <button
                            onClick={() => setDialogAberto({ data, turno })}
                            className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                            disabled={pending}
                          >
                            <Plus className="size-3" />
                            Fisio
                          </button>
                        ) : null}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dialogAberto ? (
        <DialogAdicionarTurno
          data={dialogAberto.data}
          turno={dialogAberto.turno}
          fisiosDisponiveis={fisiosDisponiveis}
          onClose={() => setDialogAberto(null)}
        />
      ) : null}
    </>
  );
}
