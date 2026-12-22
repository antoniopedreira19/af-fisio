import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle } from "lucide-react";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { buscarConfiguracaoClinica } from "@/modules/clinic-config/server/configuracao-queries";

import { FormularioClinica } from "./formulario-clinica";

export const metadata = { title: "Configuração da clínica — AF Fisio" };

export default async function ConfiguracaoClinicaPage() {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");
  if (!sessao.capacidades.has("clinica.configurar")) redirect("/app/sem-permissao");

  let config;
  let erroCarregamento: string | null = null;
  try {
    config = await buscarConfiguracaoClinica();
  } catch (err) {
    erroCarregamento = err instanceof Error ? err.message : String(err);
  }

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/dashboard" rotulo="Voltar" />}
        titulo="Configuração da clínica"
      />
      <main className="mx-auto w-full max-w-[1000px] p-4 sm:p-6 lg:p-8">
        {erroCarregamento || !config ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="size-6 shrink-0 text-destructive" />
              <div className="space-y-2">
                <h2 className="text-lg font-semibold text-destructive">
                  Tabela de configuração da clínica não encontrada.
                </h2>
                <p className="text-sm text-muted-foreground">
                  A migration <code>20261222100000_configuracao_clinica_e_motivo_leitura.sql</code>{" "}
                  ainda não foi aplicada no banco. Enquanto isso, nem a tela de
                  configuração, nem a exportação de PDF funcionam.
                </p>
                {erroCarregamento ? (
                  <pre className="overflow-x-auto rounded-md bg-background p-3 text-xs text-muted-foreground">
                    {erroCarregamento}
                  </pre>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  Rode o SQL no Supabase Dashboard &gt; SQL Editor. O arquivo
                  está em <code>supabase/migrations/</code>.
                </p>
                <Button asChild variant="outline" size="sm">
                  <Link href="/app/dashboard">Voltar ao dashboard</Link>
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <FormularioClinica config={config} />
        )}
      </main>
    </>
  );
}
