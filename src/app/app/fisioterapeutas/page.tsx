import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Stethoscope } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";

import { TabelaFisioterapeutas } from "./tabela-fisioterapeutas";

export const metadata = { title: "Fisioterapeutas — AF Fisio" };

export default async function FisioterapeutasPage() {
  const auth = await autorizar("fisioterapeutas.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const fisios = await listarFisioterapeutas({ incluirInativos: true });
  const podeGerenciar = auth.sessao.capacidades.has("fisioterapeutas.gerenciar");

  return (
    <>
      <Topbar
        titulo="Fisioterapeutas"
        descricao="Profissionais que atendem na clínica"
        acoes={
          podeGerenciar ? (
            <Button asChild>
              <Link href="/app/fisioterapeutas/novo">
                <Plus className="size-4" /> Novo fisioterapeuta
              </Link>
            </Button>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-[1400px] p-4 sm:p-6 lg:p-8">
        {fisios.length === 0 ? (
          <EmptyState
            icon={Stethoscope}
            titulo="Nenhum fisioterapeuta cadastrado ainda."
            descricao="Cadastre os profissionais que atendem na clínica. Login no sistema é opcional — depende de o fisio querer acessar."
            acao={
              podeGerenciar ? (
                <Button asChild>
                  <Link href="/app/fisioterapeutas/novo">
                    <Plus className="size-4" /> Novo fisioterapeuta
                  </Link>
                </Button>
              ) : null
            }
          />
        ) : (
          <TabelaFisioterapeutas fisios={fisios} />
        )}
      </main>
    </>
  );
}
