"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

import { DialogPagarPacote } from "./dialog-pagar-pacote";

export function BotaoPagarPacote({
  pacoteId,
  pacienteId,
}: {
  pacoteId: string;
  pacienteId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="w-full" onClick={() => setOpen(true)}>
        Pagar pacote inteiro
      </Button>
      <DialogPagarPacote
        open={open}
        onOpenChange={setOpen}
        pacoteId={pacoteId}
        pacienteId={pacienteId}
      />
    </>
  );
}
