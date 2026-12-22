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
  Menu,
  Settings,
  Stethoscope,
  Users,
  Wrench,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { sair } from "@/app/app/actions";

import { LogoMark } from "./logo-mark";
import type { SessaoShell } from "./sidebar";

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

export function MobileNav({ sessao }: { sessao: SessaoShell }) {
  const pathname = usePathname();
  const itensVisiveis = ITENS.filter((item) =>
    item.capacidades.some((cap) => sessao.capacidades.has(cap)),
  );

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button className="lg:hidden" size="icon" variant="outline">
          <Menu className="size-4" />
          <span className="sr-only">Abrir menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        className="w-[300px] border-0 bg-white p-0 text-slate-700"
        side="left"
      >
        <SheetHeader className="border-b border-border p-5 text-left">
          <SheetTitle className="flex items-center gap-3 text-slate-900">
            <LogoMark size={36} />
            AF Fisio
          </SheetTitle>
        </SheetHeader>
        <div className="p-3">
          {itensVisiveis.map((item) => {
            const ativo = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <SheetClose asChild key={item.href}>
                <Link
                  href={item.href}
                  prefetch={false}
                  className={cn(
                    "flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium",
                    ativo
                      ? "bg-primary/10 text-primary"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )}
                >
                  <Icon className="size-4" />
                  {item.label}
                </Link>
              </SheetClose>
            );
          })}
          <div className="mt-4 border-t border-border pt-4">
            <p className="truncate px-3 text-sm text-slate-900">
              {sessao.email ?? "—"}
            </p>
            <form action={sair} className="mt-2">
              <button
                className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                type="submit"
              >
                <LogOut className="size-4" />
                Sair
              </button>
            </form>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
