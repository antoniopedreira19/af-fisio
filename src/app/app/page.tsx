import { redirect } from "next/navigation";

import { autorizar } from "@/modules/identity/server/carregar-sessao";
import type { Papel } from "@/modules/identity/domain/papeis";

const RotuloPapel: Record<Papel, string> = {
  recepcao: "Recepção",
  fisioterapeuta: "Fisioterapeuta",
  gestor: "Gestor",
  admin_tecnico: "Administrador técnico",
};

export const metadata = {
  title: "Início — AF Fisio",
};

export default async function AppHome() {
  const resultado = await autorizar("acesso.app");

  if (!resultado.ok) {
    if (resultado.motivo === "sem_sessao") {
      redirect("/login");
    }
    redirect("/app/sem-permissao");
  }

  const { sessao } = resultado;

  return (
    <main className="app-content">
      <h1>Bem-vindo(a) de volta</h1>
      <p>
        Esta é a tela inicial do AF Fisio. A implementação dos módulos
        operacionais segue nas próximas unidades: agenda, pacientes, pacotes,
        prontuário, pagamentos e repasses.
      </p>

      <section className="card-grid">
        <article className="card">
          <h2>Sua conta</h2>
          <div className="card-value">{sessao.email ?? "Sem e-mail"}</div>
          <div className="role-badges">
            {sessao.papeis.map((papel) => (
              <span key={papel} className="role-badge">
                {RotuloPapel[papel]}
              </span>
            ))}
          </div>
        </article>

        <article className="card">
          <h2>Capacidades ativas</h2>
          <div className="card-value">{sessao.capacidades.size}</div>
          <div className="card-hint">
            Capacidades concedidas pelos papéis atribuídos à sua conta.
          </div>
        </article>

        <article className="card">
          <h2>Próximos passos</h2>
          <div className="card-value">Agenda</div>
          <div className="card-hint">
            O primeiro módulo operacional será a agenda diária da recepção.
          </div>
        </article>
      </section>
    </main>
  );
}
