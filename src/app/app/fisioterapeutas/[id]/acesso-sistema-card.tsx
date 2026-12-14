"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Mail,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCog,
  Wrench,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  criarAcessoDoFisio,
  removerAcessoDoFisio,
  type CredencialProvisoria,
} from "@/modules/identity/server/acesso-actions";

type PapelOpcao = "fisioterapeuta" | "gestor" | "admin_tecnico";

const PAPEIS_OPCOES: {
  valor: PapelOpcao;
  titulo: string;
  descricao: string;
  Icone: typeof Stethoscope;
}[] = [
  {
    valor: "fisioterapeuta",
    titulo: "Fisioterapeuta",
    descricao: "Vê só a própria agenda, próprios turnos, prontuários vinculados e repasses próprios.",
    Icone: Stethoscope,
  },
  {
    valor: "gestor",
    titulo: "Gestor",
    descricao: "Visão total de consultas, prontuários e repasses. Pode calcular, fechar e ajustar repasse.",
    Icone: UserCog,
  },
  {
    valor: "admin_tecnico",
    titulo: "Admin técnico",
    descricao: "Acesso total ao sistema, incluindo gerência de usuários e papéis. Use com parcimônia.",
    Icone: Wrench,
  },
];

export function AcessoSistemaCard({
  fisioId,
  temAcesso,
  emailAtual,
  emailFisio,
}: {
  fisioId: string;
  temAcesso: boolean;
  emailAtual: string | null;
  emailFisio: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState(emailFisio ?? "");
  const [papeis, setPapeis] = useState<PapelOpcao[]>(["fisioterapeuta"]);
  const [credencial, setCredencial] = useState<CredencialProvisoria | null>(null);
  const [confirmarRemover, setConfirmarRemover] = useState(false);

  function alternarPapel(papel: PapelOpcao) {
    setPapeis((atuais) =>
      atuais.includes(papel)
        ? atuais.filter((p) => p !== papel)
        : [...atuais, papel],
    );
  }

  function gerar() {
    startTransition(async () => {
      const r = await criarAcessoDoFisio({ fisioId, email, papeis });
      if (r.ok) {
        setCredencial(r.dados);
        toast.success("Acesso criado. Copie as credenciais abaixo.");
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  function remover() {
    startTransition(async () => {
      const r = await removerAcessoDoFisio(fisioId);
      if (r.ok) {
        toast.success("Acesso removido.");
        setConfirmarRemover(false);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {temAcesso ? <ShieldCheck className="size-5" /> : <KeyRound className="size-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <CardTitle className="text-base">Acesso ao sistema</CardTitle>
          <CardDescription>
            {temAcesso
              ? "Este fisio tem login ativo para ver a própria agenda."
              : "Crie um acesso para o fisio entrar no sistema."}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {temAcesso ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
              <Mail className="size-4 text-muted-foreground" />
              <span className="truncate">{emailAtual ?? "—"}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmarRemover(true)}
              disabled={pending}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="size-4" /> Remover acesso
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email-acesso">E-mail de login</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email-acesso"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@exemplo.com"
                  className="pl-9"
                  autoComplete="off"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Geramos uma senha provisória. O fisio troca a senha no primeiro acesso.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>Papéis</Label>
              <p className="text-xs text-muted-foreground">
                Selecione pelo menos um. Por padrão, o acesso é de fisioterapeuta.
              </p>
              <div className="space-y-2">
                {PAPEIS_OPCOES.map(({ valor, titulo, descricao, Icone }) => {
                  const marcado = papeis.includes(valor);
                  return (
                    <label
                      key={valor}
                      className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                        marcado
                          ? "border-primary bg-primary/5"
                          : "border-border bg-card hover:bg-muted/40"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary"
                        checked={marcado}
                        onChange={() => alternarPapel(valor)}
                        aria-label={titulo}
                      />
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                        <Icone className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-sm font-medium">{titulo}</div>
                        <div className="text-xs text-muted-foreground">
                          {descricao}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <Button
              onClick={gerar}
              disabled={pending || !email.trim() || papeis.length === 0}
              aria-busy={pending}
            >
              {pending ? "Gerando…" : "Gerar acesso"}
            </Button>
          </div>
        )}
      </CardContent>

      <DialogCredenciais
        credencial={credencial}
        onClose={() => setCredencial(null)}
      />

      <Dialog open={confirmarRemover} onOpenChange={setConfirmarRemover}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-amber-600" /> Remover acesso?
            </DialogTitle>
            <DialogDescription>
              O usuário será excluído do sistema de autenticação. Para dar acesso
              de novo, você precisará criar com um novo e-mail.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmarRemover(false)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={remover}
              disabled={pending}
              aria-busy={pending}
            >
              {pending ? "Removendo…" : "Sim, remover"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function DialogCredenciais({
  credencial,
  onClose,
}: {
  credencial: CredencialProvisoria | null;
  onClose: () => void;
}) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    if (!credencial) return;
    const texto = `E-mail: ${credencial.email}\nSenha: ${credencial.senha}`;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
      toast.success("Credenciais copiadas.");
    } catch {
      toast.error("Não foi possível copiar. Copie manualmente.");
    }
  }

  return (
    <Dialog
      open={!!credencial}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-emerald-700" /> Acesso criado
          </DialogTitle>
          <DialogDescription>
            Envie estas credenciais ao fisio. Elas só aparecem aqui agora —
            depois não é possível recuperar a senha.
          </DialogDescription>
        </DialogHeader>
        {credencial ? (
          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4 font-mono text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">E-mail:</span>
              <span className="truncate font-semibold">{credencial.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Senha:</span>
              <span className="font-semibold">{credencial.senha}</span>
            </div>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
          <Button onClick={copiar}>
            {copiado ? (
              <>
                <Check className="size-4" /> Copiado
              </>
            ) : (
              <>
                <Copy className="size-4" /> Copiar credenciais
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
