import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Clock, Plus, Wrench } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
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
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {servicos.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/app/servicos/${s.id}`}
                  className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-accent/50"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Wrench className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{s.nome}</span>
                      {!s.ativo ? (
                        <Badge variant="secondary" className="text-[10px]">
                          arquivado
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="size-3" />
                        {s.duracao_minutos} min
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatarMoeda(s.preco)}
                      </span>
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
