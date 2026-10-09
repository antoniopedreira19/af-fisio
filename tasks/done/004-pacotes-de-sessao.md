# TASK 004 — Pacotes de sessão

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- Migration `20261008200000_pacotes_sessao` aplicada: tabela `pacotes_sessao`, coluna `consultas.pacote_id`, 3 triggers (capacidade, aplicar preço, bloquear edição), RLS por papel, revoke execute em trigger functions.
- Capacidade nova `pacotes.gerenciar` + 4 testes.
- Módulo `packages`: domain (types, Zod, gerador de datas puro com 4 testes, status derivado puro com 4 testes), server (queries, action `criarPacote` com rollback transacional).
- UI: toggle "Avulsa | Pacote" em `/app/agenda/nova`; formulário de pacote com gerador + lista editável + resumo; seção "Pacotes em andamento" no detalhe do paciente com saldo/status/sessões; dialog "Pagar pacote inteiro" com 1 clique via pré-preenchimento de alocações; ícone de pacote na agenda (lista + calendário).
- ADR-0009 commitado.
- Documentação permanente atualizada: `data-model.md`, `security/permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/pacotes-de-sessao.md`.

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migration: zero ERROR novos; WARNs restantes são todos pré-existentes.
- Smoke manual pendente (responsável valida: criar pacote 5 sessões ter/qui 15h com fisio; criar sem fisio; tentar vincular 6ª sessão; cancelar 1 sessão; pagar pacote inteiro em 1 clique; fisio sem acesso visual a pacote; detalhe paciente mostra card correto; conflito EXCLUDE causa rollback).

## Próxima ação

TASK 006 — Prontuário clínico ou TASK 007 — Repasse mensal.
