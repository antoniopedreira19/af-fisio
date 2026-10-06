import { redirect } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { registrarEventoAuditoria } from "@/modules/identity/server/auditoria";

export const metadata = { title: "Sem permissão — AF Fisio" };

export default async function SemPermissaoPage() {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");
  if (sessao.papeis.length > 0) redirect("/app");

  await registrarEventoAuditoria("acesso.negado", sessao.usuarioId, {
    motivo: "sem_papel",
  });

  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>Sua conta ainda não tem acesso</CardTitle>
          <CardDescription>
            Você foi autenticado(a), mas ainda não recebeu um papel no sistema.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Procure a administração da clínica para que ela conceda o papel
            apropriado (recepção, fisioterapeuta, gestor ou administrador
            técnico).
          </p>
          <p>
            Se você acredita que isto é um erro, confira com quem administra os
            acessos. Nada do seu lado precisa ser alterado.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
