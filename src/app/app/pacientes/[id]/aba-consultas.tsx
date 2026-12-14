import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";
import type { PacoteExpandido } from "@/modules/packages/server/pacote-queries";

import { SeccaoPacotes } from "./seccao-pacotes";
import { TabelaConsultasAvulsas } from "./tabela-consultas-avulsas";

export function AbaConsultas({
  consultas,
  pacotes,
  pacienteId,
  podePagar,
  podeGerenciar,
}: {
  consultas: ConsultaExpandida[];
  pacotes: PacoteExpandido[];
  pacienteId: string;
  podePagar: boolean;
  podeGerenciar: boolean;
}) {
  const avulsas = consultas.filter((c) => c.pacote_id === null);

  return (
    <div className="space-y-6">
      <SeccaoPacotes
        pacotes={pacotes}
        pacienteId={pacienteId}
        podePagar={podePagar}
        podeGerenciar={podeGerenciar}
      />
      <TabelaConsultasAvulsas consultas={avulsas} temPacotes={pacotes.length > 0} />
    </div>
  );
}
