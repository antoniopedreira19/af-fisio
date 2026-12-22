import type { Database } from "@/lib/supabase/database.types";

export type ConfiguracaoClinica =
  Database["public"]["Tables"]["configuracao_clinica"]["Row"];

export const ID_CONFIGURACAO_CLINICA = "00000000-0000-0000-0000-000000000001";

export const CAMPOS_OBRIGATORIOS_CONFIG = [
  "nome_fantasia",
] as const satisfies readonly (keyof ConfiguracaoClinica)[];
