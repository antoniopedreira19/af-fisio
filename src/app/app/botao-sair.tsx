"use client";

import { useTransition } from "react";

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
      <button
        type="submit"
        className="button-ghost"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Saindo..." : "Sair"}
      </button>
    </form>
  );
}
