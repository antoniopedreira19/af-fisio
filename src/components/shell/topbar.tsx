import type { ReactNode } from "react";

export function Topbar({
  titulo,
  descricao,
  acoes,
  antes,
}: {
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
  antes?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-xl">
      <div className="flex min-h-[72px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        {antes}
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">{titulo}</h1>
          {descricao ? (
            <p className="hidden text-sm text-muted-foreground sm:block">
              {descricao}
            </p>
          ) : null}
        </div>
        {acoes ? <div className="flex items-center gap-2">{acoes}</div> : null}
      </div>
    </header>
  );
}
