import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ID_CONFIGURACAO_CLINICA,
  type ConfiguracaoClinica,
} from "@/modules/clinic-config/domain/configuracao-types";

export async function buscarConfiguracaoClinica(): Promise<ConfiguracaoClinica> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("configuracao_clinica")
    .select("*")
    .eq("id", ID_CONFIGURACAO_CLINICA)
    .maybeSingle();

  if (error || !data) {
    throw new Error(
      `Configuração da clínica não encontrada (singleton ausente). ${error?.message ?? ""}`,
    );
  }

  return data;
}
