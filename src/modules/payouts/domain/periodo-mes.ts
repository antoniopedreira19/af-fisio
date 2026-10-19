import { fromZonedTime } from "date-fns-tz";

const FUSO = "America/Sao_Paulo";

export function inicioFimDoMes(mes: number, ano: number): { inicio: Date; fim: Date } {
  const mm = String(mes).padStart(2, "0");
  const inicioLocal = `${ano}-${mm}-01 00:00:00`;
  const inicio = fromZonedTime(inicioLocal, FUSO);

  const mesSeguinte = mes === 12 ? 1 : mes + 1;
  const anoSeguinte = mes === 12 ? ano + 1 : ano;
  const mmSeg = String(mesSeguinte).padStart(2, "0");
  const fimLocal = `${anoSeguinte}-${mmSeg}-01 00:00:00`;
  const fim = fromZonedTime(fimLocal, FUSO);

  return { inicio, fim };
}
