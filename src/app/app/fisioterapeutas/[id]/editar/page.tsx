import { notFound, redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarFisioterapeutaPorId } from "@/modules/therapists/server/fisioterapeuta-queries";
import { ehUuid } from "@/lib/utils";

import { FormularioFisioterapeuta } from "../../formulario-fisioterapeuta";

export const metadata = { title: "Editar fisioterapeuta — AF Fisio" };

export default async function EditarFisioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const fisio = await buscarFisioterapeutaPorId(id);
  if (!fisio) notFound();

  return (
    <>
      <Topbar
        antes={
          <BotaoVoltar
            href={`/app/fisioterapeutas/${fisio.id}`}
            rotulo="Voltar para o fisioterapeuta"
          />
        }
        titulo={`Editar ${fisio.nome_completo}`}
      />
      <main className="mx-auto w-full p-4 sm:p-6 lg:p-8">
        <FormularioFisioterapeuta modo="editar" fisioterapeuta={fisio} />
      </main>
    </>
  );
}
