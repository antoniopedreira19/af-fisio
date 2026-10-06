import { redirect } from "next/navigation";

import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import { FormularioServico } from "../formulario-servico";

export const metadata = { title: "Novo serviço — AF Fisio" };

export default async function NovoServicoPage() {
  const auth = await autorizar("servicos.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  return (
    <>
      <Topbar titulo="Novo serviço" />
      <main className="mx-auto w-full max-w-xl p-4 sm:p-6 lg:p-8">
        <FormularioServico modo="criar" />
      </main>
    </>
  );
}
