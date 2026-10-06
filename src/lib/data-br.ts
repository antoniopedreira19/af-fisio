import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { ptBR } from "date-fns/locale";

const FUSO = "America/Sao_Paulo";

export function formatarDataHora(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "dd/MM/yyyy, EEEE 'às' HH:mm", { locale: ptBR });
}

export function formatarDataCurta(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "dd/MM/yyyy", { locale: ptBR });
}

export function formatarHora(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "HH:mm", { locale: ptBR });
}
