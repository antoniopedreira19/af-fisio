# ADR-0002 — Stack técnica inicial

## Status

Aceito.

## Decisão

- Next.js com App Router e TypeScript estrito para a aplicação full-stack.
- React para a interface.
- PostgreSQL gerenciado pelo Supabase.
- Supabase Auth para identidade e Supabase Storage para anexos privados.
- Row Level Security como defesa adicional, sem substituir autorização da aplicação.
- Zod para validação de entradas nas fronteiras.
- Vitest para testes unitários e de integração de domínio.
- Playwright será adicionado quando o primeiro fluxo navegável existir.
- Deploy web inicialmente compatível com Vercel, mantendo regras de domínio independentes da plataforma.

## Motivos

- Uma base TypeScript reduz divergência entre interface e servidor.
- O App Router permite manter leitura e mutações próximas ao produto sem criar uma API separada prematuramente.
- PostgreSQL atende transações, constraints, auditoria e relatórios financeiros.
- Supabase reúne banco, autenticação e arquivos sem retirar a possibilidade de SQL e migrations versionadas.
- O monólito modular mantém velocidade de entrega com fronteiras evolutivas.

## Restrições

- Nenhuma chave privilegiada pode chegar ao navegador.
- Claims editáveis pelo usuário não podem autorizar ações.
- Toda tabela exposta deve possuir RLS e políticas específicas.
- Sessões no servidor precisam ser verificadas, não apenas lidas de cookies.
- Dependências e lockfile devem ser versionados.
- O schema será alterado somente por migrations revisáveis.

## Consequências

- Será necessário um projeto Supabase antes de testar autenticação e persistência remota.
- Desenvolvimento de domínio continuará testável sem conexão externa.
- Mudanças atuais do Next.js e Supabase devem ser verificadas nas documentações oficiais antes de implementação sensível.
