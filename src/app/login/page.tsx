import { redirect } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <Card className="w-full max-w-sm">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-xs font-black text-primary-foreground">
              AF
            </span>
            <span className="text-base font-semibold tracking-tight">
              AF Fisio
            </span>
          </div>
          <CardTitle className="text-2xl">Entrar</CardTitle>
          <CardDescription>
            Acesse o sistema com o e-mail cadastrado pela clínica.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioLogin />
        </CardContent>
      </Card>
    </main>
  );
}
