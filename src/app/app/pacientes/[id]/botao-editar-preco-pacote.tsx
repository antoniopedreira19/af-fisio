"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";

import { DialogEditarPrecoPacote } from "./dialog-editar-preco-pacote";

export function BotaoEditarPrecoPacote({
  pacoteId,
  precoAtual,
  quantidadeTotal,
}: {
  pacoteId: string;
  precoAtual: number;
  quantidadeTotal: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        className="w-full"
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" /> Editar preço
      </Button>
      <DialogEditarPrecoPacote
        open={open}
        onOpenChange={setOpen}
        pacoteId={pacoteId}
        precoAtual={precoAtual}
        quantidadeTotal={quantidadeTotal}
      />
    </>
  );
}
