# Feature — Cobranças e pagamentos

Entregue na TASK 005.

## O que esta feature permite

- Toda consulta nasce com uma cobrança automática (trigger no insert).
- Recepção registra pagamentos manuais (Pix ou cartão) a partir do detalhe da consulta ou do paciente.
- Pagamento pode cobrir uma consulta, ser parcial, ou cobrir várias de uma vez via alocações.
- Split entre meios suportado (Pix + cartão para a mesma cobrança = 2 pagamentos + 2 alocações).
- Crédito do paciente é derivado: pagamento com alocação parcial/zero.
- Cancelamento de consulta paga dispara dialog "estornar vs manter crédito".
- Status da cobrança (`aberta`/`parcial`/`quitada`/`cancelada`) é derivado da soma de alocações ativas via função SQL + view `vw_cobrancas`.
- Página `/app/financeiro` lista cobranças abertas e parciais com filtros por período e paciente.
- Agenda ganha ponto colorido indicando status de pagamento por consulta (lista e calendário).
- Fisioterapeuta não acessa financeiro em lugar nenhum (RLS + UI).

## Garantias

- `UNIQUE(consulta_id)` em `cobrancas` impede dupla cobrança.
- Triggers de validação de alocação bloqueiam excedente, pagamento estornado e cobrança cancelada.
- `estornos_pagamento` e `historico_mudancas_financeiro` são append-only (`REVOKE UPDATE, DELETE`).
- Edição de preço de consulta com pagamento alocado é bloqueada no banco.
- Deleção direta de cobrança/pagamento/alocação é proibida por RLS; correção = cancelamento ou estorno.

## Limitações herdadas para outras TASKs

- Pacotes antecipados: TASK 004 (desbloqueada agora).
- Repasse ao fisioterapeuta usando valores recebidos: TASK 007.
- Relatório para reembolso: TASK 008.
- Integração com API bancária / webhook de Pix: TASK futura dedicada.
- Taxa de cartão como campo estruturado: TASK 007 (hoje registra bruto).

## Stack

Mantém a stack. Adiciona: nada novo.

## Arquivos principais

- **Banco:** `supabase/migrations/20261008100000_billing_cobrancas_pagamentos.sql`.
- **Domínio:** `src/modules/billing/domain/`.
- **Server:** `src/modules/billing/server/`.
- **UI:** `src/app/app/financeiro/`, `src/app/app/agenda/[id]/card-financeiro.tsx`, `src/app/app/agenda/[id]/dialog-registrar-pagamento.tsx`, `src/app/app/agenda/[id]/dialog-cancelar-com-pagamento.tsx`, `src/app/app/pacientes/[id]/seccao-financeiro.tsx`.
- **Nav:** `src/components/shell/sidebar.tsx`, `mobile-nav.tsx`.
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-10-08-cobrancas-e-pagamentos-design.md`.
- Plan: `docs/superpowers/plans/2026-10-08-cobrancas-e-pagamentos.md`.
- ADR-0008: `docs/decisions/0008-cobrancas-separadas-de-pagamentos.md`.
