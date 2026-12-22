"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  CalendarRange,
  ClipboardList,
  Coins,
  DollarSign,
  LayoutDashboard,
  LogOut,
  Settings,
  Stethoscope,
  Users,
  Wrench,
} from "lucide-react";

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
    label: "Dashboard",
    href: "/app/dashboard",
    icon: LayoutDashboard,
    capacidades: ["consultas.ler.todas"],
  },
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
    label: "Consultas",
    href: "/app/consultas",
    icon: ClipboardList,
    capacidades: ["consultas.ler.todas", "consultas.ler.proprias"],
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
  {
    label: "Repasses",
    href: "/app/repasses",
    icon: Coins,
    capacidades: ["repasses.ler.proprios", "repasses.ler.todos"],
  },
  {
    label: "Configurações",
    href: "/app/configuracoes/clinica",
    icon: Settings,
    capacidades: ["clinica.configurar"],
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
    <aside
      className={cn(
        "group/sidebar fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden",
        "w-[72px] hover:w-[240px]",
        "border-r border-border bg-white text-slate-700 shadow-sm",
        "transition-[width] duration-200 ease-out lg:flex",
      )}
      aria-label="Navegação lateral"
    >
      {/* Topo com logo (centralizada em qualquer estado) */}
      <div className="flex h-[72px] shrink-0 items-center justify-center border-b border-border">
        <LogoMark size={44} />
      </div>

      {/* Itens de menu */}
      <nav className="flex-1 space-y-1 overflow-hidden p-2">
        {itensVisiveis.map((item) => {
          const ativo = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              aria-label={item.label}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "relative flex h-11 items-center gap-3 rounded-xl px-[14px] text-sm font-medium transition-colors",
                ativo
                  ? "bg-primary/10 text-primary"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              {ativo ? (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-primary"
                />
              ) : null}
              <Icon className="size-5 shrink-0" />
              <span
                className={cn(
                  "whitespace-nowrap opacity-0 transition-opacity delay-75 duration-150",
                  "group-hover/sidebar:opacity-100",
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Rodapé — info do usuário e sair */}
      <div className="shrink-0 border-t border-border p-2">
        <div
          className={cn(
            "mb-2 overflow-hidden rounded-xl px-[10px] py-2 text-xs opacity-0 transition-opacity delay-75 duration-150",
            "group-hover/sidebar:opacity-100",
          )}
        >
          <strong className="block truncate text-slate-900">
            {sessao.email ?? "—"}
          </strong>
          <small className="block truncate text-slate-500">
            {sessao.papeis.map((p) => ROTULO_PAPEL[p] ?? p).join(" · ")}
          </small>
        </div>
        <form action={sair}>
          <button
            type="submit"
            className="flex h-11 w-full items-center gap-3 rounded-xl px-[14px] text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut className="size-5 shrink-0" />
            <span
              className={cn(
                "whitespace-nowrap opacity-0 transition-opacity delay-75 duration-150",
                "group-hover/sidebar:opacity-100",
              )}
            >
              Sair
            </span>
          </button>
        </form>
      </div>
    </aside>
  );
}
