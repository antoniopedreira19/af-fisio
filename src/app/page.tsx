import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { destinoPadraoDaSessao } from "@/modules/identity/server/destino-pos-login";

const foundations = [
  ["Produto", "Escopo, usuários e regras do MVP documentados."],
  ["Arquitetura", "Monólito modular com fronteiras explícitas."],
  ["Qualidade", "Lint, tipagem, testes e build em um único comando."],
  ["Segurança", "Dados clínicos tratados como sensíveis desde o início."],
] as const;

export default async function Home() {
  const sessao = await carregarSessaoAtual();
  if (sessao) redirect(destinoPadraoDaSessao(sessao.papeis));

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-16">
      <p className="text-sm font-bold uppercase tracking-widest text-primary">
        Fundação do projeto
      </p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">
        Operação clínica simples, segura e rastreável.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        O AF Fisio está sendo construído por fluxos completos: escala, agenda,
        atendimento, recebimento e repasse.
      </p>
      <Button asChild className="mt-6">
        <Link href="/login">Entrar no sistema</Link>
      </Button>

      <section className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {foundations.map(([title, description]) => (
          <Card key={title}>
            <CardContent className="pt-6">
              <CardTitle className="text-base">{title}</CardTitle>
              <p className="mt-2 text-sm text-muted-foreground">
                {description}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>
    </main>
  );
}
