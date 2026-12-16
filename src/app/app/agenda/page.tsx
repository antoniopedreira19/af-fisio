import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AlertCallout } from "@/components/ui/alert-callout";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  inicioDaSemanaBR,
  listarConsultasDaSemana,
} from "@/modules/scheduling/server/consulta-queries";

import { CalendarioSemana } from "./calendario-semana";
import { NavegacaoDia } from "./navegacao-dia";

export const metadata = { title: "Agenda — AF Fisio" };

function dataHojeBR(): string {
  const agora = new Date();
  const offset = agora.getTimezoneOffset();
  const local = new Date(agora.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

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

  const sessao = auth.ok
    ? auth.sessao
    : authProprias!.ok
      ? authProprias!.sessao
      : null;
  if (!sessao) redirect("/app/sem-permissao");

  const params = await searchParams;
  const data = params.data?.trim() || dataHojeBR();

  const todas = await listarConsultasDaSemana(data);
  const inicioSemana = inicioDaSemanaBR(data);
  const semFisio = todas.filter((c) => !c.fisioterapeuta_id).length;
  const podeGerenciar = sessao.capacidades.has("consultas.gerenciar");

  return (
    <>
      <Topbar
        titulo="Agenda"
        descricao="Visão semanal — clique em uma consulta para abrir."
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
      <main className="mx-auto w-full max-w-[1400px] space-y-5 p-4 sm:p-6 lg:p-8">
        <NavegacaoDia dataAtual={data} modo="semana" />

        {semFisio > 0 ? (
          <AlertCallout
            icon={AlertTriangle}
            variante="aviso"
            titulo="Precisam de atenção"
            descricao={`${semFisio} consulta${semFisio > 1 ? "s" : ""} da semana ${semFisio > 1 ? "estão" : "está"} sem fisioterapeuta atribuído.`}
          />
        ) : null}

        <CalendarioSemana
          consultas={todas}
          inicioSemana={inicioSemana}
          hoje={dataHojeBR()}
        />
      </main>
    </>
  );
}
