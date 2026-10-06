import type { Database } from "@/lib/supabase/database.types";

export type Paciente = Database["public"]["Tables"]["pacientes"]["Row"];
export type PacienteInsercao = Database["public"]["Tables"]["pacientes"]["Insert"];
export type PacienteAtualizacao = Database["public"]["Tables"]["pacientes"]["Update"];
