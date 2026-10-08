# ADR-0008 — Cobranças separadas de pagamentos

## Status

Aceita em 2026-10-08.

## Contexto

TASK 005 introduz financeiro. Precisávamos decidir se cobrança e pagamento são a mesma entidade (uma linha "pagamento" com valor e meio diretamente ligada à consulta) ou entidades separadas unidas por alocação.

## Decisão

Cobrança e pagamento são entidades separadas, unidas por `alocacoes_pagamento`:

- `cobrancas` modela dívida (o que a clínica tem a receber por consulta).
- `pagamentos` modela entrada de dinheiro (Pix ou cartão) do paciente.
- `alocacoes_pagamento` liga N pagamentos a M cobranças.
- `estornos_pagamento` registra reversão sem apagar o pagamento.

Além disso, **cobrança nasce no agendamento** (não na conclusão) via trigger, para permitir pagamento antecipado alocar normalmente.

## Alternativas descartadas

- **Pagamento com cobranca_id direto**: quebra split Pix+cartão e "1 pagamento cobre 2 consultas".
- **Lançamentos financeiros genéricos**: dificulta representar crédito (pagamento sem alocação completa) sem gambiarra.
- **Wallet (pagamento primeiro, cobrança depois)**: carga cognitiva alta na secretária.

## Consequências

- Crédito do paciente é query derivada (`valor_total - soma_alocacoes_ativas`), não entidade nova.
- Cancelamento de consulta paga vira caso-a-caso via dialog (estornar vs manter crédito).
- Status da cobrança é derivado da soma de alocações ativas, calculado por função SQL.
- 4 tabelas (cobranças, pagamentos, alocações, estornos) + 1 trilha append-only.
- Facilita TASK 004 (pacotes com pagamento antecipado), TASK 007 (repasse), TASK 008 (reembolso).
