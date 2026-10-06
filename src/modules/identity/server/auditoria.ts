import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type TipoEvento = Database["public"]["Enums"]["tipo_evento_auditoria_acesso"];

type MetadadosSeguros = {
  rota?: string;
  motivo?: string;
  capacidade?: string;
};

/**
 * Registra um evento na trilha de auditoria de acesso.
 *
 * Hoje a tabela nao concede INSERT a role authenticated. Esta funcao usa
 * o client SSR que opera no contexto do usuario; se o usuario autenticado
 * nao tiver permissao de insert direto, a chamada e silenciosamente ignorada
 * (nao bloqueia o fluxo de login/logout). Uma migration futura adicionara
 * um RPC SECURITY DEFINER para esta escrita.
 *
 * Importante: nunca armazenar senha, token ou corpo de erro completo em
 * metadados. Somente campos minimizados.
 */
export async function registrarEventoAuditoria(
  tipoEvento: TipoEvento,
  usuarioId: string | null,
  metadados: MetadadosSeguros = {},
): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.from("eventos_auditoria_acesso").insert({
      tipo_evento: tipoEvento,
      usuario_id: usuarioId,
      metadados,
    });
  } catch {
    // Falha de auditoria nao pode derrubar o fluxo principal; sera observada
    // via dashboard do Supabase quando o RPC dedicado estiver em producao.
  }
}
