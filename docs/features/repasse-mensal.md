# Feature — Repasse mensal

Entregue na TASK 007 e simplificada na TASK 008.

## O que esta feature permite

- Página `/app/repasses` lista por mês quanto cada fisioterapeuta tem a receber.
- Página `/app/repasses/[fisio_id]?mes=MM&ano=YYYY` mostra o breakdown:
  - **Turnos trabalhados**: 1 linha por turno escalado × valor do turno vigente.
  - **Consultas (dono)**: 1 linha por consulta cujo dono é o fisio, mostrando valor cobrado, valor recebido, percentual, repasse líquido.
- Fisioterapeuta vê apenas o próprio repasse (RLS). Gestor/admin veem todos.
- Fechamento é **dinâmico** — não existe estado "fechado". Toda vez que a página abre, mostra o estado atual.
- Alíquotas (imposto, taxa cartão, valor do turno) vivem em `configuracoes_repasse` com vigência; gestor pode registrar nova vigência quando necessário.

## Regras de cálculo (TASK 008)

Para cada consulta **feita** e **paga** no mês:
- Base = **valor efetivamente recebido** (soma de `alocacoes_pagamento` ativas na cobrança da consulta).
- Imposto: 14,33% do valor recebido total.
- Taxa de cartão: 7,5% proporcional ao valor recebido em cartão (zero se foi PIX puro).
- Líquido = `recebido − recebido × imposto − recebido_cartao × taxa`.
- Repasse do dono = `líquido × percentual_dono / 100`.

Para cada turno escalado no mês:
- Repasse = `valor_turno_snapshot` (default R$ 70).

Consulta concluída em outubro **não paga** aparece listada no fechamento de outubro mas com valor de repasse zero (visualização, não cálculo).

## Garantias

- Função SQL `fechamento_do_mes(fisio, mes, ano)` com `security invoker` — respeita RLS do caller.
- Alíquotas vigentes = snapshot na leitura, baseadas em `concluida_em` da consulta.
- `configuracoes_repasse.vigente_desde` UNIQUE; append-only (REVOKE UPDATE, DELETE).

## Simplificações da TASK 008 sobre TASK 007

- **Removido**: estado `aberto/fechado` em fechamentos, botão "Fechar mês", RPC `fechar_fechamento_repasse`, confirmação textual.
- **Removido**: tabela `ajustes_fechamento` e UI de ajuste manual. Correções agora acontecem na origem (edita pagamento, cobrança, consulta).
- **Removido**: tabelas `fechamentos_repasse` e `itens_repasse` como armazenamento persistente. Fechamento é calculado on-the-fly.
- **Mudou**: base de cálculo de `preco_cobrado` → **valor efetivamente recebido**.
- **Mudou**: taxa de cartão de flat 7,5% em tudo → proporcional ao recebido em cartão.
- **Mudou**: `fisioterapeuta_master_id`/`percentual_master` → `fisioterapeuta_dono_id`/`percentual_dono`.

## Limitações herdadas para outras TASKs

- Pagamento efetivo (PIX, transferência) ao fisioterapeuta: fora de escopo.
- Nota fiscal eletrônica: TASK 008 original (fiscal/reembolso).
- Múltiplas moedas: fora de escopo.

## Arquivos principais

- **Banco:**
  - `supabase/migrations/20261019110000_repasse_tabelas_rls.sql` (TASK 007, mantém só `configuracoes_repasse`)
  - `supabase/migrations/20261025xxxxxx_remover_fechamento_estatico.sql` (TASK 008)
  - `supabase/migrations/20261025xxxxxx_funcao_fechamento_do_mes.sql` (TASK 008)
- **Domínio:** `src/modules/payouts/domain/` (types; cálculos auxiliares)
- **Server:** `src/modules/payouts/server/fechamento-queries.ts`
- **UI:** `src/app/app/repasses/`
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`

## Referências

- Spec: `docs/superpowers/specs/2026-10-25-master-atendente-turno-e-importacao-design.md`
- Plano: `docs/superpowers/plans/2026-10-25-master-atendente-turno-e-importacao.md`
- ADR-0012: `docs/decisions/0012-dois-repasses-por-consulta.md` (parcialmente superado pela ADR-0013)
- ADR-0013: `docs/decisions/0013-fechamento-dinamico.md` (criado na TASK 008)
