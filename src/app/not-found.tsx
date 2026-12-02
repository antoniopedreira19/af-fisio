import Link from "next/link";
import { FileSearch } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 p-6 text-center">
      <FileSearch className="h-10 w-10 text-muted-foreground" />
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Página não encontrada</h1>
        <p className="text-sm text-muted-foreground">
          O endereço acessado não existe ou foi removido.
        </p>
      </div>
      <Button asChild>
        <Link href="/app/agenda">Voltar para a agenda</Link>
      </Button>
    </main>
  );
}
