import type { Database } from "@/lib/supabase/database.types";

export type ItemRepasse = Database["public"]["Tables"]["itens_repasse"]["Row"];
export type TipoItemRepasse = Database["public"]["Enums"]["tipo_item_repasse"];
export type AjusteFechamento = Database["public"]["Tables"]["ajustes_fechamento"]["Row"];
