import { Document, Page } from "@react-pdf/renderer";

import type { Database } from "@/lib/supabase/database.types";
import type { ConfiguracaoClinica } from "@/modules/clinic-config/domain/configuracao-types";
import type { LogoCarregada } from "@/modules/clinic-config/server/carregar-logo-clinica";

import { estilos } from "./estilos";
import { SecaoCabecalho } from "./secao-cabecalho";
import {
  SecaoRodape,
  type Exportador,
  type FisioResponsavel,
} from "./secao-rodape";
import { SecaoDadosPaciente } from "./secao-dados-paciente";
import { SecaoAvaliacao } from "./secao-avaliacao";
import { SecaoEvolucoes, type ItemOrdenado } from "./secao-evolucoes";

type Paciente = Database["public"]["Tables"]["pacientes"]["Row"];
type Prontuario = Database["public"]["Tables"]["prontuarios"]["Row"];

export type DocumentoProntuarioProps = {
  clinica: ConfiguracaoClinica;
  logo: LogoCarregada | null;
  paciente: Paciente;
  prontuario: Prontuario;
  itensEvolucoes: ItemOrdenado[];
  opcoes: {
    incluir_avaliacao: boolean;
    incluir_evolucoes: boolean;
    cadastro: "completo" | "resumido";
  };
  exportador: Exportador;
  fisioResponsavel: FisioResponsavel | null;
  geradoEm: string;
};

export function DocumentoProntuario(props: DocumentoProntuarioProps) {
  const {
    clinica,
    logo,
    paciente,
    prontuario,
    itensEvolucoes,
    opcoes,
    exportador,
    fisioResponsavel,
    geradoEm,
  } = props;

  return (
    <Document
      title={`Prontuário — ${paciente.nome_completo}`}
      author={exportador.nome}
      creator="AF Fisio"
      producer="AF Fisio"
      subject="Prontuário clínico"
    >
      <Page size="A4" style={estilos.pagina}>
        <SecaoCabecalho clinica={clinica} logo={logo} />
        <SecaoRodape
          nomePaciente={paciente.nome_completo}
          exportador={exportador}
          fisioResponsavel={fisioResponsavel}
          geradoEm={geradoEm}
        />

        <SecaoDadosPaciente
          paciente={paciente}
          cadastro={opcoes.cadastro}
        />

        {opcoes.incluir_avaliacao ? (
          <SecaoAvaliacao corpo={prontuario.corpo} />
        ) : null}

        {opcoes.incluir_evolucoes ? (
          <SecaoEvolucoes itens={itensEvolucoes} />
        ) : null}
      </Page>
    </Document>
  );
}
