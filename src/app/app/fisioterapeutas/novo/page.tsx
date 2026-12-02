import { redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import { FormularioFisioterapeuta } from "../formulario-fisioterapeuta";

export const metadata = { title: "Novo fisioterapeuta — AF Fisio" };

export default async function NovoFisioterapeutaPage() {
  const auth = await autorizar("fisioterapeutas.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  return (
    <>
      <Topbar
        antes={
          <BotaoVoltar
            href="/app/fisioterapeutas"
            rotulo="Voltar para fisioterapeutas"
          />
        }
        titulo="Novo fisioterapeuta"
      />
      <main className="mx-auto w-full p-4 sm:p-6 lg:p-8">
        <FormularioFisioterapeuta modo="criar" />
      </main>
    </>
  );
}
