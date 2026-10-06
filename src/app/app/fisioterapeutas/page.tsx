import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Plus, Stethoscope } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";

export const metadata = { title: "Fisioterapeutas — AF Fisio" };

function iniciais(nome: string): string {
  const parts = nome.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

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
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {fisios.map((f) => (
              <li key={f.id}>
                <Link
                  href={`/app/fisioterapeutas/${f.id}`}
                  className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-accent/50"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky-100 text-sm font-semibold text-sky-700">
                    {iniciais(f.nome_completo)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{f.nome_completo}</span>
                      {!f.ativo ? (
                        <Badge variant="secondary" className="text-[10px]">
                          arquivado
                        </Badge>
                      ) : null}
                      {f.user_id ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-800"
                        >
                          acessa o sistema
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {f.registro_profissional ?? "sem CREFITO"}
                      {f.email ? ` · ${f.email}` : ""}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
