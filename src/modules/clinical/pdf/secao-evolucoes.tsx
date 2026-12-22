import { Text, View } from "@react-pdf/renderer";

import type { Database } from "@/lib/supabase/database.types";

import { estilos } from "./estilos";
import { ComponenteEvolucao } from "./componente-evolucao";

type Evolucao = Database["public"]["Tables"]["evolucoes"]["Row"];
type Consulta = Database["public"]["Tables"]["consultas"]["Row"];
type Fisioterapeuta = Database["public"]["Tables"]["fisioterapeutas"]["Row"];

type ItemOrdenado = {
  evolucao: Evolucao;
  consulta: Consulta;
  fisio: Fisioterapeuta | null;
};

function formatarDataConsulta(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SecaoEvolucoes({ itens }: { itens: ItemOrdenado[] }) {
  return (
    <View>
      <Text style={estilos.tituloSecao}>Evoluções</Text>
      {itens.length === 0 ? (
        <Text style={estilos.placeholder}>— nenhuma evolução no período —</Text>
      ) : (
        itens.map(({ evolucao, consulta, fisio }) => (
          <ComponenteEvolucao
            key={evolucao.id}
            data={formatarDataConsulta(consulta.inicio_em)}
            fisioNome={fisio?.nome_completo ?? "Fisioterapeuta"}
            corpo={evolucao.corpo}
          />
        ))
      )}
    </View>
  );
}

export type { ItemOrdenado };
