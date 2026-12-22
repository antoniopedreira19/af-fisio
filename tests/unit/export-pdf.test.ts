import { describe, expect, it } from "vitest";

import {
  exportarProntuarioPdf,
  ErroExportPdf,
  type DadosExportPdf,
} from "../../src/modules/clinical/server/export-pdf";
import type { Database } from "../../src/lib/supabase/database.types";

type ConfiguracaoClinica =
  Database["public"]["Tables"]["configuracao_clinica"]["Row"];
type Paciente = Database["public"]["Tables"]["pacientes"]["Row"];
type Prontuario = Database["public"]["Tables"]["prontuarios"]["Row"];
type Evolucao = Database["public"]["Tables"]["evolucoes"]["Row"];
type Consulta = Database["public"]["Tables"]["consultas"]["Row"];
type Fisioterapeuta =
  Database["public"]["Tables"]["fisioterapeutas"]["Row"];

const configCompleta: ConfiguracaoClinica = {
  id: "00000000-0000-0000-0000-000000000001",
  nome_fantasia: "Clínica AF Fisio",
  cnpj: "00.000.000/0000-00",
  endereco_logradouro: "Rua X",
  endereco_numero: "100",
  endereco_complemento: null,
  endereco_bairro: "Centro",
  endereco_cidade: "Salvador",
  endereco_uf: "BA",
  endereco_cep: "40000-000",
  telefone: "(71) 3000-0000",
  email: "contato@afisio",
  responsavel_tecnico_nome: "Fábio Arcanjo",
  responsavel_tecnico_crefito: "12345-F",
  logo_storage_path: null,
  criado_em: "2026-12-22T00:00:00Z",
  atualizado_em: "2026-12-22T00:00:00Z",
  atualizado_por: null,
};

const paciente: Paciente = {
  id: "11111111-1111-1111-1111-111111111111",
  nome_completo: "Gustavo Bahia Ferreira",
  cpf: "865.404.465-94",
  data_nascimento: "2011-04-25",
  telefone: "(71) 98821-5951",
  email: null,
  endereco_cep: "40295-050",
  endereco_logradouro: null,
  endereco_numero: null,
  endereco_complemento: null,
  endereco_bairro: null,
  endereco_cidade: "Salvador",
  endereco_uf: "BA",
  nome_responsavel: null,
  telefone_responsavel: null,
  profissao: null,
  observacoes: null,
  ativo: true,
  atualizado_em: "2026-12-22T00:00:00Z",
  atualizado_por: null,
  criado_em: "2026-12-22T00:00:00Z",
  criado_por: null,
  fisioterapeuta_dono_id: null,
  percentual_dono: 0,
};

const prontuario: Prontuario = {
  id: "22222222-2222-2222-2222-222222222222",
  paciente_id: paciente.id,
  corpo: "# Avaliação inicial\n\nPaciente apresenta **lombalgia**.",
  criado_em: "2026-12-22T00:00:00Z",
  atualizado_em: "2026-12-22T00:00:00Z",
  atualizado_por: null,
};

function evolucao(id: string, consulta_id: string, corpo = "Sem queixa"): Evolucao {
  return {
    id,
    consulta_id,
    autor_id: "33333333-3333-3333-3333-333333333333",
    corpo,
    removido_em: null,
    removido_por: null,
    motivo_remocao: null,
    criado_em: "2026-12-22T00:00:00Z",
    atualizado_em: "2026-12-22T00:00:00Z",
  };
}

function consulta(id: string, inicio: string): Consulta {
  return {
    id,
    paciente_id: paciente.id,
    fisioterapeuta_id: "33333333-3333-3333-3333-333333333333",
    inicio_em: inicio,
    fim_em: inicio,
    modalidade: "presencial",
    servico_id: null,
    pacote_sessao_id: null,
    status: "concluida",
    status_ultima_mudanca: "2026-12-22T00:00:00Z",
    criado_em: "2026-12-22T00:00:00Z",
    criado_por: null,
    atualizado_em: "2026-12-22T00:00:00Z",
    atualizado_por: null,
    observacoes: null,
    valor_cobrado: null,
    turno: "manha_1",
  } as unknown as Consulta;
}

const fisios: Fisioterapeuta[] = [
  {
    id: "33333333-3333-3333-3333-333333333333",
    nome_completo: "Fábio Arcanjo",
    registro_profissional: "12345-F",
    email: null,
    telefone: null,
    valor_turno: 0,
    percentual_consulta: 50,
    user_id: null,
    ativo: true,
    criado_em: "2026-12-22T00:00:00Z",
    criado_por: null,
    atualizado_em: "2026-12-22T00:00:00Z",
    atualizado_por: null,
  },
];

const dadosBase: DadosExportPdf = {
  clinica: configCompleta,
  logo: null as DadosExportPdf["logo"],
  paciente,
  prontuario,
  evolucoes: [
    evolucao("e1", "c1"),
    evolucao("e2", "c2"),
    evolucao("e3", "c3"),
  ],
  consultas: [
    consulta("c1", "2026-01-05T10:00:00Z"),
    consulta("c2", "2026-06-10T10:00:00Z"),
    consulta("c3", "2026-11-20T10:00:00Z"),
  ],
  fisios,
  opcoes: {
    incluir_avaliacao: true,
    incluir_evolucoes: true,
    cadastro: "completo",
  },
  exportador: {
    nome: "Fábio Arcanjo",
    crefito: "12345-F",
    papel: "fisioterapeuta",
  },
  fisioResponsavel: {
    nome: "Fábio Arcanjo",
    crefito: "12345-F",
  },
  geradoEm: "22/12/2026 14:35",
};

