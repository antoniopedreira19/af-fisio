import { notFound, redirect } from "next/navigation";

import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientePorId } from "@/modules/patients/server/paciente-queries";

import { FormularioPaciente } from "../../formulario-paciente";

export const metadata = { title: "Editar paciente — AF Fisio" };

export default async function EditarPacientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  const paciente = await buscarPacientePorId(id);
  if (!paciente) notFound();

  return (
    <>
      <Topbar titulo={`Editar ${paciente.nome_completo}`} />
      <main className="mx-auto w-full max-w-2xl p-4 sm:p-6 lg:p-8">
        <FormularioPaciente modo="editar" paciente={paciente} />
      </main>
    </>
  );
}
