import type { Database } from "@/lib/supabase/database.types";

export type Prontuario = Database["public"]["Tables"]["prontuarios"]["Row"];
export type HistoricoProntuario =
  Database["public"]["Tables"]["historico_mudancas_prontuario"]["Row"];
export type EventoLeituraProntuario =
  Database["public"]["Tables"]["eventos_leitura_prontuario"]["Row"];
