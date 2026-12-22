import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  HistoricoProntuario,
  Prontuario,
} from "@/modules/clinical/domain/prontuario-types";

export async function buscarProntuarioDoPaciente(
  paciente_id: string,
): Promise<Prontuario | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("prontuarios")
    .select("*")
    .eq("paciente_id", paciente_id)
    .maybeSingle();

  if (error || !data) return null;

  // Auditoria LGPD: registra leitura
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await supabase.from("eventos_leitura_prontuario").insert({
      prontuario_id: data.id,
      leitor_id: user.id,
      motivo: "leitura_tela",
    });
  }

  return data;
}

export async function listarHistoricoProntuario(
  prontuario_id: string,
): Promise<HistoricoProntuario[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("historico_mudancas_prontuario")
    .select("*")
    .eq("prontuario_id", prontuario_id)
    .order("alterado_em", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
