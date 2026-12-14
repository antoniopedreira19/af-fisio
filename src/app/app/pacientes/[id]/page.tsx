import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil, Stethoscope } from "lucide-react";

import { Button } from "@/components/ui/button";
import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { TabsUrl, type AbaDescritor } from "@/components/shell/tabs-url";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientePorId } from "@/modules/patients/server/paciente-queries";
import { buscarFisioterapeutaPorId } from "@/modules/therapists/server/fisioterapeuta-queries";
import { listarConsultasDoPaciente } from "@/modules/scheduling/server/consulta-queries";
import { listarCobrancasDoPaciente } from "@/modules/billing/server/cobranca-queries";
import { listarPagamentosDoPaciente } from "@/modules/billing/server/pagamento-queries";
import { listarCreditosDisponiveis } from "@/modules/billing/server/credito-queries";
import { listarPacotesDoPaciente } from "@/modules/packages/server/pacote-queries";
import { carregarKpisDoPaciente } from "@/modules/patients/server/paciente-kpis";
import { temAcessoAoProntuario } from "@/modules/clinical/domain/acesso-prontuario";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parsearAba } from "@/lib/abas";
import { ehUuid } from "@/lib/utils";

import { DialogArquivar } from "./dialog-arquivar";
import { AbaVisaoGeralPaciente } from "./aba-visao-geral";
import { AbaConsultas } from "./aba-consultas";
import { AbaFinanceiro } from "./aba-financeiro";

export default async function PacienteDetalhePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const auth = await autorizar("pacientes.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  const { tab } = await searchParams;
  if (!ehUuid(id)) notFound();

  const paciente = await buscarPacientePorId(id);
  if (!paciente) notFound();

  const podeGerenciar = auth.sessao.capacidades.has("pacientes.gerenciar");
  const podeVerFinanceiro = auth.sessao.capacidades.has("cobrancas.ler");
  const podePagarPacote = auth.sessao.capacidades.has("pagamentos.gerenciar");
  const podeGerenciarPacote = auth.sessao.capacidades.has("pacotes.gerenciar");

  const abasPermitidas = podeVerFinanceiro
    ? (["visao-geral", "consultas", "financeiro"] as const)
    : (["visao-geral", "consultas"] as const);
  const aba = parsearAba(tab, abasPermitidas, "visao-geral");

  const consultas = await listarConsultasDoPaciente(id, 500);

  const supabase = await createSupabaseServerClient();
  const { data: fisio } = await supabase
    .from("fisioterapeutas")
    .select("id")
    .eq("user_id", auth.sessao.usuarioId)
    .maybeSingle();
  const podeVerProntuario = temAcessoAoProntuario({
    papeis: [...auth.sessao.papeis],
    fisioId: fisio?.id ?? null,
    consultasDoPaciente: consultas.map((c) => ({
      fisioterapeuta_id: c.fisioterapeuta_id,
    })),
  });

  const [kpis, fisioDono] =
    aba === "visao-geral"
      ? await Promise.all([
          carregarKpisDoPaciente(id),
          paciente.fisioterapeuta_dono_id
            ? buscarFisioterapeutaPorId(paciente.fisioterapeuta_dono_id)
            : Promise.resolve(null),
        ])
      : [null, null];

  const [cobrancas, pagamentos, creditos] =
    aba === "financeiro" && podeVerFinanceiro
      ? await Promise.all([
          listarCobrancasDoPaciente(id),
          listarPagamentosDoPaciente(id),
          listarCreditosDisponiveis(id),
        ])
      : [[], [], []];

  const pacotes =
    aba === "consultas" ? await listarPacotesDoPaciente(id) : [];

  const descritores: AbaDescritor[] = [
    { valor: "visao-geral", rotulo: "Visão geral", href: `/app/pacientes/${id}` },
    {
      valor: "consultas",
      rotulo: "Consultas",
      href: `/app/pacientes/${id}?tab=consultas`,
    },
    ...(podeVerFinanceiro
      ? [
          {
            valor: "financeiro",
            rotulo: "Financeiro",
            href: `/app/pacientes/${id}?tab=financeiro`,
          },
        ]
      : []),
  ];

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/pacientes" rotulo="Voltar para pacientes" />}
        titulo={paciente.nome_completo}
        descricao={paciente.ativo ? "Paciente ativo" : "Paciente arquivado"}
        acoes={
          <>
            {podeVerProntuario ? (
              <Button asChild variant="outline">
                <Link href={`/app/pacientes/${paciente.id}/prontuario`}>
                  <Stethoscope className="size-4" /> Prontuário
                </Link>
              </Button>
            ) : null}
            {podeGerenciar ? (
              <>
                <Button asChild variant="outline">
                  <Link href={`/app/pacientes/${paciente.id}/editar`}>
                    <Pencil className="size-4" /> Editar
                  </Link>
                </Button>
                <DialogArquivar paciente={paciente} />
              </>
            ) : null}
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <TabsUrl abaAtiva={aba} abas={descritores} />

        {aba === "visao-geral" && kpis ? (
          <AbaVisaoGeralPaciente
            paciente={paciente}
            kpis={kpis}
            fisioDono={fisioDono}
          />
        ) : null}

        {aba === "consultas" ? (
          <AbaConsultas
            consultas={consultas}
            pacotes={pacotes}
            pacienteId={id}
            podePagar={podePagarPacote}
            podeGerenciar={podeGerenciarPacote}
          />
        ) : null}

        {aba === "financeiro" && podeVerFinanceiro ? (
          <AbaFinanceiro
            cobrancas={cobrancas}
            pagamentos={pagamentos}
            creditos={creditos}
          />
        ) : null}
      </main>
    </>
  );
}
