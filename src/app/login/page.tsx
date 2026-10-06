import { redirect } from "next/navigation";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

import { FormularioLogin } from "./login-form";

export const metadata = {
  title: "Entrar — AF Fisio",
};

export default async function LoginPage() {
  const sessao = await carregarSessaoAtual();
  if (sessao) {
    redirect("/app");
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            AF
          </span>
          <span className="auth-brand-name">AF Fisio</span>
        </div>

        <h1 className="auth-title">Entrar</h1>
        <p className="auth-subtitle">
          Acesse o sistema com o e-mail cadastrado pela clínica.
        </p>

        <FormularioLogin />
      </div>
    </div>
  );
}
