import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Stethoscope,
  UserCircle,
  Users,
  Wrench,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import type { Papel } from "@/modules/identity/domain/papeis";

const RotuloPapel: Record<Papel, string> = {
  recepcao: "Recepção",
  fisioterapeuta: "Fisioterapeuta",
  gestor: "Gestor",
  admin_tecnico: "Administrador técnico",
};

const ATALHOS = [
  {
    label: "Agenda do dia",
    descricao: "Ver e marcar consultas",
    href: "/app/agenda",
    icon: CalendarDays,
    cor: "bg-emerald-100 text-emerald-700",
    requer: ["consultas.ler.todas", "consultas.ler.proprias"],
  },
  {
    label: "Pacientes",
    descricao: "Cadastro e histórico",
    href: "/app/pacientes",
    icon: Users,
    cor: "bg-sky-100 text-sky-700",
    requer: ["pacientes.ler"],
  },
  {
    label: "Serviços",
    descricao: "Tipos de atendimento",
    href: "/app/servicos",
    icon: Wrench,
    cor: "bg-amber-100 text-amber-700",
    requer: ["servicos.ler"],
  },
  {
    label: "Fisioterapeutas",
    descricao: "Profissionais da clínica",
    href: "/app/fisioterapeutas",
    icon: Stethoscope,
    cor: "bg-violet-100 text-violet-700",
    requer: ["fisioterapeutas.ler"],
  },
] as const;

export const metadata = { title: "Início — AF Fisio" };

export default async function AppHome() {
  const resultado = await autorizar("acesso.app");

  if (!resultado.ok) {
    if (resultado.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { sessao } = resultado;
  const atalhosVisiveis = ATALHOS.filter((a) =>
    a.requer.some((cap) => sessao.capacidades.has(cap)),
  );

  return (
    <>
      <Topbar
        titulo="Início"
        descricao="Painel operacional da clínica"
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <section>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Bem-vindo(a)
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Pronto para começar o dia.
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Use os atalhos abaixo para navegar. A barra lateral traz os mesmos
            módulos a qualquer momento.
          </p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {atalhosVisiveis.map((a) => {
            const Icon = a.icon;
            return (
              <Link
                key={a.href}
                href={a.href}
                className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <span
                    className={`grid size-10 place-items-center rounded-xl ${a.cor}`}
                  >
                    <Icon className="size-5" />
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight">
                  {a.label}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {a.descricao}
                </p>
              </Link>
            );
          })}
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardDescription>Sua conta</CardDescription>
                <CardTitle className="mt-1 truncate text-lg">
                  {sessao.email ?? "Sem e-mail"}
                </CardTitle>
              </div>
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                <UserCircle className="size-5" />
              </span>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-1.5">
                {sessao.papeis.map((papel) => (
                  <Badge key={papel} variant="secondary">
                    {RotuloPapel[papel]}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Capacidades ativas</CardDescription>
              <CardTitle className="text-3xl tabular-nums">
                {sessao.capacidades.size}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Permissões concedidas pelos papéis atribuídos à sua conta.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Próximo módulo</CardDescription>
              <CardTitle className="text-lg">Escala & turnos</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Em desenvolvimento. Permitirá montar escala diária e sugerir
              fisioterapeuta disponível ao marcar consulta.
            </CardContent>
          </Card>
        </section>
      </main>
    </>
  );
}
