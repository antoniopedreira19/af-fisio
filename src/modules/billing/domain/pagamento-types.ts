import type { Database } from "@/lib/supabase/database.types";

export type Pagamento = Database["public"]["Tables"]["pagamentos"]["Row"];
export type MeioPagamento = Database["public"]["Enums"]["meio_pagamento"];
export type StatusPagamento = Database["public"]["Enums"]["status_pagamento"];

export const MEIOS_PAGAMENTO: readonly MeioPagamento[] = ["pix", "cartao"] as const;

export const ROTULO_MEIO: Record<MeioPagamento, string> = {
  pix: "Pix",
  cartao: "Cartão",
};
