"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { registrarEventoAuditoria } from "@/modules/identity/server/auditoria";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { destinoPadraoDaSessao } from "@/modules/identity/server/destino-pos-login";

const credenciaisSchema = z.object({
  email: z.string().email("Informe um e-mail válido.").max(254),
  senha: z.string().min(1, "Informe sua senha.").max(128),
});

export type EstadoLogin = {
  erro?: string;
};

export async function entrar(
  _prev: EstadoLogin,
  formData: FormData,
): Promise<EstadoLogin> {
  const parsed = credenciaisSchema.safeParse({
    email: formData.get("email"),
    senha: formData.get("senha"),
  });

  if (!parsed.success) {
    return { erro: "Verifique o e-mail e a senha informados." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.senha,
  });

  if (error || !data.user) {
    // Mensagem genérica: não revela se o e-mail existe.
    await registrarEventoAuditoria("login.falha", null, {
      motivo: "credenciais_invalidas",
    });
    return { erro: "E-mail ou senha incorretos." };
  }

  await registrarEventoAuditoria("login.sucesso", data.user.id);

  const sessao = await carregarSessaoAtual();
  redirect(sessao ? destinoPadraoDaSessao(sessao.papeis) : "/app");
}
