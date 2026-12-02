import type { CobrancaExpandida } from "@/modules/billing/server/cobranca-queries";
import type { PagamentoExpandido } from "@/modules/billing/server/pagamento-queries";
import type { Credito } from "@/modules/billing/server/credito-queries";
import type { PacoteExpandido } from "@/modules/packages/server/pacote-queries";

import { SeccaoFinanceiro } from "./seccao-financeiro";
import { SeccaoPacotes } from "./seccao-pacotes";

export function AbaFinanceiro({
  cobrancas,
  pagamentos,
  creditos,
  pacotes,
  pacienteId,
  podePagar,
}: {
  cobrancas: CobrancaExpandida[];
  pagamentos: PagamentoExpandido[];
  creditos: Credito[];
  pacotes: PacoteExpandido[];
  pacienteId: string;
  podePagar: boolean;
}) {
  return (
    <div className="space-y-6">
      <SeccaoPacotes pacotes={pacotes} pacienteId={pacienteId} podePagar={podePagar} />
      <SeccaoFinanceiro
        cobrancas={cobrancas}
        pagamentos={pagamentos}
        creditos={creditos}
      />
    </div>
  );
}
