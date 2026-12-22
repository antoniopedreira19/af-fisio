import { NextRequest } from "next/server";

import { ehUuid } from "@/lib/utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientePorId } from "@/modules/patients/server/paciente-queries";
import { listarConsultasDoPaciente } from "@/modules/scheduling/server/consulta-queries";
import { temAcessoAoProntuario } from "@/modules/clinical/domain/acesso-prontuario";
import { buscarConfiguracaoClinica } from "@/modules/clinic-config/server/configuracao-queries";
import { carregarLogoClinica } from "@/modules/clinic-config/server/carregar-logo-clinica";
import { OpcoesExportPdfSchema } from "@/modules/clinical/domain/export-pdf-schema";
import { slugifyPaciente } from "@/modules/clinical/domain/slugify-paciente";
import { camposObrigatoriosPresentes } from "@/modules/clinic-config/domain/configuracao-validacao";
import {
  ErroExportPdf,
  exportarProntuarioPdf,
  type DadosExportPdf,
} from "@/modules/clinical/server/export-pdf";
import type { Database } from "@/lib/supabase/database.types";

const CAPACIDADES_EXPORTAR = [
  "prontuarios.exportar.vinculados",
  "prontuarios.exportar.todos",
] as const;

function temCapacidadeDeExportar(
  capacidades: ReadonlySet<string>,
): boolean {
  return CAPACIDADES_EXPORTAR.some((c) => capacidades.has(c));
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

type Fisio = Database["public"]["Tables"]["fisioterapeutas"]["Row"];

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export async function POST(request: NextRequest, ctx: Params): Promise<Response> {
  try {
    return await handlePost(request, ctx);
  } catch (err) {
    console.error("[export-pdf] erro nao tratado", err);
    return json(
      {
        codigo: "erro_interno",
        detalhe:
          err instanceof Error ? err.message : String(err),
      },
      500,
    );
  }
}

async function handlePost(request: NextRequest, ctx: Params): Promise<Response> {
  const sessao = await carregarSessaoAtual();
  if (!sessao) return json({ codigo: "sem_acesso" }, 403);
  if (sessao.papeis.length === 0) return json({ codigo: "sem_acesso" }, 403);

  // Defesa em profundidade: capacidade de exportar precede checagem de vínculo.
  if (!temCapacidadeDeExportar(sessao.capacidades)) {
    return json({ codigo: "sem_capacidade" }, 403);
  }

  const { id: pacienteId } = await ctx.params;
  if (!ehUuid(pacienteId)) {
    return json({ codigo: "paciente_nao_encontrado" }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ codigo: "invalido", erros: { "body": ["json invalido"] } }, 400);
  }
  const parsed = OpcoesExportPdfSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { codigo: "invalido", erros: parsed.error.format() },
      400,
    );
  }

  const paciente = await buscarPacientePorId(pacienteId);
  if (!paciente) return json({ codigo: "paciente_nao_encontrado" }, 404);

  const supabase = await createSupabaseServerClient();

  // Fisio do usuário logado (se aplicável)
  const { data: fisioLogado } = await supabase
    .from("fisioterapeutas")
    .select("id, nome_completo, registro_profissional")
    .eq("user_id", sessao.usuarioId)
    .maybeSingle();

  // Carrega consultas do paciente para verificar vínculo
  const consultasDoPaciente = await listarConsultasDoPaciente(pacienteId, 500);

  const temAcesso = temAcessoAoProntuario({
    papeis: [...sessao.papeis],
    fisioId: fisioLogado?.id ?? null,
    consultasDoPaciente: consultasDoPaciente.map((c) => ({
      fisioterapeuta_id: c.fisioterapeuta_id,
    })),
  });
  if (!temAcesso) return json({ codigo: "sem_acesso" }, 403);

  // Prontuário
  const { data: prontuario } = await supabase
    .from("prontuarios")
    .select("*")
    .eq("paciente_id", pacienteId)
    .maybeSingle();
  if (!prontuario) {
    return json({ codigo: "paciente_nao_encontrado" }, 404);
  }

  // Configuração da clínica — validada ANTES da auditoria pra não deixar
  // evento `export_pdf` em uma tentativa que não vai gerar PDF.
  let clinica;
  try {
    clinica = await buscarConfiguracaoClinica();
  } catch (err) {
    console.error("[export-pdf] falha ao buscar configuracao_clinica", err);
    return json({ codigo: "clinica_nao_configurada" }, 500);
  }
  if (!camposObrigatoriosPresentes(clinica)) {
    return json({ codigo: "clinica_nao_configurada" }, 500);
  }
  const logo = await carregarLogoClinica(clinica.logo_storage_path);

  // Auditoria LGPD — motivo = export_pdf. Insert só depois de confirmar
  // que o PDF *vai* ser gerado. RLS denial (42501) distingue de erro infra.
  const audit = await supabase.from("eventos_leitura_prontuario").insert({
    prontuario_id: prontuario.id,
    leitor_id: sessao.usuarioId,
    motivo: "export_pdf",
  });
  if (audit.error) {
    const rlsDenied =
      audit.error.code === "42501" ||
      audit.error.message?.toLowerCase().includes("row-level security");
    if (rlsDenied) {
      console.warn("[export-pdf] audit insert denied by RLS", audit.error);
      return json({ codigo: "sem_acesso" }, 403);
    }
    console.error("[export-pdf] audit insert infra failure", audit.error);
    return json({ codigo: "falha_auditoria" }, 500);
  }

  // Evoluções, consultas e fisios da linha do tempo
  const consultaIds = consultasDoPaciente.map((c) => c.id);
  const { data: evolucoesRaw } = consultaIds.length
    ? await supabase
        .from("evolucoes")
        .select("*")
        .in("consulta_id", consultaIds)
    : { data: [] as DadosExportPdf["evolucoes"] };

  const evolucoes = evolucoesRaw ?? [];

  const autorIds = Array.from(
    new Set(
      evolucoes
        .map((e) => e.autor_id)
        .filter((id): id is string => !!id),
    ),
  );
  const { data: fisiosRaw } = autorIds.length
    ? await supabase
        .from("fisioterapeutas")
        .select("*")
        .in("id", autorIds)
    : { data: [] as Fisio[] };
  const fisios = (fisiosRaw ?? []) as Fisio[];

  // Converte consultasDoPaciente (ConsultaExpandida) em Consulta pura
  // para o shape que exportarProntuarioPdf espera.
  const consultas = consultasDoPaciente.map((c) => c as unknown as DadosExportPdf["consultas"][number]);

  // Fisio responsável pelo paciente: prioridade
  //   (1) paciente.fisioterapeuta_dono_id
  //   (2) fisio com mais consultas com este paciente
  //   (3) fisio do usuário logado (fallback)
  let fisioResponsavelId: string | null =
    paciente.fisioterapeuta_dono_id ?? null;
  if (!fisioResponsavelId) {
    const contagem = new Map<string, number>();
    for (const c of consultasDoPaciente) {
      if (c.fisioterapeuta_id) {
        contagem.set(
          c.fisioterapeuta_id,
          (contagem.get(c.fisioterapeuta_id) ?? 0) + 1,
        );
      }
    }
    let maiorContagem = 0;
    for (const [id, qtd] of contagem) {
      if (qtd > maiorContagem) {
        maiorContagem = qtd;
        fisioResponsavelId = id;
      }
    }
  }

  let fisioResponsavel: {
    nome: string;
    crefito: string | null;
  } | null = null;
  if (fisioResponsavelId) {
    const { data: fisioResp } = await supabase
      .from("fisioterapeutas")
      .select("nome_completo, registro_profissional")
      .eq("id", fisioResponsavelId)
      .maybeSingle();
    if (fisioResp) {
      fisioResponsavel = {
        nome: fisioResp.nome_completo,
        crefito: fisioResp.registro_profissional ?? null,
      };
    }
  }

  // Exportador (quem gerou o PDF — vai no rodapé como auditoria)
  const exportador = {
    nome: fisioLogado?.nome_completo ?? sessao.email ?? "Usuário",
    crefito: fisioLogado?.registro_profissional ?? null,
    papel: sessao.papeis[0],
  };

  const geradoEm = new Date().toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  try {
    const buffer = await exportarProntuarioPdf({
      clinica,
      logo,
      paciente,
      prontuario,
      evolucoes,
      consultas,
      fisios,
      opcoes: parsed.data,
      exportador,
      fisioResponsavel,
      geradoEm,
    });

    const slug = slugifyPaciente(paciente.nome_completo);
    const yyyymmdd = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const filename = `prontuario-${slug}-${yyyymmdd}.pdf`;

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof ErroExportPdf) {
      return json({ codigo: err.codigo }, 500);
    }
    console.error("[export-pdf] falha de renderizacao", err);
    return json({ codigo: "falha_renderizacao" }, 500);
  }
}
