# Feature — Prontuário clínico

Entregue na TASK 006.

## O que esta feature permite

- Prontuário por paciente (1 por paciente) com texto livre em Markdown.
- Evolução por consulta concluída (1 por consulta), também em Markdown.
- Nasce automaticamente: prontuário na criação do paciente; evolução na conclusão da consulta.
- Edição livre pelo autor (ou gestor/admin), com histórico append-only de todas as versões.
- Soft-delete de evolução com motivo opcional; restauração também registrada.
- Página `/app/pacientes/[id]/prontuario` com editor + timeline.
- Card de evolução no detalhe da consulta concluída.
- Auditoria LGPD de leitura via `eventos_leitura_prontuario`.

## Garantias

- `UNIQUE(paciente_id)` em prontuarios e `UNIQUE(consulta_id)` em evolucoes.
- Trigger `criar_evolucao_na_conclusao_consulta` idempotente — reverter status não duplica evolução.
- RLS: fisio só vê prontuário dos pacientes com quem tem consulta (via `fisioterapeuta_do_usuario_atual()`).
- Histórico e auditoria append-only (REVOKE UPDATE, DELETE).
- Edição direta de prontuário/evolução via REST bypassa auditoria LGPD de leitura — limitação aceita no MVP; fechado em TASK pré-produção.
- Export de prontuário em PDF: ver `docs/features/export-pdf-prontuario.md`.

## Limitações herdadas para outras TASKs

- Anexos (fotos, PDF de laudo): não implementado; TASK futura.
- Relatório LGPD "quem acessou meu prontuário": tabela existe, UI não.
- Campos clínicos estruturados obrigatórios: não; texto livre.
- Templates de evolução: não; texto livre.
- Assinatura digital/CRF: não; TASK pré-produção.

## Arquivos principais

- **Banco:** `supabase/migrations/20261014100000_prontuario_clinico.sql`.
- **Domínio:** `src/modules/clinical/domain/` (types, Zod, funções puras).
- **Server:** `src/modules/clinical/server/` (queries com auditoria + actions).
- **UI:** `src/app/app/pacientes/[id]/prontuario/`, `src/app/app/agenda/[id]/card-evolucao.tsx`.
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-10-14-prontuario-clinico-design.md`.
- Plan: `docs/superpowers/plans/2026-10-14-prontuario-clinico.md`.
- ADR-0011: `docs/decisions/0011-prontuario-auto-criado-por-trigger.md`.
