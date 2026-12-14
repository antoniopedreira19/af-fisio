import type { CobrancaExpandida } from "@/modules/billing/server/cobranca-queries";
import type { PagamentoExpandido } from "@/modules/billing/server/pagamento-queries";
import type { Credito } from "@/modules/billing/server/credito-queries";

import { SeccaoFinanceiro } from "./seccao-financeiro";

export function AbaFinanceiro({
  cobrancas,
  pagamentos,
  creditos,
}: {
  cobrancas: CobrancaExpandida[];
  pagamentos: PagamentoExpandido[];
  creditos: Credito[];
}) {
  return (
    <div className="space-y-6">
      <SeccaoFinanceiro
        cobrancas={cobrancas}
        pagamentos={pagamentos}
        creditos={creditos}
      />
    </div>
  );
}
