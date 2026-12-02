import { redirect } from "next/navigation";

import { MobileNav } from "@/components/shell/mobile-nav";
import { PrimeiroLoginModal } from "@/components/shell/primeiro-login-modal";
import { Sidebar } from "@/components/shell/sidebar";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  const sessaoShell = {
    usuarioId: sessao.usuarioId,
    email: sessao.email,
    papeis: sessao.papeis,
    capacidades: sessao.capacidades as ReadonlySet<string>,
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Sidebar sessao={sessaoShell} />
      <div className="lg:pl-[72px]">
        <div className="flex items-center gap-2 border-b border-border bg-card/80 px-4 py-2 lg:hidden">
          <MobileNav sessao={sessaoShell} />
          <span className="text-sm font-semibold tracking-tight">AF Fisio</span>
        </div>
        {children}
      </div>
      {sessao.precisaTrocarSenha ? <PrimeiroLoginModal /> : null}
    </div>
  );
}
