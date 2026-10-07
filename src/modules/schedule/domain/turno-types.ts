import type { Database } from "@/lib/supabase/database.types";

export type TurnoEscala = Database["public"]["Tables"]["turnos_escala"]["Row"];
export type TurnoEscalaInsercao =
  Database["public"]["Tables"]["turnos_escala"]["Insert"];
