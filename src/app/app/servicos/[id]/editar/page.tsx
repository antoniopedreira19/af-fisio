import { notFound, redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarServicoPorId } from "@/modules/services/server/servico-queries";
import { ehUuid } from "@/lib/utils";

import { FormularioServico } from "../../formulario-servico";

export const metadata = { title: "Editar serviço — AF Fisio" };

export default async function EditarServicoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await autorizar("servicos.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const servico = await buscarServicoPorId(id);
  if (!servico) notFound();

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href={`/app/servicos/${servico.id}`} rotulo="Voltar para o serviço" />}
        titulo={`Editar ${servico.nome}`}
      />
      <main className="mx-auto w-full max-w-2xl p-4 sm:p-6 lg:p-8">
        <FormularioServico modo="editar" servico={servico} />
      </main>
    </>
  );
}
