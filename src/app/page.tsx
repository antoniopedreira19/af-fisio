import { redirect } from "next/navigation";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

const foundations = [
  ["Produto", "Escopo, usuários e regras do MVP documentados."],
  ["Arquitetura", "Monólito modular com fronteiras explícitas."],
  ["Qualidade", "Lint, tipagem, testes e build em um único comando."],
  ["Segurança", "Dados clínicos tratados como sensíveis desde o início."],
] as const;

export default async function Home() {
  const sessao = await carregarSessaoAtual();
  if (sessao) {
    redirect("/app");
  }

  return (
    <main>
      <p className="eyebrow">Fundação do projeto</p>
      <h1>Operação clínica simples, segura e rastreável.</h1>
      <p className="summary">
        O AF Fisio está sendo construído por fluxos completos: escala, agenda,
        atendimento, recebimento e repasse. Esta tela confirma que o scaffold
        técnico está funcional; a primeira feature será o acesso seguro ao
        sistema.
      </p>

      <section className="status" aria-label="Pilares da fundação">
        {foundations.map(([title, description]) => (
          <article key={title}>
            <h2>{title}</h2>
            <p>{description}</p>
          </article>
        ))}
      </section>

      <p className="summary" style={{ marginTop: "2rem" }}>
        <a href="/login" className="eyebrow">
          Entrar no sistema →
        </a>
      </p>
    </main>
  );
}
