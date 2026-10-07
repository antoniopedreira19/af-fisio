import { toZonedTime } from "date-fns-tz";

export const TURNOS = ["manha", "tarde", "noite"] as const;
export type Turno = (typeof TURNOS)[number];

const FUSO = "America/Sao_Paulo";

export const RANGE_TURNO: Record<
  Turno,
  { horaInicio: number; horaFim: number; rotulo: string }
> = {
  manha: { horaInicio: 5, horaFim: 11, rotulo: "Manhã (05h–12h)" },
  tarde: { horaInicio: 13, horaFim: 16, rotulo: "Tarde (13h–17h)" },
  noite: { horaInicio: 18, horaFim: 22, rotulo: "Noite (18h–23h)" },
};

export function turnoDoHorario(iso: string | Date): Turno | null {
  const data = typeof iso === "string" ? new Date(iso) : iso;
  const zoned = toZonedTime(data, FUSO);
  const hora = zoned.getHours();

  for (const turno of TURNOS) {
    const { horaInicio, horaFim } = RANGE_TURNO[turno];
    if (hora >= horaInicio && hora <= horaFim) return turno;
  }
  return null;
}

export function rotuloTurno(turno: Turno): string {
  return RANGE_TURNO[turno].rotulo;
}
