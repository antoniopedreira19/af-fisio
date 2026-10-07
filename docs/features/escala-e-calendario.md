# Feature — Escala + calendário visual + modalidade de repasse

Entregue na TASK 003.

## O que esta feature permite

- Recepção monta a escala semanal: para cada dia, atribui fisios aos turnos manhã/tarde/noite.
- Botão "copiar semana anterior" duplica a escala com 1 clique via RPC `copiar_turnos_semana`.
- Fisio logado vê sua própria escala (leitura, RLS garante isolamento).
- Agenda ganha visualização calendário tipo Google Calendar: consultas aparecem como blocos coloridos nos horários exatos. Toggle lista/calendário no topo via query param `modo`.
- Cada consulta ganha `modalidade_repasse` (`turno` ou `percentual`) decidindo como o fisio é pago por aquela consulta.
- Default inteligente aplicado pela action ao atribuir fisio e ao criar consulta: fisio escalado no turno do horário → `turno`; fora → `percentual`.
- Nova consulta: UI mostra badge com a modalidade sugerida e botões de override (`Marcar como turno` / `Marcar como %` / `Usar sugestão`).
- Detalhe de consulta: dialog para alternar entre `turno` e `percentual` pós-atribuição.
- Validação de banco impede `modalidade=turno` sem turno escalado existente (trigger `validar_modalidade_turno`).

## Garantias

- `UNIQUE(fisioterapeuta_id, data, turno)` em `turnos_escala` impede escalação duplicada.
- Trigger `aplicar_snapshot_valor_turno` congela `valor_turno_snapshot` do cadastro no momento da criação — alterar `fisioterapeutas.valor_turno` não afeta turnos passados.
- `percentual_snapshot` em `consultas` é preenchido pela action a partir de `fisioterapeutas.percentual_consulta` sempre que `modalidade=percentual`.
- Trigger `validar_modalidade_turno` bloqueia inconsistência modalidade/turno de forma atômica.
- Auditoria append-only via `historico_mudancas_turno` + extensão do enum `tipo_mudanca_consulta` com `modalidade_repasse` (TASK 003).

## Limitações herdadas para outras TASKs

- Cálculo de repasse mensal real: fica para TASK 007 (usa `valor_turno_snapshot` e `percentual_snapshot` como base histórica).
- Calendário é só visão do dia; semana virá quando/se necessário.
- Fisio logado não pode editar sua escala (apenas ver).
- Não há presença de turno (check-in): simplificação acordada com o responsável — status operacional vive apenas na consulta.

## Stack

Mantém a stack de TASKs anteriores. Adiciona: nada — tudo é feito com os primitivos já instalados.

## Arquivos principais

- **Banco**: `supabase/migrations/20261007100000_escala_e_modalidade.sql`, `supabase/migrations/20261007100001_registrar_mudanca_consulta_com_modalidade.sql`, `supabase/migrations/20261007110000_rpc_copiar_turnos_semana.sql`.
- **Domínio**: `src/modules/schedule/domain/` (enum, helpers, Zod schemas).
- **Server**: `src/modules/schedule/server/` (queries, actions, RPC wrapper).
- **UI**: `src/app/app/escala/` (grid semanal + dialogs + copiar semana), `src/app/app/agenda/calendario-dia.tsx`, `src/app/app/agenda/toggle-modo.tsx`.
- **Alterações**: `src/modules/scheduling/*` (consulta ganha modalidade + default inteligente), `src/modules/therapists/*` (fisio ganha `valor_turno` e `percentual_consulta`).
- **Capacidades**: `src/modules/identity/domain/capacidades.ts` (adiciona `turnos.gerenciar`, `turnos.ler.todos`, `turnos.ler.proprios`).

## Referências

- Spec: `docs/superpowers/specs/2026-10-07-escala-e-calendario-design.md`.
- Plan: `docs/superpowers/plans/2026-10-07-escala-e-calendario.md`.
- ADR-0007: `docs/decisions/0007-modalidade-repasse-por-consulta.md`.
