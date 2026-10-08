import { redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarPacientes } from "@/modules/patients/server/paciente-queries";
import { listarServicos } from "@/modules/services/server/servico-queries";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";
import { listarTurnosDaSemana } from "@/modules/schedule/server/turno-queries";

import { FormularioNovaConsulta } from "./formulario-nova-consulta";
import { FormularioPacote } from "./formulario-pacote";
import { ToggleModoCriacao } from "./toggle-modo-criacao";

export const metadata = { title: "Nova consulta — AF Fisio" };

function segundaDaSemanaAtual(): string {
  const d = new Date();
  const diaSemana = d.getDay();
  const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export default async function NovaConsultaPage({
  searchParams,
}: {
  searchParams: Promise<{ modo?: string }>;
}) {
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const params = await searchParams;
  const modo = params.modo === "pacote" ? "pacote" : "avulsa";
  const podeCriarPacote = auth.sessao.capacidades.has("pacotes.gerenciar");

  const semanaAtual = segundaDaSemanaAtual();

  const [pacientes, servicos, fisios, turnosDaSemana] = await Promise.all([
    listarPacientes({ limite: 500 }),
    listarServicos(),
    listarFisioterapeutas(),
    listarTurnosDaSemana(semanaAtual),
  ]);

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/agenda" rotulo="Voltar para a agenda" />}
        titulo={modo === "pacote" ? "Novo pacote" : "Nova consulta"}
        descricao="Preencha os dados abaixo."
        acoes={podeCriarPacote ? <ToggleModoCriacao modoAtual={modo} /> : null}
      />
      <main className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:p-8">
        {modo === "pacote" && podeCriarPacote ? (
          <FormularioPacote
            pacientes={pacientes.map((p) => ({
              id: p.id,
              nome: p.nome_completo,
              telefone: p.telefone,
            }))}
            servicos={servicos.map((s) => ({
              id: s.id,
              nome: s.nome,
              duracao: s.duracao_minutos,
              preco: s.preco,
            }))}
            fisios={fisios.map((f) => ({ id: f.id, nome: f.nome_completo }))}
          />
        ) : (
          <FormularioNovaConsulta
            pacientes={pacientes.map((p) => ({
              id: p.id,
              nome: p.nome_completo,
              telefone: p.telefone,
            }))}
            servicos={servicos.map((s) => ({
              id: s.id,
              nome: s.nome,
              duracao: s.duracao_minutos,
              preco: s.preco,
            }))}
            fisios={fisios.map((f) => ({ id: f.id, nome: f.nome_completo }))}
            turnosDaSemana={turnosDaSemana.map((t) => ({
              fisio_id: t.fisioterapeuta_id,
              data: t.data,
              turno: t.turno,
            }))}
          />
        )}
      </main>
    </>
  );
}
