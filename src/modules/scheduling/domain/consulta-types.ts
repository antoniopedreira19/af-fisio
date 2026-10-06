import type { Database } from "@/lib/supabase/database.types";

export type Consulta = Database["public"]["Tables"]["consultas"]["Row"];
