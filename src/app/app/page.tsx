import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import type { Papel } from "@/modules/identity/domain/papeis";

const RotuloPapel: Record<Papel, string> = {
  recepcao: "Recepção",
  fisioterapeuta: "Fisioterapeuta",
  gestor: "Gestor",
  admin_tecnico: "Administrador técnico",
};

export const metadata = { title: "Início — AF Fisio" };

export default async function AppHome() {
  const resultado = await autorizar("acesso.app");

  if (!resultado.ok) {
    if (resultado.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { sessao } = resultado;

  return (
    <main className="mx-auto w-full max-w-6xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Bem-vindo(a) de volta
        </h1>
        <p className="mt-1 text-muted-foreground">
          Esta é a tela inicial do AF Fisio. Os módulos operacionais aparecem na
          barra lateral.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Sua conta</CardDescription>
            <CardTitle className="text-lg">
              {sessao.email ?? "Sem e-mail"}
            </CardTitle>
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
          <CardContent className="text-sm text-muted-foreground">
            Capacidades concedidas pelos papéis atribuídos à sua conta.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Próximo passo</CardDescription>
            <CardTitle className="text-lg">Agenda</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            O primeiro módulo operacional é a agenda diária da recepção.
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