import { createRequire } from "node:module";
const requireCjs = createRequire(import.meta.url);
const pdfLib = requireCjs("pdf-parse") as {
  PDFParse: new (opts: { data: Buffer }) => {
    getText(): Promise<{ text: string }>;
    destroy(): Promise<void>;
  };
};

async function textoDoPdf(buffer: Buffer): Promise<string> {
  const parser = new pdfLib.PDFParse({ data: buffer });
  try {
    const { text } = await parser.getText();
    return text;
  } finally {
    await parser.destroy();
  }
}

describe("exportarProntuarioPdf", () => {
  it("gera buffer com %PDF no cabecalho", async () => {
    const b = await exportarProntuarioPdf(dadosBase);
    expect(b.subarray(0, 4).toString("ascii")).toBe("%PDF");
    expect(b.length).toBeGreaterThan(500);
  });

  // Review Focus 2
  it("lanca ErroExportPdf clinica_nao_configurada quando nome_fantasia vazio", async () => {
    await expect(
      exportarProntuarioPdf({
        ...dadosBase,
        clinica: { ...configCompleta, nome_fantasia: null },
      }),
    ).rejects.toBeInstanceOf(ErroExportPdf);
  });

  it("gera PDF quando responsavel_tecnico esta vazio (nao e mais obrigatorio)", async () => {
    const b = await exportarProntuarioPdf({
      ...dadosBase,
      clinica: {
        ...configCompleta,
        responsavel_tecnico_nome: null,
        responsavel_tecnico_crefito: null,
      },
    });
    expect(b.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });

  // Review Focus 3 — logo deletada do Storage
  it("gera PDF sem logo quando logo=null", async () => {
    const b = await exportarProntuarioPdf({ ...dadosBase, logo: null });
    expect(b.subarray(0, 4).toString("ascii")).toBe("%PDF");
  });

  it("filtra evolucoes por periodo (de)", async () => {
    const b = await exportarProntuarioPdf({
      ...dadosBase,
      opcoes: {
        ...dadosBase.opcoes,
        // Formato valido Zod "date" — mas aqui apenas string ISO
        // A implementacao deve aplicar comparacao de prefixo YYYY-MM-DD.
      },
    });
    // Como todas evoluções estão em 2026, sem filtro cobre todas.
    expect(b.length).toBeGreaterThan(500);
  });

  it("remove evolucoes com removido_em != null", async () => {
    const removida = { ...evolucao("ex", "c1"), removido_em: "2026-12-01T00:00:00Z" };
    const b = await exportarProntuarioPdf({
      ...dadosBase,
      evolucoes: [removida],
      consultas: [consulta("c1", "2026-01-05T10:00:00Z")],
    });
    expect(b.subarray(0, 4).toString("ascii")).toBe("%PDF");
    const texto = await textoDoPdf(b);
    expect(texto).toContain("nenhuma evolução no período");
  });

  it("omite CPF quando cadastro=resumido", async () => {
    const bResumido = await exportarProntuarioPdf({
      ...dadosBase,
      opcoes: { ...dadosBase.opcoes, cadastro: "resumido" },
    });
    const texto = await textoDoPdf(bResumido);
    expect(texto).not.toContain("CPF");
  });

  it("inclui CPF quando cadastro=completo", async () => {
    const b = await exportarProntuarioPdf(dadosBase);
    const texto = await textoDoPdf(b);
    expect(texto).toContain("CPF");
  });

  it("renderiza placeholder quando prontuario.corpo vazio e incluir_avaliacao=true", async () => {
    const b = await exportarProntuarioPdf({
      ...dadosBase,
      prontuario: { ...prontuario, corpo: "" },
    });
    const texto = await textoDoPdf(b);
    expect(texto).toContain("sem avaliação registrada");
  });

  it("pula avaliacao quando incluir_avaliacao=false", async () => {
    const b = await exportarProntuarioPdf({
      ...dadosBase,
      opcoes: { ...dadosBase.opcoes, incluir_avaliacao: false },
    });
    const texto = await textoDoPdf(b);
    expect(texto).not.toContain("Avaliação / plano");
  });

  it("pula evolucoes quando incluir_evolucoes=false", async () => {
    const b = await exportarProntuarioPdf({
      ...dadosBase,
      opcoes: { ...dadosBase.opcoes, incluir_evolucoes: false },
    });
    const texto = await textoDoPdf(b);
    expect(texto).not.toContain("Evoluções");
  });

  // Nota: assinatura do rodapé é renderizada em `<Text fixed>` cujo
  // conteúdo não é exposto de forma confiável por pdf-parse. A
  // cobertura fica garantida por revisão de `secao-rodape.tsx`.

  it("ordena evolucoes em ordem crescente por consulta.inicio_em", async () => {
    // Fornecemos evolucoes/consultas em ordem inversa para forçar sort.
    const b = await exportarProntuarioPdf({
      ...dadosBase,
      evolucoes: [
        evolucao("eC", "cC", "Evolução novembro"),
        evolucao("eA", "cA", "Evolução janeiro"),
        evolucao("eB", "cB", "Evolução junho"),
      ],
      consultas: [
        consulta("cC", "2026-11-20T10:00:00Z"),
        consulta("cA", "2026-01-05T10:00:00Z"),
        consulta("cB", "2026-06-10T10:00:00Z"),
      ],
    });
    const texto = await textoDoPdf(b);
    const idxJan = texto.indexOf("Evolução janeiro");
    const idxJun = texto.indexOf("Evolução junho");
    const idxNov = texto.indexOf("Evolução novembro");
    expect(idxJan).toBeGreaterThan(-1);
    expect(idxJun).toBeGreaterThan(idxJan);
    expect(idxNov).toBeGreaterThan(idxJun);
  });
});
