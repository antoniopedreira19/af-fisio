# TASK 003 — Escala + calendário visual + modalidade de repasse

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- Migrations aplicadas:
  - `20261007100000_escala_e_modalidade`: enums `turno`, `modalidade_repasse`, `tipo_mudanca_turno`; tabelas `turnos_escala`, `historico_mudancas_turno`; novos campos em `fisioterapeutas` (`valor_turno`, `percentual_consulta`) e `consultas` (`modalidade_repasse`, `percentual_snapshot`); triggers de snapshot, validação e histórico; RLS por capacidade.
  - `20261007100001_registrar_mudanca_consulta_com_modalidade`: extensão de `historico_mudancas_consulta` para capturar troca de modalidade (migration separada por restrição PG de ADD VALUE + USE no mesmo tx).
  - `20261007110000_rpc_copiar_turnos_semana`: RPC `copiar_turnos_semana(origem, destino)` para duplicação atômica de semana.
- Capacidades novas no mapa e policies: `turnos.gerenciar`, `turnos.ler.todos`, `turnos.ler.proprios`.
- Módulo `schedule`: domínio (enum fixo, `turnoDoHorario`, `rotuloTurno`, Zod), server (queries, actions, RPC wrapper).
- Alterações em `scheduling`: consulta aceita e persiste `modalidade_repasse`, default inteligente baseado em escala + horário, `percentual_snapshot` capturado da ficha do fisio, validação delegada ao banco; action `mudarModalidadeConsulta`.
- Alterações em `therapists`: form com `valor_turno` e `percentual_consulta` com nota sobre snapshot.
- UI nova: `/app/escala` com grid semanal 7×3, dialog adicionar/remover fisio, botão copiar semana com confirmação, navegação prev/esta/next semana + date picker.
- Agenda redesign: toggle lista/calendário via query param; calendário visual tipo Google Calendar com CSS Grid (05h–23h, slots de 30min), blocos coloridos por status, clicáveis.
- Nova consulta: UI mostra badge de modalidade sugerida com override manual (`turno`/`%`/usar sugestão).
- Detalhe de consulta: linha "Modalidade de repasse" exibida; dialog para alternar com validação server-side.
- ADR-0007 (`docs/decisions/0007-modalidade-repasse-por-consulta.md`) commitado.
- Documentação permanente atualizada: `data-model.md`, `security/permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/escala-e-calendario.md`.
- Testes unitários expandidos: 134 passando no total (turno boundaries, capacidades, data-br, money, consulta-schema, conflito, status).

## Validation status

- `npm run validate` passa (lint, typecheck, 134 testes, build).
- `npm run check:agent-docs` passa (AGENTS.md e CLAUDE.md sincronizados).
- Advisors Supabase pós-migration: sem WARNs novos críticos no fluxo da TASK.
- Fluxos smoke manual pendentes (responsável valida em navegador: criar turnos, copiar semana, criar consulta dentro/fora de turno, alternar modalidade, visualizar calendário).

## Próxima ação

TASK 004 — Pacotes de sessão.
