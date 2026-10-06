import type { ComponentType, ReactNode, SVGProps } from "react";

import { cn } from "@/lib/utils";

type Variante = "aviso" | "info" | "sucesso";

const CORES: Record<
  Variante,
  { bg: string; border: string; iconBg: string; iconText: string; text: string }
> = {
  aviso: {
    bg: "bg-amber-50",
    border: "border-amber-200",
    iconBg: "bg-amber-100",
    iconText: "text-amber-700",
    text: "text-amber-900",
  },
  info: {
    bg: "bg-sky-50",
    border: "border-sky-200",
    iconBg: "bg-sky-100",
    iconText: "text-sky-700",
    text: "text-sky-900",
  },
  sucesso: {
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    iconBg: "bg-emerald-100",
    iconText: "text-emerald-700",
    text: "text-emerald-900",
  },
};

export function AlertCallout({
  variante = "aviso",
  icon: Icon,
  titulo,
  descricao,
  acao,
  className,
}: {
  variante?: Variante;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  titulo: string;
  descricao?: string;
  acao?: ReactNode;
  className?: string;
}) {
  const c = CORES[variante];
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5",
        c.bg,
        c.border,
        c.text,
        className,
      )}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          c.iconBg,
          c.iconText,
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">{titulo}</p>
        {descricao ? <p className="mt-0.5 text-sm opacity-90">{descricao}</p> : null}
      </div>
      {acao ? <div className="shrink-0">{acao}</div> : null}
    </div>
  );
}
