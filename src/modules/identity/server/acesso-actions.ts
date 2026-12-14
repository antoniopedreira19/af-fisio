"use server";

import { revalidatePath } from "next/cache";

import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { autorizar } from "./carregar-sessao";
import type { Papel } from "../domain/papeis";

/**
 * Papéis que podem ser concedidos pelo card "Acesso ao sistema" do fisio.
 * `recepcao` fica fora — recepcionistas terão cadastro próprio.
 */
const PAPEIS_PERMITIDOS_NO_FISIO = ["fisioterapeuta", "gestor", "admin_tecnico"] as const satisfies readonly Papel[];
type PapelDoFisio = (typeof PAPEIS_PERMITIDOS_NO_FISIO)[number];

function ehPapelDoFisio(valor: unknown): valor is PapelDoFisio {
  return typeof valor === "string" && (PAPEIS_PERMITIDOS_NO_FISIO as readonly string[]).includes(valor);
}

/**
 * Credencial provisória gerada pela equipe para repassar ao fisio.
 * O próprio fisio troca a senha no primeiro login (precisa_trocar_senha).
 */
export type CredencialProvisoria = {
  email: string;
  senha: string;
};

function gerarSenhaProvisoria(): string {
  // 12 chars, misturando categorias para atender políticas de senha.
  const alfa = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
  const num = "23456789";
  const sim = "!@#%&*";
  const todos = alfa + num + sim;
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const base: string[] = [];
  // Garantir 1 de cada categoria.
  base.push(alfa[bytes[0] % alfa.length]);
  base.push(num[bytes[1] % num.length]);
  base.push(sim[bytes[2] % sim.length]);
  for (let i = 3; i < 12; i++) base.push(todos[bytes[i] % todos.length]);
  // Embaralhar.
  const arr = base.sort(() => (crypto.getRandomValues(new Uint8Array(1))[0] - 128) / 128);
  return arr.join("");
}

/**
 * Cria conta no Supabase Auth, vincula ao fisio, marca precisa_trocar_senha=true
 * e devolve as credenciais provisórias para a equipe repassar ao profissional.
 */
