# ADR-0011 — Prontuário e evolução auto-criados por trigger

## Status

Aceita em 2026-10-14.

## Contexto

TASK 006 introduz prontuário clínico. Decisão: o fisio deve apenas preencher, nunca clicar "criar prontuário" ou "criar evolução". Garantir que:
- Todo paciente tem exatamente 1 prontuário (mesmo que vazio).
- Toda consulta concluída tem exatamente 1 evolução (mesmo que vazia).

## Decisão

Dois triggers `SECURITY DEFINER` no banco:
- `criar_prontuario_na_insercao_paciente` AFTER INSERT em pacientes.
- `criar_evolucao_na_conclusao_consulta` AFTER UPDATE em consultas quando status transita para `concluida`. Idempotente via `on conflict (consulta_id) do nothing`.

Policies RLS impedem INSERT direto; só triggers criam.

## Alternativas descartadas

- Criar lazy no server action quando o fisio abre a tela: fisio precisa clicar; race condition se dois fisios abrirem ao mesmo tempo.
- Criar via lógica no action da consulta: duplicaria lógica em várias actions (mudarStatus, cancelarConsultaComPagamento etc).

## Consequências

- Fisio sempre encontra prontuário e evolução prontos pra preencher.
- Reversão de status (`concluida → confirmada → concluida`) não duplica evolução.
- Para consultas que nunca foram concluídas, nenhuma evolução existe.
- Soft-delete da evolução não afeta o trigger (idempotência olha `consulta_id`, não `removido_em`).
