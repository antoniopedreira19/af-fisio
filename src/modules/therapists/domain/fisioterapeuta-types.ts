import type { Database } from "@/lib/supabase/database.types";

export type Fisioterapeuta = Database["public"]["Tables"]["fisioterapeutas"]["Row"];
