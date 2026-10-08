"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, CalendarRange, DollarSign, LogOut, Stethoscope, Users, Wrench } from "lucide-react";

import { cn } from "@/lib/utils";
import { sair } from "@/app/app/actions";

import { LogoMark } from "./logo-mark";

export type SessaoShell = {
  usuarioId: string;
  email: string | null;
  papeis: readonly string[];
  capacidades: ReadonlySet<string>;
};

const ITENS = [
  {
    label: "Agenda",
    href: "/app/agenda",
    icon: CalendarDays,
    capacidades: ["consultas.ler.todas", "consultas.ler.proprias"],
  },
  {
    label: "Escala",
    href: "/app/escala",
    icon: CalendarRange,
    capacidades: ["turnos.ler.todos", "turnos.ler.proprios"],
  },
  {
    label: "Pacientes",
    href: "/app/pacientes",
    icon: Users,
    capacidades: ["pacientes.ler"],
  },
  {
    label: "Serviços",
    href: "/app/servicos",
    icon: Wrench,
    capacidades: ["servicos.ler"],
  },
  {
    label: "Fisioterapeutas",
    href: "/app/fisioterapeutas",
    icon: Stethoscope,
    capacidades: ["fisioterapeutas.ler"],
  },
  {
    label: "Financeiro",
    href: "/app/financeiro",
    icon: DollarSign,
    capacidades: ["cobrancas.ler"],
  },
] as const;

const ROTULO_PAPEL: Record<string, string> = {
  recepcao: "Recepção",
  fisioterapeuta: "Fisioterapeuta",
  gestor: "Gestor",
  admin_tecnico: "Admin técnico",
};

export function Sidebar({ sessao }: { sessao: SessaoShell }) {
  const pathname = usePathname();
  const itensVisiveis = ITENS.filter((item) =>
    item.capacidades.some((cap) => sessao.capacidades.has(cap)),
  );

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-white/5 bg-[#0a1f1a] text-white lg:flex">
      <div className="flex h-[72px] items-center gap-3 border-b border-white/5 px-5">
        <LogoMark />
        <span className="text-lg font-semibold tracking-tight">AF Fisio</span>
      </div>

      <nav aria-label="Navegação principal" className="flex-1 space-y-1 p-3">
        {itensVisiveis.map((item) => {
          const ativo = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
                ativo
                  ? "bg-primary/20 text-white"
                  : "text-white/60 hover:bg-white/8 hover:text-white",
              )}
            >
              <Icon className="size-[18px]" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/5 p-3">
        <div className="mb-2 rounded-xl border border-white/5 bg-white/[0.04] p-2.5 text-xs">
          <strong className="block truncate text-white">{sessao.email ?? "—"}</strong>
          <small className="block truncate text-white/50">
            {sessao.papeis.map((p) => ROTULO_PAPEL[p] ?? p).join(" · ")}
          </small>
        </div>
        <form action={sair}>
          <button
            type="submit"
            className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-white/60 hover:bg-white/8 hover:text-white"
          >
            <LogOut className="size-4" />
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}
