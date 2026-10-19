import { redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";

import { FormularioPaciente } from "../formulario-paciente";

export const metadata = { title: "Novo paciente — AF Fisio" };

export default async function NovoPacientePage() {
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const fisios = await listarFisioterapeutas();
  const fisioOptions = fisios.map((f) => ({ id: f.id, nome_completo: f.nome_completo }));

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/pacientes" rotulo="Voltar para pacientes" />}
        titulo="Novo paciente"
        descricao="Nome e telefone são obrigatórios; demais campos são opcionais."
      />
      <main className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:p-8">
        <FormularioPaciente modo="criar" fisioterapeutas={fisioOptions} />
      </main>
    </>
  );
}
