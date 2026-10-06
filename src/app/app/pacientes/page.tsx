import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarPacientes } from "@/modules/patients/server/paciente-queries";

import { ListaPacientes } from "./lista-pacientes";

export const metadata = { title: "Pacientes — AF Fisio" };

export default async function PacientesPage({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string }>;
}) {
  const auth = await autorizar("pacientes.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const params = await searchParams;
  const busca = params.busca?.trim() ?? "";
  const pacientes = await listarPacientes({ busca });
  const podeGerenciar = auth.sessao.capacidades.has("pacientes.gerenciar");

  return (
    <>
      <Topbar
        titulo="Pacientes"
        descricao="Pessoas atendidas pela clínica"
        acoes={
          podeGerenciar ? (
            <Button asChild>
              <Link href="/app/pacientes/novo">
                <Plus className="size-4" /> Novo paciente
              </Link>
            </Button>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-[1400px] p-4 sm:p-6 lg:p-8">
        <ListaPacientes
          pacientes={pacientes}
          termoInicial={busca}
          podeGerenciar={podeGerenciar}
        />
      </main>
    </>
  );
}
