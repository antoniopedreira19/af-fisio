import { Text, View } from "@react-pdf/renderer";

import { estilos } from "./estilos";

export type Exportador = {
  nome: string;
  crefito: string | null;
  papel: string;
};

export type FisioResponsavel = {
  nome: string;
  crefito: string | null;
};

const ROTULO_PAPEL: Record<string, string> = {
  recepcao: "Recepção",
  fisioterapeuta: "Fisioterapeuta",
  gestor: "Gestor",
  admin_tecnico: "Admin técnico",
};

function linhaResponsavel(fisio: FisioResponsavel): string {
  const nome = fisio.nome;
  const crefito = fisio.crefito ? ` · CREFITO ${fisio.crefito}` : "";
  return `Fisioterapeuta responsável: ${nome}${crefito}`;
}

function linhaExportador(exportador: Exportador, geradoEm: string): string {
  const quem = exportador.crefito
    ? `${exportador.nome} · CREFITO ${exportador.crefito}`
    : `${exportador.nome} (${ROTULO_PAPEL[exportador.papel] ?? exportador.papel})`;
  return `Exportado por ${quem} em ${geradoEm}`;
}

export function SecaoRodape({
  nomePaciente,
  exportador,
  fisioResponsavel,
  geradoEm,
}: {
  nomePaciente: string;
  exportador: Exportador;
  fisioResponsavel: FisioResponsavel | null;
  geradoEm: string;
}) {
  return (
    <View style={estilos.rodape} fixed>
      <Text style={estilos.rodapeMarcaDagua}>
        Documento confidencial — LGPD · dados pessoais sensíveis
      </Text>
      {fisioResponsavel ? (
        <Text style={estilos.rodapeAssinatura}>
          {linhaResponsavel(fisioResponsavel)}
        </Text>
      ) : null}
      <Text style={estilos.rodapeAssinatura}>
        {linhaExportador(exportador, geradoEm)}
      </Text>
      <Text
        style={estilos.rodapePagina}
        render={({ pageNumber, totalPages }) =>
          `${nomePaciente} · Página ${pageNumber} de ${totalPages}`
        }
      />
    </View>
  );
}
