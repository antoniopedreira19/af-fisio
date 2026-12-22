import { Text, View } from "@react-pdf/renderer";

import { estilos } from "./estilos";

export type Exportador = {
  nome: string;
  crefito: string | null;
  papel: string;
};

const ROTULO_PAPEL: Record<string, string> = {
  recepcao: "Recepção",
  fisioterapeuta: "Fisioterapeuta",
  gestor: "Gestor",
  admin_tecnico: "Admin técnico",
};

function assinatura(exportador: Exportador, geradoEm: string): string {
  const quem = exportador.crefito
    ? `${exportador.nome} · CREFITO ${exportador.crefito}`
    : `${exportador.nome} (${ROTULO_PAPEL[exportador.papel] ?? exportador.papel})`;
  return `Exportado por ${quem} em ${geradoEm}`;
}

export function SecaoRodape({
  nomePaciente,
  exportador,
  geradoEm,
}: {
  nomePaciente: string;
  exportador: Exportador;
  geradoEm: string;
}) {
  return (
    <View style={estilos.rodape} fixed>
      <Text style={estilos.rodapeMarcaDagua}>
        Documento confidencial — LGPD · dados pessoais sensíveis
      </Text>
      <Text style={estilos.rodapeAssinatura}>
        {assinatura(exportador, geradoEm)}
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
