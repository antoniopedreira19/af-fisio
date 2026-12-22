import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";

import type { Database } from "@/lib/supabase/database.types";
import { camposObrigatoriosPresentes } from "@/modules/clinic-config/domain/configuracao-validacao";
import type { ConfiguracaoClinica } from "@/modules/clinic-config/domain/configuracao-types";
import type { LogoCarregada } from "@/modules/clinic-config/server/carregar-logo-clinica";
import type { OpcoesExportPdf } from "@/modules/clinical/domain/export-pdf-schema";

import { DocumentoProntuario } from "../pdf/documento-prontuario";
import type { Exportador, FisioResponsavel } from "../pdf/secao-rodape";
import type { ItemOrdenado } from "../pdf/secao-evolucoes";

type Paciente = Database["public"]["Tables"]["pacientes"]["Row"];
type Prontuario = Database["public"]["Tables"]["prontuarios"]["Row"];
type Evolucao = Database["public"]["Tables"]["evolucoes"]["Row"];
type Consulta = Database["public"]["Tables"]["consultas"]["Row"];
type Fisioterapeuta = Database["public"]["Tables"]["fisioterapeutas"]["Row"];

export type DadosExportPdf = {
  clinica: ConfiguracaoClinica;
  logo: LogoCarregada | null;
  paciente: Paciente;
  prontuario: Prontuario;
  evolucoes: Evolucao[];
  consultas: Consulta[];
  fisios: Fisioterapeuta[];
  opcoes: OpcoesExportPdf;
  exportador: Exportador;
  fisioResponsavel: FisioResponsavel | null;
  geradoEm: string;
};

export type CodigoErroExportPdf =
  | "clinica_nao_configurada"
  | "falha_renderizacao";

export class ErroExportPdf extends Error {
  readonly codigo: CodigoErroExportPdf;
  constructor(codigo: CodigoErroExportPdf, mensagem?: string) {
    super(mensagem ?? codigo);
    this.codigo = codigo;
    this.name = "ErroExportPdf";
  }
}

function dentroDoPeriodo(
  inicio_em: string,
  de?: string,
  ate?: string,
): boolean {
  // `inicio_em` é timestamptz ISO; `de`/`ate` são YYYY-MM-DD.
  // Compara prefixo YYYY-MM-DD do início da consulta.
  const diaConsulta = inicio_em.slice(0, 10);
  if (de && diaConsulta < de) return false;
  if (ate && diaConsulta > ate) return false;
  return true;
}

function montarItensEvolucoes(dados: DadosExportPdf): ItemOrdenado[] {
  const consultasPorId = new Map<string, Consulta>(
    dados.consultas.map((c) => [c.id, c]),
  );
  const fisiosPorId = new Map<string, Fisioterapeuta>(
    dados.fisios.map((f) => [f.id, f]),
  );

  const itens: ItemOrdenado[] = [];
  for (const evolucao of dados.evolucoes) {
    if (evolucao.removido_em !== null) continue;
    const consulta = consultasPorId.get(evolucao.consulta_id);
    if (!consulta) continue;
    if (
      !dentroDoPeriodo(
        consulta.inicio_em,
        dados.opcoes.de,
        dados.opcoes.ate,
      )
    ) {
      continue;
    }
    const fisio = evolucao.autor_id
      ? fisiosPorId.get(evolucao.autor_id) ?? null
      : null;
    itens.push({ evolucao, consulta, fisio });
  }

  // Ordem crescente por consulta.inicio_em (coerente com /app/consultas)
  itens.sort((a, b) => a.consulta.inicio_em.localeCompare(b.consulta.inicio_em));

  return itens;
}

export async function exportarProntuarioPdf(
  dados: DadosExportPdf,
): Promise<Buffer> {
  if (!camposObrigatoriosPresentes(dados.clinica)) {
    throw new ErroExportPdf("clinica_nao_configurada");
  }

  const itensEvolucoes = montarItensEvolucoes(dados);

  try {
    const buffer = await renderToBuffer(
      DocumentoProntuario({
        clinica: dados.clinica,
        logo: dados.logo,
        paciente: dados.paciente,
        prontuario: dados.prontuario,
        itensEvolucoes,
        opcoes: dados.opcoes,
        exportador: dados.exportador,
        fisioResponsavel: dados.fisioResponsavel,
        geradoEm: dados.geradoEm,
      }),
    );
    return buffer;
  } catch (err) {
    if (err instanceof ErroExportPdf) throw err;
    throw new ErroExportPdf(
      "falha_renderizacao",
      err instanceof Error ? err.message : String(err),
    );
  }
}
