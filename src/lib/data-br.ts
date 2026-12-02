import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { ptBR } from "date-fns/locale";

const FUSO = "America/Sao_Paulo";
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatarDataHora(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "dd/MM/yyyy, EEEE 'às' HH:mm", { locale: ptBR });
}

export function formatarDataCurta(d: Date | string): string {
  // Date-only (YYYY-MM-DD) representa um dia de calendário sem fuso.
  // new Date("2026-12-01") é interpretado como UTC e vira 30/11 em America/Sao_Paulo.
  if (typeof d === "string") {
    const m = DATA_ISO.exec(d);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "dd/MM/yyyy", { locale: ptBR });
}

export function formatarHora(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "HH:mm", { locale: ptBR });
}
