"use client";

import Link from "next/link";
import { Package } from "lucide-react";

import { cn } from "@/lib/utils";
import { formatarHora } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";

const HORA_INICIO = 6;
const HORA_FIM = 22;
const MINUTOS_POR_SLOT = 15;
const ALTURA_SLOT_PX = 10;
const SLOTS_POR_HORA = 60 / MINUTOS_POR_SLOT;
const TOTAL_SLOTS = (HORA_FIM - HORA_INICIO + 1) * SLOTS_POR_HORA;

const DIAS_CURTOS = ["SEG.", "TER.", "QUA.", "QUI.", "SEX.", "SÁB."];

const CORES_STATUS: Record<string, string> = {
  agendada: "border-slate-300 bg-slate-100 text-slate-800",
  confirmada: "border-sky-300 bg-sky-100 text-sky-900",
  concluida: "border-emerald-300 bg-emerald-100 text-emerald-900",
  cancelada: "border-rose-300 bg-rose-100 text-rose-900 line-through opacity-70",
  falta: "border-amber-300 bg-amber-100 text-amber-900",
};

function partesDataBR(iso: string): { ano: number; mes: number; dia: number; hora: number; minuto: number } {
  const d = new Date(iso);
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    })
      .formatToParts(d)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, p.value]),
  );
  return {
    ano: Number(partes.year),
    mes: Number(partes.month),
    dia: Number(partes.day),
    hora: Number(partes.hour === "24" ? "0" : partes.hour),
    minuto: Number(partes.minute),
  };
}

function somarDiasISO(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const data = new Date(y, m - 1, d);
  data.setDate(data.getDate() + dias);
  return data.toISOString().slice(0, 10);
}

function slotDoHorario(hora: number, minuto: number): number {
  const slot = (hora - HORA_INICIO) * SLOTS_POR_HORA + Math.floor(minuto / MINUTOS_POR_SLOT);
  return Math.max(0, Math.min(slot, TOTAL_SLOTS - 1));
}

function duracaoEmSlots(inicio: string, fim: string): number {
  const diffMin = (new Date(fim).getTime() - new Date(inicio).getTime()) / 60000;
  return Math.max(1, Math.round(diffMin / MINUTOS_POR_SLOT));
}

export function CalendarioSemana({
  consultas,
  inicioSemana,
  hoje,
}: {
  consultas: ConsultaExpandida[];
  inicioSemana: string;
  hoje: string;
}) {
  const horas: number[] = [];
  for (let h = HORA_INICIO; h <= HORA_FIM; h += 1) horas.push(h);

  const dias = Array.from({ length: 6 }, (_, i) => somarDiasISO(inicioSemana, i));

  const porDia = new Map<string, ConsultaExpandida[]>();
  for (const c of consultas) {
    const p = partesDataBR(c.inicio_em);
    const chave = `${p.ano}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;
    const arr = porDia.get(chave) ?? [];
    arr.push(c);
    porDia.set(chave, arr);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div
        className="grid border-b border-border bg-muted/30"
        style={{ gridTemplateColumns: "72px repeat(6, 1fr)" }}
      >
        <div className="border-r border-border" />
        {dias.map((iso, idx) => {
          const [, , dia] = iso.split("-");
          const ehHoje = iso === hoje;
          return (
            <div
              key={iso}
              className={cn(
                "flex flex-col items-center gap-1 border-r border-border px-2 py-3 last:border-r-0",
                ehHoje && "bg-primary/5",
              )}
            >
              <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                {DIAS_CURTOS[idx]}
              </span>
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
                  ehHoje
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground",
                )}
              >
                {Number(dia)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="relative">
        <div
          className="grid"
          style={{
            gridTemplateColumns: "72px repeat(6, 1fr)",
            gridTemplateRows: `repeat(${TOTAL_SLOTS}, ${ALTURA_SLOT_PX}px)`,
          }}
        >
          {horas.map((h, i) => (
            <div
              key={`hora-${h}`}
              className="col-start-1 -translate-y-2 border-t border-transparent px-2 text-[11px] tabular-nums text-muted-foreground"
              style={{ gridRow: `${i * SLOTS_POR_HORA + 1} / span ${SLOTS_POR_HORA}` }}
            >
              {h.toString().padStart(2, "0")}:00
            </div>
          ))}

          {horas.map((h, i) =>
            dias.map((iso, dIdx) => (
              <div
                key={`cel-${h}-${iso}`}
                className={cn(
                  "border-t border-border",
                  dIdx === 0 && "border-l",
                  "border-r border-border",
                )}
                style={{
                  gridColumn: dIdx + 2,
                  gridRow: `${i * SLOTS_POR_HORA + 1} / span ${SLOTS_POR_HORA}`,
                }}
              />
            )),
          )}

          {dias.map((iso, dIdx) => {
            const listaDoDia = porDia.get(iso) ?? [];
            return listaDoDia.map((c) => {
              const p = partesDataBR(c.inicio_em);
              const inicioSlot = slotDoHorario(p.hora, p.minuto);
              const slots = duracaoEmSlots(c.inicio_em, c.fim_em);
              const classe = CORES_STATUS[c.status] ?? "border-slate-300 bg-slate-100";
              const iniciais = (c.fisioterapeuta?.nome_completo ?? "?")
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((n) => n[0]?.toUpperCase())
                .join("");
              return (
                <Link
                  key={c.id}
                  href={`/app/agenda/${c.id}`}
                  className={cn(
                    "relative mx-1 my-[1px] flex gap-1.5 overflow-hidden rounded-md border border-l-4 p-1.5 text-[11px] leading-tight shadow-sm transition-shadow hover:shadow-md",
                    classe,
                  )}
                  style={{
                    gridColumn: dIdx + 2,
                    gridRow: `${inicioSlot + 1} / span ${slots}`,
                  }}
                >
                  <div className="flex size-6 shrink-0 items-center justify-center rounded bg-white/70 text-[10px] font-bold tabular-nums">
                    {iniciais || "·"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">
                      {c.paciente?.nome_completo ?? "—"}
                    </div>
                    <div className="truncate tabular-nums opacity-80">
                      {formatarHora(c.inicio_em)}–{formatarHora(c.fim_em)}
                    </div>
                    <div className="truncate opacity-80">
                      {c.servico?.nome ?? "—"}
                    </div>
                  </div>
                  {c.pacote ? (
                    <Package
                      className="absolute right-1 top-1 size-3 opacity-70"
                      aria-label={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total}`}
                    />
                  ) : null}
                  {c.cobranca_status ? (
                    <span
                      className={cn(
                        "absolute bottom-1 right-1 size-2 rounded-full",
                        c.cobranca_status === "quitada" && "bg-emerald-500",
                        c.cobranca_status === "parcial" && "bg-amber-500",
                        c.cobranca_status === "aberta" && "bg-slate-400",
                        c.cobranca_status === "cancelada" && "bg-rose-500",
                      )}
                      title={`Pagamento: ${c.cobranca_status}`}
                    />
                  ) : null}
                  <span className="sr-only">
                    {formatarMoeda(c.preco_cobrado)}
                  </span>
                </Link>
              );
            });
          })}
        </div>
      </div>
    </div>
  );
}
