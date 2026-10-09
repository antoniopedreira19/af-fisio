# TASK 001 — Fundação do projeto

## Status

Done — fatia vertical de acesso implementada e validada em uso pelo responsável nas TASKs seguintes (login real, admin_tecnico com acesso total, RLS exercitada em cada módulo).

## Objetivo

Criar o Minimum Viable Harness, consolidar o contexto do produto e preparar decisões suficientes para iniciar a primeira fatia vertical protegida.

## Concluído

- Repositório Git inicializado.
- Estrutura documental inicial criada.
- Escopo e non-goals registrados.
- Regras confirmadas registradas.
- Arquitetura conceitual proposta.
- Modelo de dados conceitual criado.
- Contexto de segurança e estratégia de testes criados.
- Fluxos críticos enumerados.
- Stack técnica selecionada e registrada em ADR.
- Scaffold inicial da aplicação criado.
- Primeira regra de domínio automatizada: somente consulta concluída consome pacote.
- ADR-0001 (monólito modular) movido para "Aceito".
- Matriz detalhada de papéis e permissões do MVP registrada em `docs/security/permissions-matrix.md`.
- Especificação da primeira fatia vertical de acesso em `docs/features/auth-access-slice.md`.
- ADR-0003 (autorização deny-by-default) registrado.
- ADR-0004 (ambiente único de produção durante o MVP) registrado.
- CI do GitHub Actions configurado em `.github/workflows/validate.yml`, executando o mesmo contrato de `npm run validate` em ambiente limpo.
- `.mcp.json` do Supabase MCP adicionado a `.gitignore`; template seguro criado em `.mcp.json.example`.
- Migration SQL versionada em `supabase/migrations/20261006120000_identidade_papeis_e_auditoria_acesso.sql`.
- Migration de otimização versionada em `supabase/migrations/20261006175200_otimizar_rls_e_indices_identidade.sql` **aplicada** em produção (versão `20261006180217`). Resultado: advisors `auth_rls_initplan`, `multiple_permissive_policies` e `unindexed_foreign_keys` resolvidos.
- Primeiro usuário com papel `admin_tecnico` semeado via dashboard/service_role.
- Fatia vertical de acesso implementada (código + testes):
  - Cliente SSR do Supabase em `src/lib/supabase/{server,browser,middleware}.ts`.
  - Validação lazy de variáveis públicas em `src/lib/env.ts` (não quebra build em CI sem secrets).
  - Middleware em `middleware.ts` para refresh de sessão em todas as rotas.
  - Camada de autorização em `src/modules/identity/`: `papeis.ts`, `capacidades.ts`, `carregar-sessao.ts` (com `autorizar` deny-by-default), `auditoria.ts`.
  - 12 testes unitários cobrindo mapa de capacidades (positivos e negativos para cada papel; união; deny-by-default).
  - Rotas: `/login` (público), `/app` (protegida), `/app/sem-permissao`, `/api/me`, `/api/admin/ping` (exige `usuarios.gerenciar`), logout via server action.

## Pendente

- Resolver decisões financeiras ainda abertas em `docs/domain-rules.md` (não bloqueiam a fatia de acesso).
- Confirmar as três decisões pendentes de permissões listadas em `docs/security/permissions-matrix.md` antes de implementar seus respectivos fluxos.
- Habilitar `Leaked Password Protection` no Supabase Auth antes dos primeiros usuários reais (advisor `auth_leaked_password_protection`).
- Mitigar advisor pré-existente `rls_auto_enable` SECURITY DEFINER executável por anon/authenticated (não introduzido por esta task; corrigir em migration separada).
- Implementar a fatia vertical de autenticação e autorização conforme `docs/features/auth-access-slice.md`.

## Decisões relevantes

- IA não faz parte do MVP em runtime.
- O produto começa como monólito modular.
- Regras críticas são determinísticas e auditáveis.
- Autorização é deny-by-default; papéis vêm da tabela interna `usuarios_papeis`, nunca de `user_metadata` do Supabase Auth.
- Nomenclatura: identificadores de domínio em PT-BR snake_case sem acentos (papéis `recepcao`, `fisioterapeuta`, `gestor`, `admin_tecnico`); infra em inglês.
- Ambiente único de produção durante o MVP (ADR-0004); não há projeto Supabase de dev.
- Migrations aplicadas em produção após aprovação explícita por chamada:
  - `20261006175159_identidade_papeis_e_auditoria_acesso` (tabelas, enums, função `tem_papel`, RLS, policies).
  - `20261006180217_otimizar_rls_e_indices_identidade` (consolidou SELECT policies, usou `(select auth.uid())` para evitar reavaliação por linha, criou índice coberto em `concedido_por`).
- Tipos TypeScript gerados em `src/lib/supabase/database.types.ts` a partir do schema remoto.
- RLS no PostgreSQL é defesa em profundidade e cobre a mesma matriz; a camada aplicacional permanece autoritativa para UX e auditoria.
- CI é obrigatório antes de qualquer deploy e executa o mesmo `npm run validate`.

## Bloqueios

- Nenhum bloqueio para iniciar a implementação da fatia vertical de acesso.
- Fluxos financeiros, de prontuário, de pacotes e de agenda permanecem bloqueados até a fatia de acesso ser validada.

## Validation status

- `npm run validate` executado em `2026-10-06` após a fatia de acesso:
  - `check:agent-docs`: sincronizados.
  - `lint`: passou.
  - `typecheck`: passou.
  - `test`: 2 arquivos, 19 testes passaram.
  - `build`: Next.js 16.3.8 passou; rotas registradas `/`, `/login`, `/app`, `/app/sem-permissao`, `/api/me`, `/api/admin/ping`, `/api/health` + middleware.
- Smoke tests manuais com `curl` no dev server:
  - `/api/health` → 200.
  - `/api/me` sem sessão → 401 `{erro: "nao_autenticado"}`.
  - `POST /api/admin/ping` sem sessão → 401.
  - `/app` sem sessão → redirect para `/login`.
  - `/login` → 200.
- Fluxo positivo (login real + acesso autenticado + `/api/admin/ping` como admin_tecnico): a ser validado pelo responsável em navegador.
- CI: workflow adicionado; execução remota ainda não exercitada.
- Segurança: política de autorização implementada; threat model operacional detalhado permanece pendente para antes de produção.

## Próxima ação

1. Responsável valida o fluxo positivo no navegador em `http://localhost:3001/login` (login com admin_tecnico, confirma `/app`, `/api/me`, `POST /api/admin/ping`).
2. Habilitar `Leaked Password Protection` no painel do Supabase Auth antes de criar outros usuários.
3. Adicionar migration com RPC `SECURITY DEFINER` para que `eventos_auditoria_acesso` possa receber `INSERT` do role `authenticated` (hoje a escrita cai silenciosamente para evitar interromper o fluxo de login/logout).
4. Encerrar TASK 001 com evidências e abrir a próxima: TASK 002 — Agenda diária da recepção, começando por brainstorming + spec.
