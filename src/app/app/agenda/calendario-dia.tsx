"use client";

import Link from "next/link";
import { Package } from "lucide-react";

import { cn } from "@/lib/utils";
import { formatarHora } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";

const HORA_INICIO = 5;
const HORA_FIM = 23;
const MINUTOS_POR_SLOT = 30;
const SLOTS_POR_HORA = 60 / MINUTOS_POR_SLOT;
const TOTAL_SLOTS = (HORA_FIM - HORA_INICIO + 1) * SLOTS_POR_HORA;

const CORES_STATUS: Record<string, string> = {
  agendada: "border-slate-300 bg-slate-100 text-slate-800",
  confirmada: "border-sky-300 bg-sky-100 text-sky-900",
  concluida: "border-emerald-300 bg-emerald-100 text-emerald-900",
  cancelada: "border-rose-300 bg-rose-100 text-rose-900 line-through opacity-70",
  falta: "border-amber-300 bg-amber-100 text-amber-900",
};

function slotDoHorario(iso: string): number {
  const d = new Date(iso);
  const horaBR = Number(
    d.toLocaleString("en-US", {
      hour: "2-digit",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }),
  );
  const minBR = Number(
    d.toLocaleString("en-US", {
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }),
  );
  const slot = (horaBR - HORA_INICIO) * SLOTS_POR_HORA + Math.floor(minBR / MINUTOS_POR_SLOT);
  return Math.max(0, Math.min(slot, TOTAL_SLOTS - 1));
}

function duracaoEmSlots(inicio: string, fim: string): number {
  const diffMin = (new Date(fim).getTime() - new Date(inicio).getTime()) / 60000;
  return Math.max(1, Math.round(diffMin / MINUTOS_POR_SLOT));
}

export function CalendarioDia({ consultas }: { consultas: ConsultaExpandida[] }) {
  const horas: number[] = [];
  for (let h = HORA_INICIO; h <= HORA_FIM; h += 1) horas.push(h);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div
        className="grid"
        style={{
          gridTemplateColumns: "80px 1fr",
          gridTemplateRows: `repeat(${TOTAL_SLOTS}, 20px)`,
        }}
      >
        {horas.map((h, i) => (
          <div
            key={`hour-${h}`}
            className="col-start-1 border-t border-border px-2 py-1 text-xs tabular-nums text-muted-foreground"
            style={{
              gridRow: `${i * SLOTS_POR_HORA + 1} / span ${SLOTS_POR_HORA}`,
            }}
          >
            {h.toString().padStart(2, "0")}h
          </div>
        ))}

        {horas.map((h, i) => (
          <div
            key={`line-${h}`}
            className="col-start-2 border-t border-border"
            style={{
              gridRow: `${i * SLOTS_POR_HORA + 1} / span ${SLOTS_POR_HORA}`,
            }}
          />
        ))}

        {consultas.map((c) => {
          const inicioSlot = slotDoHorario(c.inicio_em);
          const slots = duracaoEmSlots(c.inicio_em, c.fim_em);
          const classe = CORES_STATUS[c.status] ?? "border-slate-300 bg-slate-100";
          return (
            <Link
              key={c.id}
              href={`/app/agenda/${c.id}`}
              className={cn(
                "relative col-start-2 mx-2 overflow-hidden rounded-md border-l-4 border p-2 text-xs shadow-sm transition-shadow hover:shadow-md",
                classe,
              )}
              style={{
                gridRow: `${inicioSlot + 1} / span ${slots}`,
              }}
            >
              {c.pacote ? (
                <Package
                  className="absolute left-1 top-1 size-3 opacity-70"
                  aria-label={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total}`}
                />
              ) : null}
              {c.cobranca_status ? (
                <span
                  className={cn(
                    "absolute right-1 top-1 size-2 rounded-full",
                    c.cobranca_status === "quitada" && "bg-emerald-500",
                    c.cobranca_status === "parcial" && "bg-amber-500",
                    c.cobranca_status === "aberta" && "bg-slate-400",
                    c.cobranca_status === "cancelada" && "bg-rose-500",
                  )}
                  title={`Pagamento: ${c.cobranca_status}`}
                />
              ) : null}
              <div className="font-semibold tabular-nums">
                {formatarHora(c.inicio_em)}
              </div>
              <div className="truncate font-medium">
                {c.paciente?.nome_completo ?? "—"}
              </div>
              <div className="truncate text-[10px] opacity-80">
                {c.servico?.nome ?? "—"} ·{" "}
                {c.fisioterapeuta?.nome_completo ?? "sem fisio"} ·{" "}
                {formatarMoeda(c.preco_cobrado)}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
