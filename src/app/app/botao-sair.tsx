"use client";

import { useTransition } from "react";

import { Button } from "@/components/ui/button";

import { sair } from "./actions";

export function BotaoSair() {
  const [pending, startTransition] = useTransition();

  return (
    <form
      action={() => {
        startTransition(async () => {
          await sair();
        });
      }}
    >
      <Button
        type="submit"
        variant="outline"
        size="sm"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Saindo..." : "Sair"}
      </Button>
    </form>
  );
}
