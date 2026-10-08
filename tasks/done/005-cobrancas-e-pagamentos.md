# TASK 005 — Cobranças e pagamentos

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- Migrations aplicadas: `20261008100000_billing_cobrancas_pagamentos` + hardening (view security_invoker, search_path, revoke execute em trigger functions).
- 3 enums (`meio_pagamento`, `status_pagamento`, `status_cobranca`), 5 tabelas (`cobrancas`, `pagamentos`, `alocacoes_pagamento`, `estornos_pagamento`, `historico_mudancas_financeiro`), função `status_da_cobranca`, view `vw_cobrancas`, 9 trigger functions (criação, cancelamento, validações, histórico, marcar estornado), RLS por papel (recepcao, gestor, admin_tecnico, fisioterapeuta sem acesso), append-only em estornos e histórico.
- Capacidades novas: `cobrancas.ler`, `cobrancas.gerenciar`, `pagamentos.ler`, `pagamentos.gerenciar`, `pagamentos.estornar`.
- Módulo `billing`: domain (types, enum, schemas Zod, função pura de status), server (queries, actions registrarPagamento/alocarCredito/estornarPagamento/desalocar/cancelarConsultaComPagamento).
- UI: página `/app/financeiro` com filtros; card financeiro + dialog de pagamento no detalhe da consulta; dialog cancelar com pagamento (estornar/crédito); seção financeiro no detalhe do paciente; ponto de status na agenda (lista + calendário).
- Link "Financeiro" no sidebar e mobile-nav.
- ADR-0008 commitado.
- `CodigoErroAcao` estendido com códigos financeiros (`saldo_insuficiente`, `valor_excede_cobranca`, `pagamento_estornado`, `pagamento_ja_estornado`, `cobranca_cancelada`).
- Documentação permanente atualizada: `data-model.md`, `security/permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/cobrancas-e-pagamentos.md`.
- Testes unitários: 73 passando (status derivação + capacidades + demais pré-existentes).

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migration: zero ERROR, apenas WARNs pré-existentes (não introduzidos por esta task).
- Fluxos smoke manual pendentes (responsável valida: criar consulta, registrar Pix/cartão, split, pagar 2 consultas de 1 vez, cancelar paga com estornar/crédito, usar crédito em nova consulta, fisio sem acesso).

## Próxima ação

TASK 004 — Pacotes de sessão (agora com pagamento antecipado) ou TASK 007 — Repasse mensal.
