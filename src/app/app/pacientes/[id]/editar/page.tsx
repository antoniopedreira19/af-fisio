import { notFound, redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientePorId } from "@/modules/patients/server/paciente-queries";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";
import { ehUuid } from "@/lib/utils";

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
  if (!ehUuid(id)) notFound();
  const paciente = await buscarPacientePorId(id);
  if (!paciente) notFound();

  const fisios = await listarFisioterapeutas();
  const fisioOptions = fisios.map((f) => ({ id: f.id, nome_completo: f.nome_completo }));

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href={`/app/pacientes/${paciente.id}`} rotulo="Voltar para o paciente" />}
        titulo={`Editar ${paciente.nome_completo}`}
      />
      <main className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:p-8">
        <FormularioPaciente modo="editar" paciente={paciente} fisioterapeutas={fisioOptions} />
      </main>
    </>
  );
}
