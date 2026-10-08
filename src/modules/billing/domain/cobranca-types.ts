import type { Database } from "@/lib/supabase/database.types";

export type Cobranca = Database["public"]["Tables"]["cobrancas"]["Row"];
export type VwCobranca = Database["public"]["Views"]["vw_cobrancas"]["Row"];
