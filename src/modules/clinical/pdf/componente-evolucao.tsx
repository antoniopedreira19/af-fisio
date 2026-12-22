import { Text, View } from "@react-pdf/renderer";

import { estilos } from "./estilos";
import { MarkdownParaPdf } from "./markdown-para-pdf";

export function ComponenteEvolucao({
  data,
  fisioNome,
  corpo,
}: {
  data: string;
  fisioNome: string;
  corpo: string;
}) {
  const corpoTrim = (corpo ?? "").trim();
  return (
    <View style={estilos.cardEvolucao} wrap={false}>
      <View style={estilos.cardEvolucaoHeader}>
        <Text style={estilos.cardEvolucaoData}>{data}</Text>
        <Text style={estilos.cardEvolucaoFisio}>Dr(a). {fisioNome}</Text>
      </View>
      {corpoTrim.length > 0 ? (
        <MarkdownParaPdf corpo={corpoTrim} />
      ) : (
        <Text style={estilos.placeholder}>⚠ Pendente de preenchimento</Text>
      )}
    </View>
  );
}
