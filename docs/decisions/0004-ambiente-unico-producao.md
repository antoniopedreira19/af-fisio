# ADR-0004 — Ambiente único de produção durante o MVP

## Status

Aceito.

## Contexto

O responsável do produto decidiu operar o AF Fisio com um único projeto Supabase durante o MVP, sem ambiente de desenvolvimento ou staging separado. Essa decisão materializou-se em `2026-10-06`, quando a primeira migration estrutural (`identidade_papeis_e_auditoria_acesso`) precisou ser aplicada diretamente no projeto `nptxhghqapgzlnzqezyg`.

A alternativa consideraria manter projetos Supabase separados para dev, staging e produção. Foi recusada pelo custo operacional e pela ausência de usuários reais nesta fase.

## Decisão

- Haverá **um único** projeto Supabase durante o MVP.
- Toda migration é tratada como mudança em produção, mesmo quando o banco está vazio de dados reais.
- Toda migration precisa:
  - Existir como arquivo versionado em `supabase/migrations/`.
  - Ser revisada em diff antes da aplicação.
  - Ser aplicada sob aprovação humana explícita.
  - Ser aditiva por default; qualquer DDL destrutiva exige plano de rollback escrito.
- Agentes e desenvolvedores **não** possuem acesso autônomo para aplicar migrations; cada aplicação é um evento aprovado.
- O arquivo `.mcp.json`, que contém token privilegiado para o MCP do Supabase, é gitignored. Um `.mcp.json.example` sem segredos documenta o shape.
- Credenciais privilegiadas (service role, access token do MCP) jamais podem chegar ao navegador nem a logs.

## Consequências

- Qualquer bug operacional afeta usuários reais a partir do momento em que a clínica começar a usar o sistema.
- Testes de integração que exijam banco rodam contra o mesmo projeto; precisam usar schemas isolados (`test_<branch>`) ou tabelas temporárias para evitar contaminação futura.
- O CI do GitHub Actions roda `npm run validate` sem acesso ao projeto Supabase. Testes que dependem de banco real precisarão de um projeto efêmero ou de fixtures locais; isso será resolvido quando a primeira dependência real surgir.
- A ausência de ambiente dedicado reforça a necessidade de:
  - Backups frequentes.
  - Teste de restauração antes de qualquer migration que toque dados.
  - Advisors de segurança e performance executados após toda DDL.

## Verificação

- `.mcp.json` presente em `.gitignore` e ausente de `git ls-files`.
- Pasta `supabase/migrations/` versionada com um arquivo por migration aplicada.
- Cada ADR relacionado a schema aponta o nome do arquivo de migration correspondente.

## Pendências

- Rotacionar o `SUPABASE_ACCESS_TOKEN` presente localmente no `.mcp.json` original e substituí-lo por `${SUPABASE_ACCESS_TOKEN}` lido de `.env.local`.
- Definir rotina de backup e teste de restauração antes de os primeiros dados reais entrarem.
- Avaliar a criação de um projeto Supabase efêmero para o CI quando testes de integração dependerem do banco.
