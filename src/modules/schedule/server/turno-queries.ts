import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Turno } from "../domain/turno";
import type { TurnoEscala } from "../domain/turno-types";

export type TurnoEscalaComFisio = TurnoEscala & {
  fisioterapeuta: { id: string; nome_completo: string } | null;
};

const SELECT_EXPANDIDO = `
  *,
  fisioterapeuta:fisioterapeutas!turnos_escala_fisioterapeuta_id_fkey (id, nome_completo)
`;

function limitesDaSemana(data_segunda: string): { inicio: string; fim: string } {
  const seg = new Date(`${data_segunda}T00:00:00-03:00`);
  const dom = new Date(seg);
  dom.setDate(dom.getDate() + 6);
  return {
    inicio: data_segunda,
    fim: dom.toISOString().slice(0, 10),
  };
}

export async function listarTurnosDaSemana(
  data_segunda: string,
): Promise<TurnoEscalaComFisio[]> {
  const supabase = await createSupabaseServerClient();
  const { inicio, fim } = limitesDaSemana(data_segunda);
  const { data, error } = await supabase
    .from("turnos_escala")
    .select(SELECT_EXPANDIDO)
    .gte("data", inicio)
    .lte("data", fim)
    .order("data")
    .order("turno");
  if (error) throw error;
  return (data ?? []) as unknown as TurnoEscalaComFisio[];
}

export async function listarTurnosDoFisio(
  fisioterapeuta_id: string,
  data_segunda: string,
): Promise<TurnoEscalaComFisio[]> {
  const supabase = await createSupabaseServerClient();
  const { inicio, fim } = limitesDaSemana(data_segunda);
  const { data, error } = await supabase
    .from("turnos_escala")
    .select(SELECT_EXPANDIDO)
    .eq("fisioterapeuta_id", fisioterapeuta_id)
    .gte("data", inicio)
    .lte("data", fim)
    .order("data")
    .order("turno");
  if (error) throw error;
  return (data ?? []) as unknown as TurnoEscalaComFisio[];
}

export async function fisiosEscaladosNoTurno(
  data: string,
  turno: Turno,
): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data: rows, error } = await supabase
    .from("turnos_escala")
    .select("fisioterapeuta_id")
    .eq("data", data)
    .eq("turno", turno);
  if (error) throw error;
  return (rows ?? []).map((r) => r.fisioterapeuta_id);
}
