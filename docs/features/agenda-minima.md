# Feature — Agenda mínima

Primeira fatia operacional do AF Fisio. Entregue na TASK 002.

## O que esta feature permite

**Para a recepção** (papel `recepcao`):
- Cadastrar, editar e arquivar pacientes (nome e telefone obrigatórios; CPF, e-mail, data de nascimento, responsável, endereço e observações opcionais).
- Cadastrar, editar, arquivar e reativar serviços (nome, descrição, duração em minutos, preço em R$).
- Cadastrar, editar, arquivar e reativar fisioterapeutas (nome, CREFITO, e-mail, telefone, vínculo opcional com usuário do sistema).
- Visualizar a agenda do dia como lista cronológica, com navegação entre dias (ontem, hoje, amanhã, data específica).
- Criar consulta avulsa escolhendo paciente, serviço, horário, e opcionalmente fisioterapeuta.
- Mudar status de uma consulta: `agendada`, `confirmada`, `concluida`, `cancelada`, `falta`.
- Reverter status terminal com confirmação explícita.
- Remarcar consulta (muda a data, não cria nova).
- Atribuir ou trocar fisioterapeuta.
- Editar observações.
- Ver histórico completo de mudanças por consulta.

**Para o fisioterapeuta** (papel `fisioterapeuta`, com usuário vinculado):
- Ver somente a sua agenda (consultas atribuídas a si).
- Marcar status operacionais nas suas consultas: `concluida`, `falta`.

**Para o gestor** (papel `gestor`):
- Leitura de pacientes, serviços, fisioterapeutas e consultas (todas).

**Para o administrador técnico** (papel `admin_tecnico`):
- Gerenciar pacientes, serviços, fisioterapeutas.
- Sem acesso à agenda (não é o papel operacional).

## Garantias técnicas

- **Conflito de agenda impossível**: `EXCLUDE` constraint no Postgres com `tstzrange` + GiST impede sobreposição de consultas do mesmo fisio (exceto status terminal cancelada/falta). Resistente a race conditions, duplo-clique, duas abas.
- **Concluir sem fisio bloqueado**: CHECK constraint `consultas_concluida_tem_fisio`.
- **Dedupe de mutações**: idempotency key por formulário + tabela `idempotencia_mutacoes`.
- **Concorrência otimista**: toda edição condiciona em `atualizado_em` — duas pessoas editando o mesmo registro, a segunda recebe `409 conflito_atualizacao`.
- **Auditoria append-only**: trigger `registrar_mudanca_consulta` grava toda criação/mudança de status/remarcação/atribuição em `historico_mudancas_consulta`. `REVOKE UPDATE, DELETE` para todos os roles aplicacionais.
- **RLS específico por capacidade**: cada tabela tem policies por operação × papel; nunca `authenticated` sozinho.
- **Correlação de erro**: toda Server Action gera `request_id` curto; se der erro, toast mostra código + log do servidor registra o mesmo id.
- **Snapshot de preço**: `consultas.preco_cobrado` captura o preço do serviço no momento do agendamento — mudar o preço depois não afeta consultas antigas.
- **Separação operacional ↔ financeira**: a tabela `consultas` **não** carrega campos de pagamento. Pagamento virá como entidade própria na TASK 005.

## Fluxos operacionais cobertos

- **CF-01** (consulta avulsa): paciente → agendamento → fisio → conclusão. ✅ completo.
- **CF-04** (falta/cancelamento/remarcação): nenhum consome pacote (não há pacote nesta TASK), histórico consultável. ✅ completo.
- **CF-02** (consulta atribuída no dia): atribuição manual funciona; o filtro "candidatos no turno" fica para TASK 003 (escala).

## Limitações conhecidas (herdadas para outras TASKs)

- **Sem turnos/escala**: não há conceito de "quem está presente agora". Recepção precisa saber de cabeça. → **TASK 003**.
- **Sem pacotes**: toda consulta é avulsa; não há consumo automático de sessão. → **TASK 004**.
- **Sem financeiro**: `preco_cobrado` é só snapshot; não há cobrança/pagamento/estorno. → **TASK 005**.
- **Sem prontuário**: fisioterapeuta não registra evolução ainda. → **TASK 006**.
- **Sem repasses**: nenhum cálculo de remuneração. → **TASK 007**.
- **Sem suíte E2E**: Playwright + 5 testes end-to-end deferidos para TASK 009 (hardening). Testes unitários (112) cobrem invariantes de domínio.
- **Advisors de otimização pendentes**: `function_search_path_mutable` em 2 trigger functions, `multiple_permissive_policies` em `consultas`, 11 FKs sem índice coberto — todos deferidos para migration de otimização em TASK 009.
- **Autocomplete de paciente ao criar consulta**: implementado como `select` plano por simplicidade. O endpoint `/api/pacientes/busca` existe para substituir por autocomplete real quando valer o esforço.
- **Observabilidade**: `console.error` por enquanto. Logger estruturado em TASK 009.

## Stack

- Next.js 16 App Router + TypeScript estrito.
- Supabase (@supabase/ssr) para auth + DB.
- Tailwind CSS v4 + shadcn/ui (ADR-0005).
- lucide-react, react-hook-form, sonner, date-fns, date-fns-tz, zod.

## Arquivos principais

- **Banco**: `supabase/migrations/20261006190000_fundacao_agenda.sql`, `supabase/migrations/20261006220000_rpc_consultas.sql`.
- **Domínio**: `src/modules/patients/domain/`, `src/modules/services/domain/`, `src/modules/therapists/domain/`, `src/modules/scheduling/domain/`.
- **Server**: `src/modules/*/server/`.
- **UI**: `src/app/app/{pacientes,servicos,fisioterapeutas,agenda}/`.
- **Shell**: `src/components/shell/{sidebar,topbar,mobile-nav,logo-mark}.tsx`.
- **Infra**: `src/lib/{action-result,correlation-id,idempotency,money,data-br,utils}.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-10-06-agenda-minima-design.md`.
- Plan: `docs/superpowers/plans/2026-10-06-agenda-minima.md`.
- Ledger de execução: `.superpowers/sdd/2026-10-06-agenda-minima/progress.md`.
- Decisões: ADR-0005 (stack UI), ADR-0006 (harness mutações).
