import { redirect } from "next/navigation";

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
      <Topbar titulo="Novo fisioterapeuta" />
      <main className="mx-auto w-full max-w-xl p-4 sm:p-6 lg:p-8">
        <FormularioFisioterapeuta modo="criar" />
      </main>
    </>
  );
}
