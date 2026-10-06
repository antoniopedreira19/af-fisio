import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarServicos } from "@/modules/services/server/servico-queries";
import { formatarMoeda } from "@/lib/money";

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
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-6 lg:p-8">
        {servicos.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">
            Nenhum serviço cadastrado ainda.
            {podeGerenciar ? (
              <p className="mt-2 text-sm">
                Clique em "Novo serviço" para começar.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Duração</TableHead>
                  <TableHead>Preço</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {servicos.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">
                      <Link
                        className="hover:underline"
                        href={`/app/servicos/${s.id}`}
                      >
                        {s.nome}
                      </Link>
                      {!s.ativo ? (
                        <Badge variant="secondary" className="ml-2">
                          arquivado
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {s.duracao_minutos} min
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatarMoeda(s.preco)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        className="text-sm text-primary hover:underline"
                        href={`/app/servicos/${s.id}`}
                      >
                        Ver detalhes →
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </main>
    </>
  );
}
