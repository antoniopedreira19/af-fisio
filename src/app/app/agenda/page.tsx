import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarConsultasDoDia } from "@/modules/scheduling/server/consulta-queries";
import { formatarHora, formatarDataCurta } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";

import { NavegacaoDia } from "./navegacao-dia";

export const metadata = { title: "Agenda — AF Fisio" };

function dataHojeBR(): string {
  const agora = new Date();
  const offset = agora.getTimezoneOffset();
  const local = new Date(agora.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

const CORES_STATUS: Record<string, string> = {
  agendada: "bg-slate-100 text-slate-700",
  confirmada: "bg-blue-100 text-blue-800",
  concluida: "bg-emerald-100 text-emerald-800",
  cancelada: "bg-rose-100 text-rose-800",
  falta: "bg-amber-100 text-amber-800",
};

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string }>;
}) {
  const auth = await autorizar("consultas.ler.todas");
  const authProprias = !auth.ok
    ? await autorizar("consultas.ler.proprias")
    : null;
  if (!auth.ok && (!authProprias || !authProprias.ok)) {
    if ((authProprias?.motivo ?? auth.motivo) === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const params = await searchParams;
  const data = params.data?.trim() || dataHojeBR();

  const sessao = auth.ok
    ? auth.sessao
    : authProprias!.ok
      ? authProprias!.sessao
      : null;
  if (!sessao) redirect("/app/sem-permissao");

  const todas = await listarConsultasDoDia(data);
  const semFisio = todas.filter((c) => !c.fisioterapeuta_id).length;
  const podeGerenciar = sessao.capacidades.has("consultas.gerenciar");

  return (
    <>
      <Topbar
        titulo="Agenda"
        descricao={formatarDataCurta(`${data}T12:00:00Z`)}
        acoes={
          podeGerenciar ? (
            <Button asChild>
              <Link href="/app/agenda/nova">
                <Plus className="size-4" /> Nova consulta
              </Link>
            </Button>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6 lg:p-8">
        <NavegacaoDia dataAtual={data} />

        {semFisio > 0 ? (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <strong>Precisam de atenção:</strong> {semFisio} consulta(s) de hoje
              sem fisioterapeuta atribuído.
            </div>
          </div>
        ) : null}

        {todas.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">
            Nenhuma consulta marcada para este dia.
            {podeGerenciar ? (
              <p className="mt-2 text-sm">
                Clique em "Nova consulta" para começar.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card">
            <ul className="divide-y">
              {todas.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/app/agenda/${c.id}`}
                    className="flex items-center gap-4 px-4 py-3 hover:bg-accent/40"
                  >
                    <div className="w-16 shrink-0 text-sm font-semibold tabular-nums">
                      {formatarHora(c.inicio_em)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">
                        {c.paciente?.nome_completo ?? "—"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {c.servico?.nome ?? "—"} ·{" "}
                        {c.fisioterapeuta?.nome_completo ?? (
                          <span className="text-amber-700">sem fisio</span>
                        )}
                      </div>
                    </div>
                    <div className="hidden text-sm tabular-nums text-muted-foreground sm:block">
                      {formatarMoeda(c.preco_cobrado)}
                    </div>
                    <Badge className={CORES_STATUS[c.status] ?? ""} variant="secondary">
                      {c.status}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </>
  );
}
