"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { AtualizarConfiguracaoClinicaInputSchema } from "@/modules/clinic-config/domain/configuracao-schema";
import {
  ID_CONFIGURACAO_CLINICA,
  type ConfiguracaoClinica,
} from "@/modules/clinic-config/domain/configuracao-types";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

const TIPOS_LOGO_PERMITIDOS = new Set(["image/png", "image/jpeg", "image/webp"]);
const TAMANHO_LOGO_MAX = 1024 * 1024; // 1MB

function extensaoDoMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/webp") return "webp";
  return "bin";
}

function erroDeValidacao<T>(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<T> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<T>("validacao", "Verifique os campos.", requestId, detalhes);
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (value instanceof File) continue;
    result[key] = value;
  }
  return result;
}

export async function atualizarConfiguracaoClinica(
  fd: FormData,
): Promise<ResultadoAcao<ConfiguracaoClinica>> {
  const requestId = gerarRequestId();

  const auth = await autorizar("clinica.configurar");
  if (!auth.ok) {
    return erro(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para configurar a clínica.",
      requestId,
    );
  }

  const parsed = AtualizarConfiguracaoClinicaInputSchema.safeParse(
    parseFormData(fd),
  );
  if (!parsed.success) return erroDeValidacao(parsed.error.issues, requestId);

  const supabase = await createSupabaseServerClient();

  // Upload opcional da logo
  let logoPath = parsed.data.logo_storage_path ?? null;
  const logoFile = fd.get("logo");
  if (logoFile instanceof File && logoFile.size > 0) {
    if (!TIPOS_LOGO_PERMITIDOS.has(logoFile.type)) {
      return erro(
        "validacao",
        "Logo deve ser PNG, JPG ou WEBP.",
        requestId,
        { logo: ["tipo de arquivo não suportado"] },
      );
    }
    if (logoFile.size > TAMANHO_LOGO_MAX) {
      return erro(
        "validacao",
        "Logo deve ter no máximo 1MB.",
        requestId,
        { logo: ["arquivo excede 1MB"] },
      );
    }
    const ext = extensaoDoMime(logoFile.type);
    const path = `clinica/logo.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("branding")
      .upload(path, logoFile, {
        upsert: true,
        contentType: logoFile.type,
        cacheControl: "60",
      });
    if (upErr) {
      console.error(`[req_id=${requestId}] upload logo`, upErr);
      return erro(
        "erro_interno",
        `Falha ao enviar logo. Código: ${requestId}.`,
        requestId,
      );
    }
    logoPath = path;
  }

  const { data, error } = await supabase
    .from("configuracao_clinica")
    .update({
      nome_fantasia: parsed.data.nome_fantasia ?? null,
      cnpj: parsed.data.cnpj ?? null,
      endereco_logradouro: parsed.data.endereco_logradouro ?? null,
      endereco_numero: parsed.data.endereco_numero ?? null,
      endereco_complemento: parsed.data.endereco_complemento ?? null,
      endereco_bairro: parsed.data.endereco_bairro ?? null,
      endereco_cidade: parsed.data.endereco_cidade ?? null,
      endereco_uf: parsed.data.endereco_uf ?? null,
      endereco_cep: parsed.data.endereco_cep ?? null,
      telefone: parsed.data.telefone ?? null,
      email: parsed.data.email ?? null,
      responsavel_tecnico_nome: parsed.data.responsavel_tecnico_nome ?? null,
      responsavel_tecnico_crefito:
        parsed.data.responsavel_tecnico_crefito ?? null,
      logo_storage_path: logoPath,
      atualizado_em: new Date().toISOString(),
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", ID_CONFIGURACAO_CLINICA)
    .eq("atualizado_em", parsed.data.atualizado_em)
    .select("*")
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] atualizarConfiguracaoClinica`, error);
    return erro(
      "erro_interno",
      `Erro ao salvar configuração. Código: ${requestId}.`,
      requestId,
    );
  }

  if (!data) {
    return erro(
      "conflito_atualizacao",
      "Configuração foi alterada por outro usuário. Recarregue a página.",
      requestId,
    );
  }

  revalidatePath("/app/configuracoes/clinica");
  return { ok: true, dados: data };
}
