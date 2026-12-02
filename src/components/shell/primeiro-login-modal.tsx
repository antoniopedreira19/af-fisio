"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trocarSenhaPrimeiroLogin } from "@/modules/identity/server/acesso-actions";

/**
 * Modal modal — não pode ser fechado sem concluir a troca de senha.
 * Renderizado no layout do app quando precisaTrocarSenha = true.
 */
export function PrimeiroLoginModal() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function submeter() {
    if (senha.length < 8) {
      setErro("A senha deve ter ao menos 8 caracteres.");
      return;
    }
    if (senha !== confirmacao) {
      setErro("As senhas não coincidem.");
      return;
    }
    setErro(null);
    startTransition(async () => {
      const r = await trocarSenhaPrimeiroLogin(senha);
      if (r.ok) {
        toast.success("Senha atualizada. Bem-vindo!");
        router.refresh();
      } else {
        setErro(r.mensagem);
      }
    });
  }

  return (
    <Dialog open>
      <DialogContent
        className="max-w-md"
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <KeyRound className="size-5" />
          </div>
          <DialogTitle>Defina sua senha</DialogTitle>
          <DialogDescription>
            Este é seu primeiro acesso. Crie uma senha pessoal para continuar
            usando o sistema.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submeter();
          }}
          className="space-y-3"
        >
          <div className="space-y-1.5">
            <Label htmlFor="senha-nova">Nova senha</Label>
            <div className="relative">
              <Input
                id="senha-nova"
                type={mostrar ? "text" : "password"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                autoFocus
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setMostrar((m) => !m)}
                aria-label={mostrar ? "Esconder senha" : "Mostrar senha"}
                className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
              >
                {mostrar ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="senha-confirmacao">Confirme a senha</Label>
            <Input
              id="senha-confirmacao"
              type={mostrar ? "text" : "password"}
              value={confirmacao}
              onChange={(e) => setConfirmacao(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          {erro ? (
            <p className="text-sm text-destructive">{erro}</p>
          ) : null}
          <Button
            type="submit"
            disabled={pending || !senha || !confirmacao}
            aria-busy={pending}
            className="w-full"
          >
            {pending ? "Salvando…" : "Definir senha e continuar"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
