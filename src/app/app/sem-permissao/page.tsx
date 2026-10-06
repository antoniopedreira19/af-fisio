import { redirect } from "next/navigation";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { registrarEventoAuditoria } from "@/modules/identity/server/auditoria";

export const metadata = {
  title: "Sem permissão — AF Fisio",
};

export default async function SemPermissaoPage() {
  const sessao = await carregarSessaoAtual();

  if (!sessao) {
    redirect("/login");
  }

  if (sessao.papeis.length > 0) {
    // Usuário tem papel mas acessou esta página por engano; manda para o início.
    redirect("/app");
  }

  await registrarEventoAuditoria("acesso.negado", sessao.usuarioId, {
    motivo: "sem_papel",
  });

  return (
    <main className="app-content">
      <h1>Sua conta ainda não tem acesso</h1>
      <p>
        Você foi autenticado(a), mas ainda não recebeu um papel no sistema.
        Procure a administração da clínica para que ela conceda o papel
        apropriado (recepção, fisioterapeuta, gestor ou administrador técnico).
      </p>
      <p className="card-hint">
        Se você acredita que isto é um erro, confira com quem administra os
        acessos. Nada do seu lado precisa ser alterado.
      </p>
    </main>
  );
}
