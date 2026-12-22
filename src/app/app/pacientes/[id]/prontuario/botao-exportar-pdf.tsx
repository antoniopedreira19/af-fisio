"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { OpcoesExportPdf } from "@/modules/clinical/domain/export-pdf-schema";

function mensagemDoCodigo(codigo?: string): string {
  switch (codigo) {
    case "sem_acesso":
      return "Você não tem acesso ao prontuário deste paciente.";
    case "sem_capacidade":
      return "Seu papel não permite exportar prontuários.";
    case "paciente_nao_encontrado":
      return "Paciente não encontrado.";
    case "clinica_nao_configurada":
      return "Configure a clínica em Configurações > Clínica antes de exportar.";
    case "invalido":
      return "Opções inválidas. Verifique os filtros.";
    case "falha_auditoria":
      return "Falha ao registrar auditoria. Tente novamente.";
    case "erro_interno":
      return "Erro interno ao gerar o PDF. Veja o console para detalhes.";
    case "falha_renderizacao":
      return "Falha ao renderizar o PDF.";
    default:
      return "Falha ao gerar o PDF. Tente novamente.";
  }
}

export function BotaoExportarPdf({
  pacienteId,
}: {
  pacienteId: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [incluirAvaliacao, setIncluirAvaliacao] = useState(true);
  const [incluirEvolucoes, setIncluirEvolucoes] = useState(true);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [cadastro, setCadastro] = useState<"completo" | "resumido">("completo");

  async function gerar() {
    if (!incluirAvaliacao && !incluirEvolucoes) {
      toast.error("Selecione ao menos uma seção (avaliação ou evoluções).");
      return;
    }
    setGerando(true);
    const body: OpcoesExportPdf = {
      incluir_avaliacao: incluirAvaliacao,
      incluir_evolucoes: incluirEvolucoes,
      cadastro,
      ...(incluirEvolucoes && de ? { de } : {}),
      ...(incluirEvolucoes && ate ? { ate } : {}),
    };

    try {
      const res = await fetch(
        `/api/pacientes/${pacienteId}/prontuario/pdf`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );

      if (!res.ok) {
        let codigo: string | undefined;
        let detalhe: string | undefined;
        try {
          const j = (await res.json()) as {
            codigo?: string;
            detalhe?: string;
          };
          codigo = j.codigo;
          detalhe = j.detalhe;
        } catch {
          codigo = undefined;
        }
        if (detalhe) console.error("[export-pdf]", codigo, detalhe);
        toast.error(mensagemDoCodigo(codigo));
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? "prontuario.pdf";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success("PDF gerado.");
      setAberto(false);
    } catch (err) {
      console.error(err);
      toast.error(mensagemDoCodigo());
    } finally {
      setGerando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Download className="mr-1.5 size-4" />
          Exportar PDF
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exportar prontuário em PDF</DialogTitle>
          <DialogDescription>
            Escolha quais seções incluir. O PDF usa a identidade visual da
            clínica.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Seções</Label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={incluirAvaliacao}
                onChange={(e) => setIncluirAvaliacao(e.target.checked)}
                className="size-4 rounded border-input"
              />
              Avaliação / plano
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={incluirEvolucoes}
                onChange={(e) => setIncluirEvolucoes(e.target.checked)}
                className="size-4 rounded border-input"
              />
              Evoluções (ordem cronológica)
            </label>
          </div>

          {incluirEvolucoes ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-de" className="text-sm">
                  Evoluções de (opcional)
                </Label>
                <DatePicker id="exp-de" value={de} onChange={setDe} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-ate" className="text-sm">
                  Até (opcional)
                </Label>
                <DatePicker id="exp-ate" value={ate} onChange={setAte} />
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label className="text-sm font-medium">Dados cadastrais</Label>
            <div className="flex flex-col gap-1.5 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="cadastro"
                  value="completo"
                  checked={cadastro === "completo"}
                  onChange={() => setCadastro("completo")}
                  className="size-4"
                />
                <span>
                  <strong>Completo</strong> — nome, CPF, endereço, responsável,
                  contato.
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="cadastro"
                  value="resumido"
                  checked={cadastro === "resumido"}
                  onChange={() => setCadastro("resumido")}
                  className="size-4"
                />
                <span>
                  <strong>Resumido</strong> — nome, telefone, data de
                  nascimento.
                </span>
              </label>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setAberto(false)}
            disabled={gerando}
          >
            Cancelar
          </Button>
          <Button onClick={gerar} disabled={gerando}>
            {gerando ? "Gerando..." : "Gerar PDF"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
