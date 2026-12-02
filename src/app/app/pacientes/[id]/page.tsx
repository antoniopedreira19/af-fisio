import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil, Stethoscope } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientePorId } from "@/modules/patients/server/paciente-queries";
import { listarConsultasDoPaciente } from "@/modules/scheduling/server/consulta-queries";
import { listarCobrancasDoPaciente } from "@/modules/billing/server/cobranca-queries";
import { listarPagamentosDoPaciente } from "@/modules/billing/server/pagamento-queries";
import { listarCreditosDisponiveis } from "@/modules/billing/server/credito-queries";
import { formatarDataHora } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import { ehUuid } from "@/lib/utils";

import { DialogArquivar } from "./dialog-arquivar";
import { listarPacotesDoPaciente } from "@/modules/packages/server/pacote-queries";
import { temAcessoAoProntuario } from "@/modules/clinical/domain/acesso-prontuario";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { SeccaoFinanceiro } from "./seccao-financeiro";
import { SeccaoPacotes } from "./seccao-pacotes";

function formatarCpf(cpf: string | null): string {
  if (!cpf || cpf.length !== 11) return cpf ?? "—";
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

export default async function PacienteDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await autorizar("pacientes.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const paciente = await buscarPacientePorId(id);
  if (!paciente) notFound();

  const consultas = await listarConsultasDoPaciente(id, 500);
  const podeGerenciar = auth.sessao.capacidades.has("pacientes.gerenciar");

  const supabase = await createSupabaseServerClient();
  const { data: fisio } = await supabase
    .from("fisioterapeutas")
    .select("id")
    .eq("user_id", auth.sessao.usuarioId)
    .maybeSingle();
  const podeVerProntuario = temAcessoAoProntuario({
    papeis: [...auth.sessao.papeis],
    fisioId: fisio?.id ?? null,
    consultasDoPaciente: consultas.map((c) => ({
      fisioterapeuta_id: c.fisioterapeuta_id,
    })),
  });
  const podeVerFinanceiro = auth.sessao.capacidades.has("cobrancas.ler");
  const podePagarPacote = auth.sessao.capacidades.has("pagamentos.gerenciar");
  const pacotes = await listarPacotesDoPaciente(id);
  const [cobrancas, pagamentos, creditos] = podeVerFinanceiro
    ? await Promise.all([
        listarCobrancasDoPaciente(id),
        listarPagamentosDoPaciente(id),
        listarCreditosDisponiveis(id),
      ])
    : [[], [], []];

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/pacientes" rotulo="Voltar para pacientes" />}
        titulo={paciente.nome_completo}
        descricao={paciente.ativo ? "Paciente ativo" : "Paciente arquivado"}
        acoes={
          <>
            {podeVerProntuario ? (
              <Button asChild variant="outline">
                <Link href={`/app/pacientes/${paciente.id}/prontuario`}>
                  <Stethoscope className="size-4" /> Prontuário
                </Link>
              </Button>
            ) : null}
            {podeGerenciar ? (
              <>
                <Button asChild variant="outline">
                  <Link href={`/app/pacientes/${paciente.id}/editar`}>
                    <Pencil className="size-4" /> Editar
                  </Link>
                </Button>
                <DialogArquivar paciente={paciente} />
              </>
            ) : null}
          </>
        }
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dados pessoais</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Linha rotulo="Telefone" valor={paciente.telefone} />
              <Linha rotulo="E-mail" valor={paciente.email ?? "—"} />
              <Linha rotulo="CPF" valor={formatarCpf(paciente.cpf)} />
              <Linha
                rotulo="Nascimento"
                valor={paciente.data_nascimento ?? "—"}
              />
              {paciente.nome_responsavel ? (
                <>
                  <Linha
                    rotulo="Responsável"
                    valor={paciente.nome_responsavel}
                  />
                  <Linha
                    rotulo="Tel. responsável"
                    valor={paciente.telefone_responsavel ?? "—"}
                  />
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Endereço</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {paciente.endereco_logradouro ? (
                <>
                  <p>
                    {paciente.endereco_logradouro}
                    {paciente.endereco_numero
                      ? `, ${paciente.endereco_numero}`
                      : ""}
                    {paciente.endereco_complemento
                      ? ` - ${paciente.endereco_complemento}`
                      : ""}
                  </p>
                  <p>
                    {paciente.endereco_bairro ? `${paciente.endereco_bairro}, ` : ""}
                    {paciente.endereco_cidade}
                    {paciente.endereco_uf ? ` - ${paciente.endereco_uf}` : ""}
                  </p>
                  {paciente.endereco_cep ? <p>CEP {paciente.endereco_cep}</p> : null}
                </>
              ) : (
                <p className="text-muted-foreground">Endereço não cadastrado.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {paciente.observacoes ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Observações</CardTitle>
            </CardHeader>
            <CardContent className="whitespace-pre-wrap text-sm">
              {paciente.observacoes}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Histórico de consultas</CardTitle>
            <CardDescription>
              {consultas.length === 0
                ? "Nenhuma consulta registrada ainda."
                : `${consultas.length} consulta(s)`}
            </CardDescription>
          </CardHeader>
          {consultas.length > 0 ? (
            <CardContent className="divide-y">
              {consultas.map((c) => (
                <Link
                  key={c.id}
                  href={`/app/agenda/${c.id}`}
                  className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-accent/40"
                >
                  <div>
                    <div className="font-medium">{c.servico?.nome ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatarDataHora(c.inicio_em)} ·{" "}
                      {c.fisioterapeuta?.nome_completo ?? "sem fisio"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-xs text-muted-foreground">
                      {formatarMoeda(c.preco_cobrado)}
                    </span>
                    <Badge variant="secondary">{c.status}</Badge>
                  </div>
                </Link>
              ))}
            </CardContent>
          ) : null}
        </Card>

        <SeccaoPacotes pacotes={pacotes} pacienteId={id} podePagar={podePagarPacote} />

        {podeVerFinanceiro ? (
          <SeccaoFinanceiro
            cobrancas={cobrancas}
            pagamentos={pagamentos}
            creditos={creditos}
          />
        ) : null}
      </main>
    </>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="text-right">{valor}</span>
    </div>
  );
}
