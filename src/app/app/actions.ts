"use server";

import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { registrarEventoAuditoria } from "@/modules/identity/server/auditoria";

export async function sair() {
  const sessao = await carregarSessaoAtual();
  const supabase = await createSupabaseServerClient();

  await supabase.auth.signOut();
  if (sessao) {
    await registrarEventoAuditoria("logout", sessao.usuarioId);
  }

  redirect("/login");
}
