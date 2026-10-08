import type { Database } from "@/lib/supabase/database.types";

export type Pacote = Database["public"]["Tables"]["pacotes_sessao"]["Row"];
