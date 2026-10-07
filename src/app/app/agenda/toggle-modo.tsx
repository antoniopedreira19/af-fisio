"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { CalendarDays, List } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ToggleModo({ modoAtual }: { modoAtual: "lista" | "calendario" }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function trocar(novo: "lista" | "calendario") {
    const params = new URLSearchParams(searchParams.toString());
    params.set("modo", novo);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="inline-flex rounded-md border border-border bg-card p-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("calendario")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "calendario" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <CalendarDays className="size-4" />
        Calendário
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("lista")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "lista" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <List className="size-4" />
        Lista
      </Button>
    </div>
  );
}
