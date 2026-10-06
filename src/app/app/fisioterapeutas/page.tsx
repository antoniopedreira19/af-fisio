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
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";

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
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-6 lg:p-8">
        {fisios.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">
            Nenhum fisioterapeuta cadastrado ainda.
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Registro</TableHead>
                  <TableHead>Login</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fisios.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-medium">
                      <Link
                        className="hover:underline"
                        href={`/app/fisioterapeutas/${f.id}`}
                      >
                        {f.nome_completo}
                      </Link>
                      {!f.ativo ? (
                        <Badge variant="secondary" className="ml-2">
                          arquivado
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell>{f.registro_profissional ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {f.user_id ? "✓ vinculado" : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        className="text-sm text-primary hover:underline"
                        href={`/app/fisioterapeutas/${f.id}`}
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
