"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { CalendarPlus, Package } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ToggleModoCriacao({
  modoAtual,
}: {
  modoAtual: "avulsa" | "pacote";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function trocar(novo: "avulsa" | "pacote") {
    const params = new URLSearchParams(searchParams.toString());
    if (novo === "pacote") params.set("modo", "pacote");
    else params.delete("modo");
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="inline-flex rounded-md border border-border bg-card p-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("avulsa")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "avulsa" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <CalendarPlus className="size-4" />
        Avulsa
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("pacote")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "pacote" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <Package className="size-4" />
        Pacote
      </Button>
    </div>
  );
}
