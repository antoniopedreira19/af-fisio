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
import { buscarServicoPorId } from "@/modules/services/server/servico-queries";
import { formatarMoeda } from "@/lib/money";
import { ehUuid } from "@/lib/utils";

import { DialogArquivarServico } from "./dialog-arquivar";

export default async function ServicoDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await autorizar("servicos.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const servico = await buscarServicoPorId(id);
  if (!servico) notFound();

  const podeGerenciar = auth.sessao.capacidades.has("servicos.gerenciar");

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/servicos" rotulo="Voltar para serviços" />}
        titulo={servico.nome}
        descricao={servico.ativo ? "Serviço ativo" : "Serviço arquivado"}
        acoes={
          podeGerenciar ? (
            <>
              <Button asChild variant="outline">
                <Link href={`/app/servicos/${servico.id}/editar`}>
                  <Pencil className="size-4" /> Editar
                </Link>
              </Button>
              <DialogArquivarServico servico={servico} />
            </>
          ) : null
        }
      />
      <main className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6 lg:p-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Detalhes</CardTitle>
            {!servico.ativo ? <Badge variant="secondary">Arquivado</Badge> : null}
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Duração</span>
              <span className="tabular-nums">{servico.duracao_minutos} min</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Preço</span>
              <span className="tabular-nums">{formatarMoeda(servico.preco)}</span>
            </div>
            {servico.descricao ? (
              <div className="pt-2">
                <p className="text-muted-foreground">Descrição</p>
                <p className="whitespace-pre-wrap">{servico.descricao}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
