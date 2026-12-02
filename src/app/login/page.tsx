import { redirect } from "next/navigation";
import Image from "next/image";
import { CalendarDays, FileText, Wallet } from "lucide-react";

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
    <main className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 15%, rgba(255,255,255,0.55), transparent 42%), radial-gradient(circle at 85% 80%, rgba(255,255,255,0.35), transparent 50%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-white/20">
            <Image
              src="/logo-af.jpg"
              alt="AF Fisio"
              width={44}
              height={44}
              priority
              className="size-full object-cover"
            />
          </span>
          <span className="text-lg font-semibold tracking-tight">AF Fisio</span>
        </div>

        <div className="relative max-w-md space-y-8">
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
            A gestão da sua clínica de fisioterapia em um só lugar.
          </h1>
          <ul className="space-y-5 text-sm/6 text-primary-foreground/90">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20">
                <CalendarDays className="size-4" />
              </span>
              <div>
                <p className="font-medium text-primary-foreground">
                  Agenda e escala
                </p>
                <p className="text-primary-foreground/80">
                  Organize sessões, bloqueios e disponibilidade da equipe.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20">
                <FileText className="size-4" />
              </span>
              <div>
                <p className="font-medium text-primary-foreground">
                  Prontuário clínico
                </p>
                <p className="text-primary-foreground/80">
                  Evolução, anamnese e documentos do paciente com segurança.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20">
                <Wallet className="size-4" />
              </span>
              <div>
                <p className="font-medium text-primary-foreground">
                  Financeiro e repasses
                </p>
                <p className="text-primary-foreground/80">
                  Cobranças, recebimentos e repasses dos fisioterapeutas.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-primary-foreground/70">
          © {new Date().getFullYear()} AF Fisio
        </p>
      </aside>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm space-y-8">
          <div className="flex items-center gap-2 lg:hidden">
            <span className="grid size-10 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-black/5">
              <Image
                src="/logo-af.jpg"
                alt="AF Fisio"
                width={40}
                height={40}
                priority
                className="size-full object-cover"
              />
            </span>
            <span className="text-base font-semibold tracking-tight">
              AF Fisio
            </span>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight">Entrar</h2>
            <p className="text-sm text-muted-foreground">
              Acesse o sistema com o e-mail cadastrado pela clínica.
            </p>
          </div>

          <FormularioLogin />
        </div>
      </section>
    </main>
  );
}
