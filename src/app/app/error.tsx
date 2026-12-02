"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Topbar } from "@/components/shell/topbar";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app/error]", error);
  }, [error]);

  return (
    <>
      <Topbar titulo="Algo deu errado" />
      <main className="mx-auto w-full max-w-xl p-4 sm:p-6 lg:p-8">
        <div className="rounded-lg border border-border bg-card p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium">Não foi possível carregar esta página.</p>
              <p className="text-sm text-muted-foreground">
                Tente novamente. Se o problema continuar, informe o código abaixo
                ao suporte.
              </p>
            </div>
          </div>
          {error.digest ? (
            <p className="text-xs font-mono text-muted-foreground">
              Código: {error.digest}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={() => reset()}>Tentar novamente</Button>
            <Button variant="outline" asChild>
              <Link href="/app/agenda">Ir para a agenda</Link>
            </Button>
          </div>
        </div>
      </main>
    </>
  );
}
