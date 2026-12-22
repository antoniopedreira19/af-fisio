import { Text, View } from "@react-pdf/renderer";

import { estilos } from "./estilos";
import { MarkdownParaPdf } from "./markdown-para-pdf";

export function SecaoAvaliacao({ corpo }: { corpo: string }) {
  const corpoTrim = (corpo ?? "").trim();
  return (
    <View>
      <Text style={estilos.tituloSecao}>Avaliação / plano</Text>
      {corpoTrim.length > 0 ? (
        <MarkdownParaPdf corpo={corpoTrim} />
      ) : (
        <Text style={estilos.placeholder}>— sem avaliação registrada —</Text>
      )}
    </View>
  );
}
