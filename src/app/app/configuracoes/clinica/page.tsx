import { redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { buscarConfiguracaoClinica } from "@/modules/clinic-config/server/configuracao-queries";

import { FormularioClinica } from "./formulario-clinica";

export const metadata = { title: "Configuração da clínica — AF Fisio" };

export default async function ConfiguracaoClinicaPage() {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");
  if (!sessao.capacidades.has("clinica.configurar")) redirect("/app/sem-permissao");

  const config = await buscarConfiguracaoClinica();

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/dashboard" rotulo="Voltar" />}
        titulo="Configuração da clínica"
      />
      <main className="mx-auto w-full max-w-[1000px] p-4 sm:p-6 lg:p-8">
        <FormularioClinica config={config} />
      </main>
    </>
  );
}
