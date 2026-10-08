"use client";

import { Button } from "@/components/ui/button";

export function BotaoPagarPacote(_: { pacoteId: string; pacienteId: string }) {
  return (
    <Button className="w-full" disabled>
      Pagar pacote inteiro (em breve)
    </Button>
  );
}
