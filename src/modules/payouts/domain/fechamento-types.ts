import type { Database } from "@/lib/supabase/database.types";

export type Fechamento = Database["public"]["Tables"]["fechamentos_repasse"]["Row"];
export type FechamentoInsert = Database["public"]["Tables"]["fechamentos_repasse"]["Insert"];
export type StatusFechamento = Database["public"]["Enums"]["status_fechamento"];
