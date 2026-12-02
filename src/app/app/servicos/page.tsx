import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarServicos } from "@/modules/services/server/servico-queries";

import { TabelaServicos } from "./tabela-servicos";

export const metadata = { title: "Serviços — AF Fisio" };

export default async function ServicosPage() {
  const auth = await autorizar("servicos.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const servicos = await listarServicos({ incluirInativos: true });
  const podeGerenciar = auth.sessao.capacidades.has("servicos.gerenciar");

  return (
    <>
      <Topbar
        titulo="Serviços"
        descricao="Tipos de atendimento oferecidos"
        acoes={
          podeGerenciar ? (
            <Button asChild>
              <Link href="/app/servicos/novo">
                <Plus className="size-4" /> Novo serviço
              </Link>
            </Button>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-[1400px] p-4 sm:p-6 lg:p-8">
        {servicos.length === 0 ? (
          <EmptyState
            icon={Wrench}
            titulo="Nenhum serviço cadastrado ainda."
            descricao="Comece cadastrando os tipos de atendimento que a clínica oferece (Pilates, RPG, Avaliação, etc.)."
            acao={
              podeGerenciar ? (
                <Button asChild>
                  <Link href="/app/servicos/novo">
                    <Plus className="size-4" /> Novo serviço
                  </Link>
                </Button>
              ) : null
            }
          />
        ) : (
          <TabelaServicos servicos={servicos} />
        )}
      </main>
    </>
  );
}
