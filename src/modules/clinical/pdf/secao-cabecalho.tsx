import { Image, Text, View } from "@react-pdf/renderer";

import type { ConfiguracaoClinica } from "@/modules/clinic-config/domain/configuracao-types";
import type { LogoCarregada } from "@/modules/clinic-config/server/carregar-logo-clinica";

import { estilos } from "./estilos";

function formatarEndereco(c: ConfiguracaoClinica): string {
  const linhaLogradouro = [c.endereco_logradouro, c.endereco_numero]
    .filter(Boolean)
    .join(", ");
  const comp = c.endereco_complemento ? ` — ${c.endereco_complemento}` : "";
  const bairro = c.endereco_bairro ? ` · ${c.endereco_bairro}` : "";
  const cidade = [c.endereco_cidade, c.endereco_uf].filter(Boolean).join("/");
  const cep = c.endereco_cep ? ` · CEP ${c.endereco_cep}` : "";
  const parte1 = `${linhaLogradouro}${comp}${bairro}`.trim();
  const parte2 = `${cidade}${cep}`.trim();
  return [parte1, parte2].filter(Boolean).join(" · ");
}

export function SecaoCabecalho({
  clinica,
  logo,
}: {
  clinica: ConfiguracaoClinica;
  logo: LogoCarregada | null;
}) {
  const endereco = formatarEndereco(clinica);
  const contato = [
    clinica.telefone ? `Tel.: ${clinica.telefone}` : null,
    clinica.email,
    clinica.cnpj ? `CNPJ ${clinica.cnpj}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={estilos.cabecalho} fixed>
      {logo ? (
        // Formato detectado por magic bytes pelo React-PDF — cobre png/jpg/webp
        // sem depender de `format` (que não aceita 'webp' no typing atual).
        <Image
          src={Buffer.from(logo.bytes)}
          style={estilos.cabecalhoLogo}
        />
      ) : null}
      <View style={estilos.cabecalhoTextos}>
        <Text style={estilos.cabecalhoNomeClinica}>
          {clinica.nome_fantasia ?? "—"}
        </Text>
        {endereco ? (
          <Text style={estilos.cabecalhoLinha}>{endereco}</Text>
        ) : null}
        {contato ? (
          <Text style={estilos.cabecalhoLinha}>{contato}</Text>
        ) : null}
      </View>
    </View>
  );
}
