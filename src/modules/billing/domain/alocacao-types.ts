import type { Database } from "@/lib/supabase/database.types";

export type AlocacaoPagamento =
  Database["public"]["Tables"]["alocacoes_pagamento"]["Row"];
