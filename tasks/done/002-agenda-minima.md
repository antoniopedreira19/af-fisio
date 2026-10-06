# TASK 002 — Agenda mínima

## Status

**Done** — validação funcional feita pelo responsável em `2026-10-06`, após polimento visual e correções (fonte Geist carregando, botão de voltar nas sub-páginas, largura de conteúdo ampliada, admin_tecnico com acesso total à matriz).

## Objetivo

Entregar a primeira fatia operacional: pacientes, serviços, fisioterapeutas e consultas avulsas, com conflito garantido pelo banco, harness reforçado e UI em Tailwind + shadcn.

## Entregue

### Banco (migrations aplicadas em produção)

- `20261006175159_identidade_papeis_e_auditoria_acesso` (TASK 001).
- `20261006180217_otimizar_rls_e_indices_identidade` (TASK 001).
- `20261006213520_fundacao_agenda` — 6 tabelas novas (`pacientes`, `servicos`, `fisioterapeutas`, `consultas`, `historico_mudancas_consulta`, `idempotencia_mutacoes`), 2 enums (`status_consulta`, `tipo_mudanca_consulta`), função `fisioterapeuta_do_usuario_atual()`, 3 triggers (`atualizar_atualizado_em`, `aplicar_timestamps_status_consulta`, `registrar_mudanca_consulta`), 13 policies RLS.
- `20261006221147_rpc_consultas` — RPC `criar_consulta_com_paciente_novo` para transação multi-passo.

### Código

- **Stack UI** (TASK 002.1-5): Tailwind v4 + shadcn/ui + 15 componentes core + Geist font + Toaster global. `/login`, `/app`, `/app/sem-permissao`, home pública migrados.
- **Autorização** (TASK 002.8): 10 novas capacidades em `src/modules/identity/domain/capacidades.ts`.
- **Domínio** (TASK 002.9-13): schemas Zod + types + CPF validator + state machine de status + conflict helper + formatters.
- **Infra harness** (TASK 002.14): `correlation-id`, `money`, `data-br`, `idempotency`, `action-result` em `src/lib/`.
- **Server** (TASK 002.15-18): queries + actions para pacientes, serviços, fisioterapeutas, consultas com idempotência, concorrência otimista, correlação de erro, guarda de arquivamento, auditoria.
- **Shell** (TASK 002.19-20): sidebar escura à esquerda, mobile nav, topbar sticky.
- **UI por entidade** (TASK 002.21-28): list/novo/[id]/editar para pacientes, serviços, fisioterapeutas; agenda do dia + nova consulta + detalhe com dialogs de status/remarcar/atribuir + histórico.
- **API** (TASK 002.29): `GET /api/pacientes/busca` para autocomplete futuro.

### Documentação

- **ADR-0005** (stack UI).
- **ADR-0006** (harness reforçado).
- `docs/features/agenda-minima.md` novo — spec permanente pós-build.
- `docs/domain-rules.md` atualizado (status simplificado).
- `docs/security/permissions-matrix.md` atualizado (capacidades novas).
- `docs/data-model.md` atualizado (entidades implementadas).
- `docs/architecture/overview.md` atualizado (status dos módulos).
- `tasks/backlog/009-hardening-pre-producao.md` atualizado (advisors novos + E2E).

### Testes

- **Unit**: 112 testes passando (status machine, Zod schemas de 4 entidades, CPF validator, conflito, formatters, correlation-id, money, data-br, capacidades).
- **E2E (Playwright)**: deferido para TASK 009. Ruling registrado no ledger.
- **Smoke manual**: aguarda validação do responsável no browser.

## Validation status (final)

- `npm run validate` em `2026-10-06`: lint ok, typecheck ok, **112/112 testes**, build Next 16.3.8 com 17 rotas.
- Advisors Supabase pós-migration: WARNs esperados documentados (search_path, multiple_permissive_policies, FKs sem índice) → mitigação em TASK 009.
- Nenhum ERROR em advisors.

## Decisões relevantes

- Nomenclatura PT-BR em domínio, EN em infra; sem acentos/cedilha em identificadores.
- Dinheiro em `NUMERIC(10,2)`, nome sem sufixo `_centavos`.
- Separação operacional ↔ financeira: consulta não tem `valor_pago`; pagamento vive em módulo próprio futuro.
- Status operacional reduzido para 5 (removido `em_atendimento` e `remarcada`).
- Remarcar é mudança de data, não status — histórico captura.
- Fisio pode existir sem `user_id` vinculado.
- EXCLUDE constraint com `btree_gist` para conflito atômico.
- Idempotência obrigatória em toda mutação; concorrência otimista via `atualizado_em`.
- Auditoria write-only via REVOKE UPDATE/DELETE.
- E2E deferido conscientemente para TASK 009 — ledgered ruling.

## Pendências para TASKs futuras

- **TASK 003 (escala)**: turnos, presença, filtro de candidatos para atribuição.
- **TASK 004 (pacotes)**: `SessionPackage`, consumo automático na conclusão.
- **TASK 005 (financeiro)**: `cobrancas`, `pagamentos`, badge de estado financeiro na agenda.
- **TASK 006 (prontuário)**: evoluções, auditoria de leitura clínica.
- **TASK 007 (repasses)**: contratos + cálculo de repasse por turno/percentual.
- **TASK 008 (fiscal)**: nota fiscal + relatório de reembolso.
- **TASK 009 (hardening pré-produção)**: ver `tasks/backlog/009-hardening-pre-producao.md` — contém E2E + advisors + logger estruturado + rate limit + CSP + rotação de token + leaked password protection.

## Polimento visual pós-build (TASK 002.5)

Entregue em sequência à aprovação da TASK 002 base, no mesmo dia:

- Font Geist carregando corretamente (variáveis moviam-se no `<body>` mas `font-family` era aplicado em `<html>` — mudança para `<html>` com fallback explícito para Inter/system-sans).
- Primitivos `<EmptyState>` e `<AlertCallout>` compartilhados.
- Listas (pacientes, serviços, fisios) convertidas de tabela para linhas-cartão com avatar/ícone colorido + chevron no hover.
- Agenda com bloco de hora em font-mono, borda esquerda colorida por status, hover com lift sutil.
- Dashboard `/app` com 4 atalhos de módulo + 3 cards de contexto.
- Sidebar com barra lateral esmeralda no item ativo, ícone colorido, avatar circular no rodapé.
- Decisão de produto reversa: `admin_tecnico` ganhou acesso total (contra least-privilege original) para operar sem usuário secundário.
- `<BotaoVoltar>` adicionado em 11 sub-páginas (novo/[id]/editar de cada módulo + nova consulta e detalhe de consulta).
- Larguras ampliadas: listas/dashboards/detalhes agora em `max-w-[1400px]`; formulários mantidos estreitos (`max-w-3xl`/`max-w-2xl`).

## Próxima ação

Iniciar brainstorming da **TASK 003 — Escala + presença** (introduz turnos, confirmação de presença dos fisios, filtro de "candidatos disponíveis" ao atribuir consulta sem fisio — completa CF-02 e prepara CF-05).
