import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleDollarSign, ChevronRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarCobrancasAbertas } from "@/modules/billing/server/cobranca-queries";
import { formatarMoeda } from "@/lib/money";
import { formatarDataCurta } from "@/lib/data-br";
import { cn } from "@/lib/utils";

import { FiltrosFinanceiro } from "./filtros";

export const metadata = { title: "Financeiro — AF Fisio" };

const CORES_STATUS: Record<string, string> = {
  aberta: "bg-slate-100 text-slate-700 border-slate-200",
  parcial: "bg-amber-100 text-amber-800 border-amber-200",
};

export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string; ate?: string; paciente?: string }>;
}) {
  const auth = await autorizar("cobrancas.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const params = await searchParams;
  const cobrancas = await listarCobrancasAbertas({
    de: params.de,
    ate: params.ate,
  });

  const filtradas = params.paciente
    ? cobrancas.filter((c) =>
        c.paciente?.nome_completo
          ?.toLowerCase()
          .includes(params.paciente!.toLowerCase()),
      )
    : cobrancas;

  return (
    <>
      <Topbar titulo="Financeiro" descricao="Cobranças abertas e parciais" />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 p-4 sm:p-6 lg:p-8">
        <FiltrosFinanceiro pacienteNome={params.paciente ?? ""} />

        {filtradas.length === 0 ? (
          <EmptyState
            icon={CircleDollarSign}
            titulo="Nenhuma cobrança aberta."
            descricao="Quando houver consultas pendentes de pagamento, elas aparecem aqui."
          />
        ) : (
          <ul className="space-y-2">
            {filtradas.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/app/agenda/${c.consulta_id}`}
                  className="group flex items-stretch gap-4 overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all hover:-translate-y-[1px] hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">
                        {c.paciente?.nome_completo ?? "—"}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {c.consulta?.servico?.nome ?? "—"} ·{" "}
                        {c.consulta?.inicio_em
                          ? formatarDataCurta(c.consulta.inicio_em)
                          : "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-sm tabular-nums">
                        {formatarMoeda(Number(c.valor_alocado))} /{" "}
                        {formatarMoeda(Number(c.valor))}
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "border px-2 text-[11px] font-medium capitalize",
                          c.status ? CORES_STATUS[c.status] ?? "" : "",
                        )}
                      >
                        {c.status}
                      </Badge>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
