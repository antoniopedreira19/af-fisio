import type { Database } from "@/lib/supabase/database.types";

export type ConfiguracaoRepasse = Database["public"]["Tables"]["configuracoes_repasse"]["Row"];
export type ConfiguracaoRepasseInsert = Database["public"]["Tables"]["configuracoes_repasse"]["Insert"];
