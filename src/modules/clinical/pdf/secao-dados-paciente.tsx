import { Text, View } from "@react-pdf/renderer";

import type { Database } from "@/lib/supabase/database.types";

import { estilos } from "./estilos";

type Paciente = Database["public"]["Tables"]["pacientes"]["Row"];

type Props = {
  paciente: Paciente;
  cadastro: "completo" | "resumido";
};

function campoOuTraco(v: string | null | undefined): string {
  if (!v) return "—";
  const trim = v.trim();
  return trim.length === 0 ? "—" : trim;
}

function formatarData(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR");
}

function formatarEndereco(p: Paciente): string {
  const l = [p.endereco_logradouro, p.endereco_numero]
    .filter(Boolean)
    .join(", ");
  const comp = p.endereco_complemento ? ` — ${p.endereco_complemento}` : "";
  const bairro = p.endereco_bairro ? ` · ${p.endereco_bairro}` : "";
  const cidade = [p.endereco_cidade, p.endereco_uf].filter(Boolean).join("/");
  const cep = p.endereco_cep ? ` · CEP ${p.endereco_cep}` : "";
  const parte1 = `${l}${comp}${bairro}`.trim();
  const parte2 = `${cidade}${cep}`.trim();
  const full = [parte1, parte2].filter(Boolean).join(" · ");
  return full.length > 0 ? full : "—";
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={estilos.grid2Item}>
      <Text style={estilos.campoRotulo}>{rotulo}</Text>
      <Text style={estilos.campoValor}>{valor}</Text>
    </View>
  );
}

export function SecaoDadosPaciente({ paciente, cadastro }: Props) {
  return (
    <View>
      <Text style={estilos.tituloPaciente}>{paciente.nome_completo}</Text>
      <Text style={estilos.subtituloPaciente}>
        Data de nascimento: {formatarData(paciente.data_nascimento)}
        {" · "}
        Telefone: {campoOuTraco(paciente.telefone)}
      </Text>

      <Text style={estilos.tituloSecao}>Dados cadastrais</Text>

      <View style={estilos.grid2}>
        {cadastro === "completo" ? (
          <Campo rotulo="CPF" valor={campoOuTraco(paciente.cpf)} />
        ) : null}
        <Campo rotulo="Profissão" valor={campoOuTraco(paciente.profissao)} />
        <Campo rotulo="E-mail" valor={campoOuTraco(paciente.email)} />
        {paciente.nome_responsavel ? (
          <>
            <Campo
              rotulo="Responsável"
              valor={campoOuTraco(paciente.nome_responsavel)}
            />
            <Campo
              rotulo="Telefone do responsável"
              valor={campoOuTraco(paciente.telefone_responsavel)}
            />
          </>
        ) : null}
        {cadastro === "completo" ? (
          <View style={{ width: "100%", marginBottom: 4 }}>
            <Text style={estilos.campoRotulo}>Endereço</Text>
            <Text style={estilos.campoValor}>{formatarEndereco(paciente)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
