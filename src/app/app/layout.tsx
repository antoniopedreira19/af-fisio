import { redirect } from "next/navigation";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

import { BotaoSair } from "./botao-sair";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessao = await carregarSessaoAtual();

  if (!sessao) {
    redirect("/login");
  }

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            AF
          </span>
          <span className="brand-name">AF Fisio</span>
        </div>
        <div className="user-area">
          {sessao.email ? (
            <span className="user-email">{sessao.email}</span>
          ) : null}
          <BotaoSair />
        </div>
      </header>
      {children}
    </div>
  );
}
