import type { Database } from "@/lib/supabase/database.types";

export type Servico = Database["public"]["Tables"]["servicos"]["Row"];
export type ServicoInsercao = Database["public"]["Tables"]["servicos"]["Insert"];
export type ServicoAtualizacao = Database["public"]["Tables"]["servicos"]["Update"];
