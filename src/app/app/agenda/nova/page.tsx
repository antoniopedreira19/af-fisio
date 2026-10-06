import { redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarPacientes } from "@/modules/patients/server/paciente-queries";
import { listarServicos } from "@/modules/services/server/servico-queries";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";

import { FormularioNovaConsulta } from "./formulario-nova-consulta";

export const metadata = { title: "Nova consulta — AF Fisio" };

export default async function NovaConsultaPage() {
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const [pacientes, servicos, fisios] = await Promise.all([
    listarPacientes({ limite: 500 }),
    listarServicos(),
    listarFisioterapeutas(),
  ]);

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/agenda" rotulo="Voltar para a agenda" />}
        titulo="Nova consulta"
        descricao="Preencha os dados abaixo. O preço vem do serviço mas é editável."
      />
      <main className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:p-8">
        <FormularioNovaConsulta
          pacientes={pacientes.map((p) => ({ id: p.id, nome: p.nome_completo, telefone: p.telefone }))}
          servicos={servicos.map((s) => ({
            id: s.id,
            nome: s.nome,
            duracao: s.duracao_minutos,
            preco: s.preco,
          }))}
          fisios={fisios.map((f) => ({ id: f.id, nome: f.nome_completo }))}
        />
      </main>
    </>
  );
}
