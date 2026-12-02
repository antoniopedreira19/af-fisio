"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { CalendarCheck, Percent } from "lucide-react";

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
import { DateTimePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  atribuirFisio,
  mudarModalidadeConsulta,
  mudarStatusConsulta,
  remarcarConsulta,
} from "@/modules/scheduling/server/consulta-actions";
import {
  STATUS_TERMINAIS,
  type StatusConsulta,
  TRANSICOES_VALIDAS,
} from "@/modules/scheduling/domain/status-consulta";

import { DialogCancelarComPagamento } from "./dialog-cancelar-com-pagamento";

type ConsultaMinima = {
  id: string;
  atualizado_em: string;
  status: StatusConsulta;
  fisioterapeuta_id: string | null;
  inicio_em: string;
  modalidade_repasse: "turno" | "percentual" | null;
  valor_pago?: number;
};

const ROTULO_STATUS: Record<string, string> = {
  agendada: "Marcar como agendada",
  confirmada: "Confirmar",
  concluida: "Concluir",
  cancelada: "Cancelar",
  falta: "Marcar falta",
};

export function AcoesConsulta({
  consulta,
  fisios,
  podeGerenciar,
  podeMudarStatusProprio,
}: {
  consulta: ConsultaMinima;
  fisios: Array<{ id: string; nome: string }>;
  podeGerenciar: boolean;
  podeMudarStatusProprio: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmacaoStatus, setConfirmacaoStatus] = useState<StatusConsulta | null>(null);
  const [dialogRemarcar, setDialogRemarcar] = useState(false);
  const [dialogAtribuir, setDialogAtribuir] = useState(false);
  const [dialogModalidade, setDialogModalidade] = useState(false);
  const [dialogCancelarPago, setDialogCancelarPago] = useState(false);

  const podeAgir = podeGerenciar || podeMudarStatusProprio;
  const transicoes = TRANSICOES_VALIDAS[consulta.status] ?? [];
  const transicoesParaMostrar = podeGerenciar
    ? transicoes
    : transicoes.filter((s) => s === "concluida" || s === "falta");

  function executarMudancaStatus(novo: StatusConsulta) {
    if (
      (novo === "cancelada" || novo === "falta") &&
      (consulta.valor_pago ?? 0) > 0
    ) {
      setConfirmacaoStatus(null);
      setDialogCancelarPago(true);
      return;
    }
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", consulta.id);
      fd.set("atualizado_em", consulta.atualizado_em);
      fd.set("novo_status", novo);
      const r = await mudarStatusConsulta(fd);
      if (r.ok) {
        toast.success(`Status atualizado para "${novo}".`);
        setConfirmacaoStatus(null);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  if (!podeAgir) return null;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ações</CardTitle>
          <CardDescription>Mudar status, remarcar ou atribuir fisio</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {transicoesParaMostrar.map((novo) => (
            <Button
              key={novo}
              variant={STATUS_TERMINAIS.includes(novo) ? "outline" : "default"}
              className="w-full justify-start"
              onClick={() => setConfirmacaoStatus(novo)}
              disabled={pending}
            >
              {ROTULO_STATUS[novo] ?? novo}
            </Button>
          ))}
          {podeGerenciar &&
          (consulta.status === "agendada" || consulta.status === "confirmada") ? (
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setDialogRemarcar(true)}
              disabled={pending}
            >
              Remarcar
            </Button>
          ) : null}
          {podeGerenciar && consulta.status !== "concluida" ? (
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setDialogAtribuir(true)}
              disabled={pending}
            >
              {consulta.fisioterapeuta_id ? "Trocar fisioterapeuta" : "Atribuir fisioterapeuta"}
            </Button>
          ) : null}
          {podeGerenciar &&
          consulta.fisioterapeuta_id &&
          consulta.status !== "concluida" ? (
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setDialogModalidade(true)}
              disabled={pending}
            >
              {consulta.modalidade_repasse === "turno" ? (
                <>
                  <Percent className="size-4" /> Mudar para % por consulta
                </>
              ) : (
                <>
                  <CalendarCheck className="size-4" /> Mudar para turno
                </>
              )}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Dialog
        open={confirmacaoStatus !== null}
        onOpenChange={(o) => !o && setConfirmacaoStatus(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar mudança</DialogTitle>
            <DialogDescription>
              Mudar o status de "{consulta.status}" para "{confirmacaoStatus}"?
              {STATUS_TERMINAIS.includes(consulta.status) &&
              confirmacaoStatus !== null &&
              !STATUS_TERMINAIS.includes(confirmacaoStatus)
                ? " Isto é uma reversão de status terminal."
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmacaoStatus(null)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button
              onClick={() =>
                confirmacaoStatus && executarMudancaStatus(confirmacaoStatus)
              }
              disabled={pending}
            >
              {pending ? "Processando..." : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DialogRemarcar
        open={dialogRemarcar}
        onOpenChange={setDialogRemarcar}
        consulta={consulta}
        onDone={() => router.refresh()}
      />
      <DialogAtribuir
        open={dialogAtribuir}
        onOpenChange={setDialogAtribuir}
        consulta={consulta}
        fisios={fisios}
        onDone={() => router.refresh()}
      />
      <DialogMudarModalidade
        open={dialogModalidade}
        onOpenChange={setDialogModalidade}
        consulta={consulta}
        onDone={() => router.refresh()}
      />
      <DialogCancelarComPagamento
        open={dialogCancelarPago}
        onOpenChange={setDialogCancelarPago}
        consultaId={consulta.id}
        atualizadoEm={consulta.atualizado_em}
        valorPago={consulta.valor_pago ?? 0}
        onDone={() => router.refresh()}
      />
    </>
  );
}

function DialogMudarModalidade({
  open,
  onOpenChange,
  consulta,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  consulta: ConsultaMinima;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const novaModalidade: "turno" | "percentual" =
    consulta.modalidade_repasse === "turno" ? "percentual" : "turno";

  function confirmar() {
    const fd = new FormData();
    fd.set("id", consulta.id);
    fd.set("atualizado_em", consulta.atualizado_em);
    fd.set("modalidade_repasse", novaModalidade);
    startTransition(async () => {
      const r = await mudarModalidadeConsulta(fd);
      if (r.ok) {
        toast.success(`Modalidade alterada para ${novaModalidade}.`);
        onOpenChange(false);
        onDone();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mudar modalidade de repasse</DialogTitle>
          <DialogDescription>
            Atual: <strong>{consulta.modalidade_repasse ?? "—"}</strong>. Nova:{" "}
            <strong>{novaModalidade}</strong>.
            {novaModalidade === "turno" ? (
              <>
                {" "}
                O fisioterapeuta precisa estar escalado no turno deste horário.
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={pending}>
            {pending ? "Alterando..." : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogRemarcar({
  open,
  onOpenChange,
  consulta,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  consulta: ConsultaMinima;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [inicioEm, setInicioEm] = useState(consulta.inicio_em.slice(0, 16));

  function handleSubmit(fd: FormData) {
    fd.set("id", consulta.id);
    fd.set("atualizado_em", consulta.atualizado_em);
    startTransition(async () => {
      const r = await remarcarConsulta(fd);
      if (r.ok) {
        toast.success("Consulta remarcada.");
        onOpenChange(false);
        onDone();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remarcar consulta</DialogTitle>
          <DialogDescription>Escolha a nova data e hora.</DialogDescription>
        </DialogHeader>
        <form action={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="inicio_em">Novo início</Label>
            <DateTimePicker
              id="inicio_em"
              name="inicio_em"
              value={inicioEm}
              onChange={setInicioEm}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="motivo">Motivo (opcional)</Label>
            <Input id="motivo" name="motivo" placeholder="Ex: paciente pediu adiar" />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Remarcando..." : "Remarcar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DialogAtribuir({
  open,
  onOpenChange,
  consulta,
  fisios,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  consulta: ConsultaMinima;
  fisios: Array<{ id: string; nome: string }>;
  onDone: () => void;
}) {
  const [fisioId, setFisioId] = useState(consulta.fisioterapeuta_id ?? "");
  const [pending, startTransition] = useTransition();

  function confirmar() {
    const fd = new FormData();
    fd.set("id", consulta.id);
    fd.set("atualizado_em", consulta.atualizado_em);
    fd.set("fisioterapeuta_id", fisioId);
    startTransition(async () => {
      const r = await atribuirFisio(fd);
      if (r.ok) {
        toast.success("Fisioterapeuta atribuído.");
        onOpenChange(false);
        onDone();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {consulta.fisioterapeuta_id ? "Trocar fisioterapeuta" : "Atribuir fisioterapeuta"}
          </DialogTitle>
          <DialogDescription>Selecione o profissional.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Select value={fisioId} onValueChange={setFisioId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              {fisios.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={pending || !fisioId}>
            {pending ? "Processando..." : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
