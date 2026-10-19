# TASK 006 — Prontuário clínico

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- Migration `20261014100000_prontuario_clinico` aplicada: 5 tabelas (prontuarios, evolucoes, historico_mudancas_prontuario, historico_mudancas_evolucao, eventos_leitura_prontuario), 4 triggers (criar prontuário na inserção de paciente, criar evolução na conclusão de consulta idempotente, histórico de prontuário antes de UPDATE, histórico de evolução antes de UPDATE com ação derivada), RLS por vínculo + append-only em histórico e auditoria, revoke execute em trigger functions.
- ADR-0011 commitado (auto-criação por trigger).
- Capacidades novas (6): `prontuarios.ler.vinculados/todos`, `prontuarios.editar.vinculados/todos`, `evolucoes.gerenciar.proprias/todas` + 17 testes.
- Módulo `clinical`: domínio (types, Zod, status derivado puro com 4 testes, sanitização Markdown com 5 testes, acesso puro com 6 testes), server (queries com auditoria LGPD de leitura, actions atualizar/remover/restaurar).
- UI: página `/app/pacientes/[id]/prontuario` com editor (textarea Markdown) + timeline de evoluções; card de evolução no detalhe da consulta concluída com remove/restore; botão "Prontuário" no topbar do paciente condicional por acesso.
- Docs permanentes atualizadas: `data-model.md`, `security/permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/prontuario-clinico.md`.

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migration: zero ERROR novos.
- Smoke manual pendente (responsável valida):
  - Criar paciente → prontuário vazio nasce.
  - Concluir consulta → evolução vazia nasce; reverter + reconcluir não duplica.
  - Fisio A atende X e vê prontuário; Fisio B sem vínculo não vê (nem botão).
  - Edição salva histórico; mostra versões.
  - Soft-delete e restauração funcionam.
  - Gestor edita evolução de outro fisio.
  - Recepção não vê nada clínico.
  - Query de leitura grava linha em `eventos_leitura_prontuario`.

## Próxima ação

TASK 007 — Repasse mensal foi iniciada e concluída (ver `tasks/active/007-repasse-mensal.md`).
