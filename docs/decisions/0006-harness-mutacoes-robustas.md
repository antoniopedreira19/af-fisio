# ADR-0006 — Harness reforçado para mutações

## Status

Aceito.

## Contexto

A fatia de acesso (TASK 001) tinha harness mínimo. A spec de agenda identificou lacunas que, deixadas pra depois, custariam caro: duplo-clique criando entidades duplicadas, duas abas sobrescrevendo-se silenciosamente, transações multi-passo com estado parcial em caso de falha, erro de usuário sem forma de localizar no log, auditoria mutável.

## Decisão

Toda mutação no AF Fisio, a partir desta TASK, segue seis regras:

1. **Idempotência**: Server Action recebe `idempotency_key` (uuid gerado no form). Dedupe via tabela `idempotencia_mutacoes` com TTL de 24h.
2. **Concorrência otimista**: toda tabela editável tem `atualizado_em`. Form carrega esse valor; UPDATE condiciona em `atualizado_em = ?`. Zero linhas → 409 `conflito_atualizacao`.
3. **Transações multi-passo**: operações que escrevem em 2+ tabelas usam RPC Postgres `SECURITY DEFINER` com checagem de capacidade no corpo.
4. **Correlação de erro**: Server Action gera `request_id` curto; log inclui; UI mostra código em caso de falha.
5. **Auditoria write-only**: `REVOKE UPDATE, DELETE` em `historico_mudancas_consulta` e `eventos_auditoria_acesso` para todos roles aplicacionais.
6. **Paridade Zod ↔ banco**: toda constraint de domínio relevante existe nos dois lugares (Zod no servidor + CHECK/UNIQUE/EXCLUDE no banco).

## Consequências

- Formulários de criar/editar precisam ser pensados com `idempotency_key` e, no caso de edit, `atualizado_em` como hidden fields.
- Operações compostas viram RPC Postgres — autoria da função é mais complexa que uma Server Action pura mas garante atomicidade.
- Developers precisam declarar `request_id` em todo erro logado.
- Tentativa de bypass da auditoria via DELETE/UPDATE falha com erro de permissão explícito.
- Code review verifica paridade Zod ↔ constraint.

## Alternativas rejeitadas

- **Advisory locks** em vez de concorrência otimista: mais travamento, pior UX.
- **UI simples sem idempotency**: dupla submissão vira pedra no sapato.
- **Transações só em Server Actions com try/catch**: Supabase RPC + begin/commit do Postgres é mais robusto.

## Pendências para TASK 009 (hardening)

- Logger estruturado substituindo `console.error`.
- Rate limiting por usuário.
- Dashboard de observabilidade com queries sobre `request_id`.
