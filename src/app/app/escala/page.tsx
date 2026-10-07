import { redirect } from "next/navigation";

import { Topbar } from "@/components/shell/topbar";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import {
  listarTurnosDaSemana,
  listarTurnosDoFisio,
} from "@/modules/schedule/server/turno-queries";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { GridEscala } from "./grid-escala";
import { NavegacaoSemana } from "./navegacao-semana";
import { BotaoCopiarSemana } from "./botao-copiar-semana";

export const metadata = { title: "Escala — AF Fisio" };

function segundaDaSemana(iso?: string): string {
  const d = iso ? new Date(`${iso}T12:00:00-03:00`) : new Date();
  const diaSemana = d.getDay();
  const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export default async function EscalaPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  const temAcessoAmplo = sessao.capacidades.has("turnos.ler.todos");
  const temAcessoProprio = sessao.capacidades.has("turnos.ler.proprios");
  if (!temAcessoAmplo && !temAcessoProprio) redirect("/app/sem-permissao");

  const params = await searchParams;
  const semana = segundaDaSemana(params.semana);
  const podeGerenciar = sessao.capacidades.has("turnos.gerenciar");

  let turnos;
  if (temAcessoAmplo) {
    turnos = await listarTurnosDaSemana(semana);
  } else {
    const supabase = await createSupabaseServerClient();
    const { data: fisio } = await supabase
      .from("fisioterapeutas")
      .select("id")
      .eq("user_id", sessao.usuarioId)
      .maybeSingle();
    turnos = fisio ? await listarTurnosDoFisio(fisio.id, semana) : [];
  }

  const fisios = podeGerenciar ? await listarFisioterapeutas() : [];

  return (
    <>
      <Topbar
        titulo="Escala"
        descricao="Planejamento de turnos dos fisioterapeutas"
        acoes={podeGerenciar ? <BotaoCopiarSemana semanaAtual={semana} /> : null}
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-4 p-4 sm:p-6 lg:p-8">
        <NavegacaoSemana semanaAtual={semana} />
        <GridEscala
          turnos={turnos}
          semanaAtual={semana}
          fisiosDisponiveis={fisios.map((f) => ({
            id: f.id,
            nome: f.nome_completo,
          }))}
          podeGerenciar={podeGerenciar}
        />
      </main>
    </>
  );
}