export async function criarAcessoDoFisio(params: {
  fisioId: string;
  email: string;
  papeis: string[];
}): Promise<ResultadoAcao<CredencialProvisoria>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    return erro<CredencialProvisoria>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para gerenciar acessos.",
      requestId,
    );
  }

  const email = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return erro<CredencialProvisoria>(
      "validacao",
      "E-mail inválido.",
      requestId,
    );
  }

  const papeisUnicos = Array.from(new Set(params.papeis));
  if (papeisUnicos.length === 0) {
    return erro<CredencialProvisoria>(
      "validacao",
      "Selecione pelo menos um papel.",
      requestId,
    );
  }
  const papeis = papeisUnicos.filter(ehPapelDoFisio);
  if (papeis.length !== papeisUnicos.length) {
    return erro<CredencialProvisoria>(
      "validacao",
      "Papel inválido.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: fisio, error: erroBuscar } = await supabase
    .from("fisioterapeutas")
    .select("id, user_id")
    .eq("id", params.fisioId)
    .maybeSingle();
  if (erroBuscar || !fisio) {
    return erro<CredencialProvisoria>(
      "nao_encontrado",
      "Fisioterapeuta não encontrado.",
      requestId,
    );
  }
  if (fisio.user_id) {
    return erro<CredencialProvisoria>(
      "estado_invalido",
      "Este fisio já tem acesso ao sistema. Remova o acesso atual antes de criar outro.",
      requestId,
    );
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch (e) {
    console.error(`[req_id=${requestId}] criarAcessoDoFisio.admin_client`, e);
    return erro<CredencialProvisoria>(
      "erro_interno",
      `Serviço de autenticação indisponível (SUPABASE_SERVICE_ROLE_KEY ausente). Código: ${requestId}.`,
      requestId,
    );
  }
  const senha = gerarSenhaProvisoria();

  const { data: novoUser, error: erroCriar } =
    await admin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
    });

  if (erroCriar || !novoUser.user) {
    const msg = erroCriar?.message ?? "";
    if (msg.toLowerCase().includes("already") || msg.toLowerCase().includes("registered")) {
      return erro<CredencialProvisoria>(
        "conflito_dado_unico",
        "Já existe um usuário com este e-mail.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] criarAcessoDoFisio.createUser`, erroCriar);
    return erro<CredencialProvisoria>(
      "erro_interno",
      `Não foi possível criar o acesso. Código: ${requestId}.`,
      requestId,
    );
  }

  const novoUsuarioId = novoUser.user.id;

  // Conceder papéis (via admin para bypassar RLS, registrando quem concedeu).
  const papeisRes = await admin
    .from("usuarios_papeis")
    .insert(
      papeis.map((papel) => ({
        usuario_id: novoUsuarioId,
        papel,
        concedido_por: auth.sessao.usuarioId,
      })),
    );
  if (papeisRes.error) {
    await admin.auth.admin.deleteUser(novoUsuarioId);
    console.error(`[req_id=${requestId}] criarAcessoDoFisio.papeis`, papeisRes.error);
    return erro<CredencialProvisoria>(
      "erro_interno",
      `Não foi possível conceder os papéis. Código: ${requestId}.`,
      requestId,
    );
  }

  // Vincular ao fisio e inserir flag de primeiro login.
  const vinculo = await supabase
    .from("fisioterapeutas")
    .update({ user_id: novoUsuarioId, atualizado_por: auth.sessao.usuarioId })
    .eq("id", params.fisioId);

  if (vinculo.error) {
    // Rollback do usuário criado para não deixar órfão (cascade apaga papel).
    await admin.auth.admin.deleteUser(novoUsuarioId);
    console.error(`[req_id=${requestId}] criarAcessoDoFisio.vincular`, vinculo.error);
    return erro<CredencialProvisoria>(
      "erro_interno",
      `Não foi possível vincular o acesso. Código: ${requestId}.`,
      requestId,
    );
  }

  const { error: erroFlag } = await admin
    .from("usuarios_app")
    .upsert(
      { usuario_id: novoUsuarioId, precisa_trocar_senha: true, senha_definida_em: null },
      { onConflict: "usuario_id" },
    );
  if (erroFlag) {
    console.warn(`[req_id=${requestId}] usuarios_app upsert falhou`, erroFlag);
    // Não bloqueia — modal de troca pode ser pulado só se a linha não existe.
  }

  revalidatePath("/app/fisioterapeutas");
  revalidatePath(`/app/fisioterapeutas/${params.fisioId}`);

  return { ok: true, dados: { email, senha } };
}

/**
 * Remove o acesso do fisio: deleta o usuário no Auth e limpa fisio.user_id.
 * Cascade da FK em usuarios_app apaga a linha correspondente.
 */
export async function removerAcessoDoFisio(
  fisioId: string,
): Promise<ResultadoAcao<{ removido: true }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    return erro<{ removido: true }>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para gerenciar acessos.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: fisio, error: erroBuscar } = await supabase
    .from("fisioterapeutas")
    .select("id, user_id")
    .eq("id", fisioId)
    .maybeSingle();
  if (erroBuscar || !fisio) {
    return erro<{ removido: true }>(
      "nao_encontrado",
      "Fisioterapeuta não encontrado.",
      requestId,
    );
  }
  if (!fisio.user_id) {
    return erro<{ removido: true }>(
      "estado_invalido",
      "Este fisio não tem acesso ao sistema.",
      requestId,
    );
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch (e) {
    console.error(`[req_id=${requestId}] removerAcessoDoFisio.admin_client`, e);
    return erro<{ removido: true }>(
      "erro_interno",
      `Serviço de autenticação indisponível (SUPABASE_SERVICE_ROLE_KEY ausente). Código: ${requestId}.`,
      requestId,
    );
  }
  const { error: erroDel } = await admin.auth.admin.deleteUser(fisio.user_id);
  if (erroDel) {
    console.error(`[req_id=${requestId}] removerAcessoDoFisio.deleteUser`, erroDel);
    return erro<{ removido: true }>(
      "erro_interno",
      `Não foi possível remover o acesso. Código: ${requestId}.`,
      requestId,
    );
  }

  await supabase
    .from("fisioterapeutas")
    .update({ user_id: null, atualizado_por: auth.sessao.usuarioId })
    .eq("id", fisioId);

  revalidatePath("/app/fisioterapeutas");
  revalidatePath(`/app/fisioterapeutas/${fisioId}`);
  return { ok: true, dados: { removido: true } };
}

/**
 * Trocar a senha no fluxo de primeiro login.
 * Chamado pelo próprio usuário autenticado (RLS garante que só altera a própria linha).
 */
export async function trocarSenhaPrimeiroLogin(
  novaSenha: string,
): Promise<ResultadoAcao<{ trocada: true }>> {
  const requestId = gerarRequestId();
  if (novaSenha.length < 8) {
    return erro<{ trocada: true }>(
      "validacao",
      "A senha deve ter ao menos 8 caracteres.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) {
    return erro<{ trocada: true }>(
      "nao_autenticado",
      "Sessão inválida.",
      requestId,
    );
  }

  const { error: erroUpdate } = await supabase.auth.updateUser({
    password: novaSenha,
  });
  if (erroUpdate) {
    console.error(`[req_id=${requestId}] trocarSenhaPrimeiroLogin.update`, erroUpdate);
    return erro<{ trocada: true }>(
      "erro_interno",
      `Não foi possível trocar a senha. Código: ${requestId}.`,
      requestId,
    );
  }

  const { error: erroFlag } = await supabase
    .from("usuarios_app")
    .update({
      precisa_trocar_senha: false,
      senha_definida_em: new Date().toISOString(),
    })
    .eq("usuario_id", user.user.id);
  if (erroFlag) {
    console.warn(`[req_id=${requestId}] usuarios_app update falhou`, erroFlag);
  }

  revalidatePath("/app", "layout");
  return { ok: true, dados: { trocada: true } };
}
