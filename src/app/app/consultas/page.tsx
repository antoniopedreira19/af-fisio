import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList, Package } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  listarConsultasPaginadas,
  type StatusConsulta,
  type StatusPagamento,
} from "@/modules/scheduling/server/consulta-queries";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";
import { formatarMoeda } from "@/lib/money";
import { formatarDataCurta, formatarHora } from "@/lib/data-br";
import { cn } from "@/lib/utils";

import { FiltrosConsultas } from "./filtros";
import { Paginacao } from "./paginacao";

export const metadata = { title: "Consultas — AF Fisio" };

const CORES_STATUS: Record<string, string> = {
  agendada: "bg-slate-100 text-slate-700 border-slate-200",
  confirmada: "bg-sky-100 text-sky-800 border-sky-200",
  concluida: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelada: "bg-rose-100 text-rose-800 border-rose-200",
  falta: "bg-amber-100 text-amber-800 border-amber-200",
};

const ROTULO_STATUS: Record<string, string> = {
  agendada: "Agendada",
  confirmada: "Confirmada",
  concluida: "Concluída",
  cancelada: "Cancelada",
  falta: "Falta",
};

const CORES_PAGAMENTO: Record<string, string> = {
  aberta: "bg-slate-100 text-slate-700 border-slate-200",
  parcial: "bg-amber-100 text-amber-800 border-amber-200",
  quitada: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelada: "bg-rose-100 text-rose-800 border-rose-200",
};

const ROTULO_PAGAMENTO: Record<string, string> = {
  aberta: "Aberta",
  parcial: "Parcial",
  quitada: "Quitada",
  cancelada: "Cancelada",
};

const STATUS_VALIDOS: ReadonlyArray<StatusConsulta> = [
  "agendada",
  "confirmada",
  "concluida",
  "cancelada",
  "falta",
];
const PAGAMENTO_VALIDOS: ReadonlyArray<StatusPagamento> = [
  "aberta",
  "parcial",
  "quitada",
  "cancelada",
];

function paramArray<T extends string>(
  valor: string | string[] | undefined,
  validos: ReadonlyArray<T>,
): T[] {
  const arr = Array.isArray(valor) ? valor : valor ? [valor] : [];
  const permitidos = new Set<string>(validos);
  return arr.filter((x): x is T => permitidos.has(x));
}

export default async function ConsultasPage({
  searchParams,
}: {
  searchParams: Promise<{
    de?: string;
    ate?: string;
    paciente?: string;
    status?: string | string[];
    pagamento?: string | string[];
    fisio_id?: string;
    pagina?: string;
  }>;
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
  const status = paramArray(params.status, STATUS_VALIDOS);
  const pagamento = paramArray(params.pagamento, PAGAMENTO_VALIDOS);
  const pagina = Math.max(1, Number(params.pagina) || 1);
  const POR_PAGINA = 50;

  const [resultado, fisioterapeutas] = await Promise.all([
    listarConsultasPaginadas({
      de: params.de?.trim() || undefined,
      ate: params.ate?.trim() || undefined,
      paciente: params.paciente?.trim() || undefined,
      status: status.length > 0 ? status : undefined,
      pagamento: pagamento.length > 0 ? pagamento : undefined,
      fisioterapeuta_id: params.fisio_id?.trim() || undefined,
      pagina,
      por_pagina: POR_PAGINA,
    }),
    listarFisioterapeutas({ incluirInativos: true }),
  ]);

  return (
    <>
      <Topbar
        titulo="Consultas"
        descricao="Histórico e consultas marcadas, com filtros."
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 p-4 sm:p-6 lg:p-8">
        <FiltrosConsultas
          valores={{
            de: params.de ?? "",
            ate: params.ate ?? "",
            paciente: params.paciente ?? "",
            status,
            pagamento,
            fisio_id: params.fisio_id ?? "",
          }}
          fisioterapeutas={fisioterapeutas.map((f) => ({
            id: f.id,
            nome: f.nome_completo,
          }))}
        />

        {resultado.itens.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            titulo="Nenhuma consulta encontrada."
            descricao="Ajuste os filtros para ampliar a busca."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className="w-[160px]">Data / Hora</TableHead>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Fisioterapeuta</TableHead>
                  <TableHead>Serviço</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="w-[120px]">Status</TableHead>
                  <TableHead className="w-[120px]">Pagamento</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {resultado.itens.map((c) => (
                  <TableRow key={c.id} className="cursor-pointer">
                    <TableCell className="p-0">
                      <Link
                        href={`/app/agenda/${c.id}`}
                        className="block px-4 py-3"
                      >
                        <div className="font-medium tabular-nums">
                          {formatarDataCurta(c.inicio_em)}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {formatarHora(c.inicio_em)}–{formatarHora(c.fim_em)}
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell className="p-0">
                      <Link
                        href={`/app/agenda/${c.id}`}
                        className="flex items-center gap-1.5 px-4 py-3"
                      >
                        <span className="font-medium">
                          {c.paciente?.nome_completo ?? "—"}
                        </span>
                        {c.pacote ? (
                          <Package
                            className="size-3.5 text-muted-foreground"
                            aria-label={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total}`}
                          />
                        ) : null}
                      </Link>
                    </TableCell>
                    <TableCell className="p-0">
                      <Link
                        href={`/app/agenda/${c.id}`}
                        className="block px-4 py-3"
                      >
                        {c.fisioterapeuta?.nome_completo ?? (
                          <span className="text-amber-700">sem fisio</span>
                        )}
                      </Link>
                    </TableCell>
                    <TableCell className="p-0">
                      <Link
                        href={`/app/agenda/${c.id}`}
                        className="block px-4 py-3"
                      >
                        {c.servico?.nome ?? "—"}
                      </Link>
                    </TableCell>
                    <TableCell className="p-0 text-right">
                      <Link
                        href={`/app/agenda/${c.id}`}
                        className="block px-4 py-3 font-mono tabular-nums"
                      >
                        {formatarMoeda(c.preco_cobrado)}
                      </Link>
                    </TableCell>
                    <TableCell className="p-0">
                      <Link
                        href={`/app/agenda/${c.id}`}
                        className="block px-4 py-3"
                      >
                        <Badge
                          variant="outline"
                          className={cn(
                            "border px-2 text-[11px] font-medium",
                            CORES_STATUS[c.status] ?? "",
                          )}
                        >
                          {ROTULO_STATUS[c.status] ?? c.status}
                        </Badge>
                      </Link>
                    </TableCell>
                    <TableCell className="p-0">
                      <Link
                        href={`/app/agenda/${c.id}`}
                        className="block px-4 py-3"
                      >
                        {c.cobranca_status ? (
                          <Badge
                            variant="outline"
                            className={cn(
                              "border px-2 text-[11px] font-medium",
                              CORES_PAGAMENTO[c.cobranca_status] ?? "",
                            )}
                          >
                            {ROTULO_PAGAMENTO[c.cobranca_status] ?? c.cobranca_status}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Paginacao
          pagina={resultado.pagina}
          totalPaginas={resultado.total_paginas}
          total={resultado.total}
          porPagina={resultado.por_pagina}
        />
      </main>
    </>
  );
}
