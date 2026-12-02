import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarFisioterapeutaPorId } from "@/modules/therapists/server/fisioterapeuta-queries";
import { ehUuid } from "@/lib/utils";

import { DialogArquivarFisio } from "./dialog-arquivar";

export default async function FisioDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await autorizar("fisioterapeutas.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const fisio = await buscarFisioterapeutaPorId(id);
  if (!fisio) notFound();

  const podeGerenciar = auth.sessao.capacidades.has("fisioterapeutas.gerenciar");

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/fisioterapeutas" rotulo="Voltar para fisioterapeutas" />}
        titulo={fisio.nome_completo}
        descricao={fisio.ativo ? "Fisioterapeuta ativo" : "Fisioterapeuta arquivado"}
        acoes={
          podeGerenciar ? (
            <>
              <Button asChild variant="outline">
                <Link href={`/app/fisioterapeutas/${fisio.id}/editar`}>
                  <Pencil className="size-4" /> Editar
                </Link>
              </Button>
              <DialogArquivarFisio fisioterapeuta={fisio} />
            </>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6 lg:p-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Detalhes</CardTitle>
            {!fisio.ativo ? <Badge variant="secondary">Arquivado</Badge> : null}
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Linha rotulo="Registro profissional" valor={fisio.registro_profissional ?? "—"} />
            <Linha rotulo="E-mail" valor={fisio.email ?? "—"} />
            <Linha rotulo="Telefone" valor={fisio.telefone ?? "—"} />
            <Linha
              rotulo="Login no sistema"
              valor={fisio.user_id ? "Vinculado" : "Sem acesso"}
            />
          </CardContent>
        </Card>
      </main>
    </>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="text-right">{valor}</span>
    </div>
  );
}
