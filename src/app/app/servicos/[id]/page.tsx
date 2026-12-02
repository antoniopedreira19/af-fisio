import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { TabsUrl, type AbaDescritor } from "@/components/shell/tabs-url";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  buscarServicoPorId,
  listarConsultasDoServico,
  listarPacotesDoServico,
} from "@/modules/services/server/servico-queries";
import { carregarKpisDoServico } from "@/modules/services/server/servico-kpis";
import { parsearAba } from "@/lib/abas";
import { ehUuid } from "@/lib/utils";

import { DialogArquivarServico } from "./dialog-arquivar";
import { AbaVisaoGeralServico } from "./aba-visao-geral";
import { AbaConsultasServico } from "./aba-consultas";
import { AbaPacotesServico } from "./aba-pacotes";

const ABAS_SERVICO = ["visao-geral", "consultas", "pacotes"] as const;

export default async function ServicoDetalhePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const auth = await autorizar("servicos.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  const { tab } = await searchParams;
  if (!ehUuid(id)) notFound();

  const servico = await buscarServicoPorId(id);
  if (!servico) notFound();

  const podeGerenciar = auth.sessao.capacidades.has("servicos.gerenciar");
  const aba = parsearAba(tab, ABAS_SERVICO, "visao-geral");
  const agora = new Date();

  const consultasVG =
    aba === "visao-geral" ? await listarConsultasDoServico(id, 400) : [];
  const kpis =
    aba === "visao-geral"
      ? await carregarKpisDoServico({
          servico_id: id,
          agora,
          consultas: consultasVG,
        })
      : null;
  const consultasAba =
    aba === "consultas" ? await listarConsultasDoServico(id, 500) : [];
  const pacotes = aba === "pacotes" ? await listarPacotesDoServico(id) : [];

  const descritores: AbaDescritor[] = [
    { valor: "visao-geral", rotulo: "Visão geral", href: `/app/servicos/${id}` },
    {
      valor: "consultas",
      rotulo: "Consultas",
      href: `/app/servicos/${id}?tab=consultas`,
    },
    {
      valor: "pacotes",
      rotulo: "Pacotes",
      href: `/app/servicos/${id}?tab=pacotes`,
    },
  ];

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/servicos" rotulo="Voltar para serviços" />}
        titulo={servico.nome}
        descricao={servico.ativo ? "Serviço ativo" : "Serviço arquivado"}
        acoes={
          podeGerenciar ? (
            <>
              <Button asChild variant="outline">
                <Link href={`/app/servicos/${servico.id}/editar`}>
                  <Pencil className="size-4" /> Editar
                </Link>
              </Button>
              <DialogArquivarServico servico={servico} />
            </>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <TabsUrl abaAtiva={aba} abas={descritores} />

        {aba === "visao-geral" && kpis ? (
          <AbaVisaoGeralServico servico={servico} kpis={kpis} agora={agora} />
        ) : null}

        {aba === "consultas" ? (
          <AbaConsultasServico consultas={consultasAba} />
        ) : null}

        {aba === "pacotes" ? <AbaPacotesServico pacotes={pacotes} /> : null}
      </main>
    </>
  );
}
