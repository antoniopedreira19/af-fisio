# Feature — Pacotes de sessão

Entregue na TASK 004.

## O que esta feature permite

- Recepção cria N consultas de uma vez para o mesmo paciente via `/app/agenda/nova?modo=pacote`.
- Gerador por recorrência: dias da semana + horário + data de início + quantidade → datas automáticas.
- Cada linha gerada é editável individualmente antes de confirmar.
- Fisio é opcional no pacote; se preenchido, aplica a todas; se vazio, cada sessão nasce sem fisio.
- Preço fixo por sessão, snapshotado do serviço no momento da criação.
- Pacote nunca é cancelado inteiro — cada consulta é cancelada individualmente; pacote vira "encerrado" por derivação.
- "Pagar pacote inteiro" com 1 clique: dialog pré-preenche todas as cobranças abertas do pacote via alocações automáticas.
- Detalhe do paciente ganha seção "Pacotes" com cards por pacote (saldo, status, sessões clicáveis).
- Agenda mostra ícone de pacote discreto nas consultas vinculadas (lista e calendário).

## Garantias

- Trigger `validar_capacidade_pacote` bloqueia inserir mais sessões que `quantidade_total`.
- Trigger `aplicar_preco_pacote` força `preco_cobrado` = `preco_por_sessao` no insert, independente do valor enviado pela action.
- Trigger `bloquear_edicao_preco_pacote` impede update de `preco_cobrado` em consulta vinculada.
- Pacote imutável (RLS UPDATE negado) e indeletável (RLS DELETE negado + ON DELETE RESTRICT).
- Criação verdadeiramente atômica via RPC `criar_pacote_com_sessoes` (PL/pgSQL): pacote + N consultas numa única transação PG; falha em qualquer sessão causa rollback automático de todo o conjunto.
- RLS do fisio em pacotes: só vê pacotes com consulta atribuída a ele (via `fisioterapeuta_do_usuario_atual()`). Não vê pacotes de outros fisios.

## Limitações herdadas para outras TASKs

- Repasse mensal usando `pacotes_sessao` como base de cálculo por sessão: TASK 007.
- Transferir sessão não concluída para outro pacote: não implementado; secretária cancela e recria.
- Feriados: gerador de datas não pula feriados automaticamente; secretária remove manualmente da lista.

## Stack

Mantém a stack. Adiciona: nada novo.

## Arquivos principais

- **Banco:** `supabase/migrations/20261008200000_pacotes_sessao.sql`.
- **Domínio:** `src/modules/packages/domain/` (types, Zod, gerador de datas, status derivado).
- **Server:** `src/modules/packages/server/` (queries, action `criarPacote`).
- **UI:** `src/app/app/agenda/nova/formulario-pacote.tsx`, `src/app/app/pacientes/[id]/seccao-pacotes.tsx`, `src/app/app/pacientes/[id]/dialog-pagar-pacote.tsx`.
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-10-08-pacotes-de-sessao-design.md`.
- Plan: `docs/superpowers/plans/2026-10-08-pacotes-de-sessao.md`.
- ADR-0009: `docs/decisions/0009-pacote-como-modo-de-criacao.md`.
