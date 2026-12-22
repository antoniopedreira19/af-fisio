import { notFound, redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientePorId } from "@/modules/patients/server/paciente-queries";
import { buscarProntuarioDoPaciente } from "@/modules/clinical/server/prontuario-queries";
import { listarEvolucoesDoPaciente } from "@/modules/clinical/server/evolucao-queries";
import { listarConsultasDoPaciente } from "@/modules/scheduling/server/consulta-queries";
import { temAcessoAoProntuario } from "@/modules/clinical/domain/acesso-prontuario";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ehUuid } from "@/lib/utils";

import { BotaoExportarPdf } from "./botao-exportar-pdf";
import { EditorProntuario } from "./editor-prontuario";
import { TimelineEvolucoes } from "./timeline-evolucoes";

export const metadata = { title: "Prontuário — AF Fisio" };

export default async function ProntuarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const paciente = await buscarPacientePorId(id);
  if (!paciente) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: fisio } = await supabase
    .from("fisioterapeutas")
    .select("id")
    .eq("user_id", sessao.usuarioId)
    .maybeSingle();

  const consultasDoPaciente = await listarConsultasDoPaciente(id, 500);

  const temAcesso = temAcessoAoProntuario({
    papeis: [...sessao.papeis],
    fisioId: fisio?.id ?? null,
    consultasDoPaciente: consultasDoPaciente.map((c) => ({
      fisioterapeuta_id: c.fisioterapeuta_id,
    })),
  });

  if (!temAcesso) redirect("/app/sem-permissao");

  const prontuario = await buscarProntuarioDoPaciente(id);
  if (!prontuario) notFound();

  const evolucoes = await listarEvolucoesDoPaciente(id);

  const podeEditar =
    sessao.capacidades.has("prontuarios.editar.vinculados") ||
    sessao.capacidades.has("prontuarios.editar.todos");

  return (
    <>
      <Topbar
        antes={
          <BotaoVoltar href={`/app/pacientes/${id}`} rotulo="Voltar ao paciente" />
        }
        titulo={`Prontuário — ${paciente.nome_completo}`}
        acoes={<BotaoExportarPdf pacienteId={id} />}
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 p-4 sm:p-6 lg:p-8">
        <div className="grid gap-4 lg:grid-cols-2">
          <EditorProntuario
            prontuarioId={prontuario.id}
            pacienteId={id}
            corpoInicial={prontuario.corpo}
            atualizadoEmInicial={prontuario.atualizado_em}
            podeEditar={podeEditar}
          />
          <TimelineEvolucoes evolucoes={evolucoes} />
        </div>
      </main>
    </>
  );
}
