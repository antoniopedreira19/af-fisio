import type { Database } from "@/lib/supabase/database.types";

export type Evolucao = Database["public"]["Tables"]["evolucoes"]["Row"];
export type HistoricoEvolucao =
  Database["public"]["Tables"]["historico_mudancas_evolucao"]["Row"];
export type AcaoHistoricoEvolucao = "editou" | "removeu" | "restaurou";
