import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { TabsUrl, type AbaDescritor } from "@/components/shell/tabs-url";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  buscarFisioterapeutaPorId,
  listarHistoricoConfiguracoesRepasse,
  listarPacientesDonos,
  listarProximasConsultasDoFisio,
  listarTurnosDoFisioEntre,
} from "@/modules/therapists/server/fisioterapeuta-queries";
import { carregarKpisDoFisio } from "@/modules/therapists/server/fisioterapeuta-kpis";
import { listarFechamentoDoMes } from "@/modules/payouts/server/fechamento-queries";
import { parsearAba } from "@/lib/abas";
import { anoMesEmBR } from "@/modules/therapists/domain/fisio-stats";
import { ehUuid } from "@/lib/utils";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { DialogArquivarFisio } from "./dialog-arquivar";
import { AbaVisaoGeralFisio } from "./aba-visao-geral";
import { AbaAgenda } from "./aba-agenda";
import { AbaPacientes } from "./aba-pacientes";
import { AbaRepasses, type ResumoFechamentoMes } from "./aba-repasses";

function offsetMes(
  ano: number,
  mes: number,
  delta: number,
): { ano: number; mes: number } {
  let m = mes + delta;
  let a = ano;
  while (m < 1) {
    m += 12;
    a -= 1;
  }
  while (m > 12) {
    m -= 12;
    a += 1;
  }
  return { ano: a, mes: m };
}

function diasAFrente(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

export default async function FisioDetalhePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const auth = await autorizar("fisioterapeutas.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  const { tab } = await searchParams;
  if (!ehUuid(id)) notFound();

  const fisio = await buscarFisioterapeutaPorId(id);
  if (!fisio) notFound();

  const podeGerenciar = auth.sessao.capacidades.has("fisioterapeutas.gerenciar");
  const ehProprio = fisio.user_id === auth.sessao.usuarioId;
  const podeVerRepasse =
    auth.sessao.capacidades.has("repasses.ler.todos") ||
    (ehProprio && auth.sessao.capacidades.has("repasses.ler.proprios"));

  const abasPermitidas = podeVerRepasse
    ? (["visao-geral", "agenda", "pacientes", "repasses"] as const)
    : (["visao-geral", "agenda", "pacientes"] as const);
  const aba = parsearAba(tab, abasPermitidas, "visao-geral");

  const agora = new Date();

  const kpis =
    aba === "visao-geral"
      ? await carregarKpisDoFisio({ fisio_id: id, agora, podeVerRepasse })
      : null;
  const totalPacientesDonos =
    aba === "visao-geral" ? (await listarPacientesDonos(id)).length : 0;

  const emailDoAcesso =
    aba === "visao-geral" && podeGerenciar && fisio.user_id
      ? await (async () => {
          try {
            const admin = createSupabaseAdminClient();
            const { data } = await admin.auth.admin.getUserById(fisio.user_id!);
            return data?.user?.email ?? null;
          } catch {
            return null;
          }
        })()
      : null;

  const [proximasConsultas, turnos] =
    aba === "agenda"
      ? await Promise.all([
          listarProximasConsultasDoFisio(id, 30),
          listarTurnosDoFisioEntre(
            id,
            new Date().toISOString().slice(0, 10),
            diasAFrente(28),
          ),
        ])
      : [[], []];

  const pacientesDonos =
    aba === "pacientes" ? await listarPacientesDonos(id) : [];

  const [fechamentos, configuracoes]: [
    ResumoFechamentoMes[],
    Awaited<ReturnType<typeof listarHistoricoConfiguracoesRepasse>>,
  ] =
    aba === "repasses" && podeVerRepasse
      ? await (async () => {
          const { ano, mes } = anoMesEmBR(agora);
          const periodos = Array.from({ length: 6 }, (_, i) =>
            offsetMes(ano, mes, -5 + i),
          );
          const linhasPorMes = await Promise.all(
            periodos.map(async (p) => {
              const linhas = await listarFechamentoDoMes({
                fisio_id: id,
                mes: p.mes,
                ano: p.ano,
              });
              const total_repasse = linhas.reduce(
                (s, l) => s + Number(l.repasse_dono),
                0,
              );
              const total_pago = linhas
                .filter((l) => l.tipo === "turno" || l.pago)
                .reduce((s, l) => s + Number(l.repasse_dono), 0);
              const total_pendente = total_repasse - total_pago;
              return {
                mes: p.mes,
                ano: p.ano,
                total_repasse,
                total_pago,
                total_pendente,
              };
            }),
          );
          const configs = await listarHistoricoConfiguracoesRepasse();
          return [linhasPorMes, configs];
        })()
      : [[], []];

  const descritores: AbaDescritor[] = [
    {
      valor: "visao-geral",
      rotulo: "Visão geral",
      href: `/app/fisioterapeutas/${id}`,
    },
    {
      valor: "agenda",
      rotulo: "Agenda",
      href: `/app/fisioterapeutas/${id}?tab=agenda`,
    },
    {
      valor: "pacientes",
      rotulo: "Pacientes",
      href: `/app/fisioterapeutas/${id}?tab=pacientes`,
    },
    ...(podeVerRepasse
      ? [
          {
            valor: "repasses",
            rotulo: "Repasses",
            href: `/app/fisioterapeutas/${id}?tab=repasses`,
          },
        ]
      : []),
  ];

  return (
    <>
      <Topbar
        antes={
          <BotaoVoltar
            href="/app/fisioterapeutas"
            rotulo="Voltar para fisioterapeutas"
          />
        }
        titulo={fisio.nome_completo}
        descricao={fisio.ativo ? "Fisioterapeuta ativo" : "Fisioterapeuta arquivado"}
        acoes={
          podeGerenciar ? (
            <>
              <Button asChild variant="outline">
                <Link href={`/app/fisioterapeutas/${fisio.id}/editar`}>
                  <Pencil className="size-4" /> Editar
                </Link>
              </Button>
              <DialogArquivarFisio fisioterapeuta={fisio} />
            </>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <TabsUrl abaAtiva={aba} abas={descritores} />

        {aba === "visao-geral" && kpis ? (
          <AbaVisaoGeralFisio
            fisio={fisio}
            kpis={kpis}
            totalPacientesDonos={totalPacientesDonos}
            linkPacientes={`/app/fisioterapeutas/${id}?tab=pacientes`}
            podeGerenciarAcesso={podeGerenciar}
            emailDoAcesso={emailDoAcesso}
          />
        ) : null}

        {aba === "agenda" ? (
          <AbaAgenda proximasConsultas={proximasConsultas} turnos={turnos} />
        ) : null}

        {aba === "pacientes" ? (
          <AbaPacientes pacientesDonos={pacientesDonos} />
        ) : null}

        {aba === "repasses" && podeVerRepasse ? (
          <AbaRepasses fechamentos={fechamentos} configuracoes={configuracoes} />
        ) : null}
      </main>
    </>
  );
}
