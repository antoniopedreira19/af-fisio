import { toZonedTime } from "date-fns-tz";

export const TURNOS = ["manha", "tarde", "noite"] as const;
export type Turno = (typeof TURNOS)[number];

const FUSO = "America/Sao_Paulo";

type RangeTurno = {
  horaInicio: number;
  minutoInicio: number;
  horaFim: number;
  minutoFim: number;
  rotulo: string;
};

export const RANGE_TURNO: Record<Turno, RangeTurno> = {
  manha: { horaInicio: 7, minutoInicio: 0, horaFim: 13, minutoFim: 0, rotulo: "Manhã (07h–13h)" },
  tarde: { horaInicio: 13, minutoInicio: 1, horaFim: 20, minutoFim: 0, rotulo: "Tarde (13h–20h)" },
  noite: { horaInicio: 23, minutoInicio: 59, horaFim: 23, minutoFim: 59, rotulo: "Noite (reservado)" },
};

export function turnoDoHorario(iso: string | Date): Turno | null {
  const data = typeof iso === "string" ? new Date(iso) : iso;
  const zoned = toZonedTime(data, FUSO);
  const hora = zoned.getHours();
  const minuto = zoned.getMinutes();
  const minutosDoDia = hora * 60 + minuto;

  for (const turno of TURNOS) {
    const r = RANGE_TURNO[turno];
    const inicio = r.horaInicio * 60 + r.minutoInicio;
    const fim = r.horaFim * 60 + r.minutoFim;
    if (minutosDoDia >= inicio && minutosDoDia <= fim) return turno;
  }
  return null;
}

export function rotuloTurno(turno: Turno): string {
  return RANGE_TURNO[turno].rotulo;
}
