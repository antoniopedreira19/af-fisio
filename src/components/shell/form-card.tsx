import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Container branco centralizado para formulários de criação/edição.
 * Usar como única criança da <main>. Max-width padrão 720px.
 */
export function FormCard({
  children,
  className,
  max = "md",
}: {
  children: React.ReactNode;
  className?: string;
  max?: "sm" | "md" | "lg";
}) {
  const larguraMax =
    max === "sm" ? "max-w-xl" : max === "lg" ? "max-w-4xl" : "max-w-2xl";
  return (
    <div className={cn("mx-auto w-full", larguraMax)}>
      <div
        className={cn(
          "rounded-2xl border border-border bg-card shadow-sm",
          "overflow-hidden",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Cabeçalho do FormCard. Ícone em pílula + título grande + descrição curta.
 */
export function FormCardHeader({
  icone: Icon,
  titulo,
  descricao,
  acoes,
}: {
  icone: LucideIcon;
  titulo: string;
  descricao?: string;
  acoes?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-4 border-b border-border bg-muted/30 px-6 py-5 sm:px-8">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold tracking-tight">{titulo}</h2>
        {descricao ? (
          <p className="mt-0.5 text-sm text-muted-foreground">{descricao}</p>
        ) : null}
      </div>
      {acoes ? <div className="shrink-0">{acoes}</div> : null}
    </div>
  );
}

/**
 * Corpo do card. Padding interno padronizado.
 */
export function FormCardBody({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-6 p-6 sm:p-8", className)}>{children}</div>
  );
}

/**
 * Seção dentro do card. Ícone pequeno + título + descrição + conteúdo.
 * Separar seções com <FormSectionDivider />.
 */
export function FormSection({
  icone: Icon,
  titulo,
  descricao,
  children,
}: {
  icone?: LucideIcon;
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <header className="flex items-start gap-2.5">
        {Icon ? (
          <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold tracking-tight">{titulo}</h3>
          {descricao ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{descricao}</p>
          ) : null}
        </div>
      </header>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function FormSectionDivider() {
  return <div className="h-px bg-border" />;
}

/**
 * Rodapé do card com ações primárias. Fundo sutil, borda superior.
 * Em formulários longos funciona como "ação sempre à vista" por estar no fim do card.
 */
export function FormActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-6 py-4 sm:px-8">
      {children}
    </div>
  );
}

/**
 * Dica curta abaixo de um campo. Use para explicar impacto, não para repetir o label.
 */
export function FormHint({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}
