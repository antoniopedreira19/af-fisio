import { redirect } from "next/navigation";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

import { BotaoSair } from "./botao-sair";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-6 py-3.5 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
            AF
          </span>
          <span className="text-sm font-semibold tracking-tight">AF Fisio</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {sessao.email ? (
            <span className="text-foreground">{sessao.email}</span>
          ) : null}
          <BotaoSair />
        </div>
      </header>
      {children}
    </div>
  );
}
