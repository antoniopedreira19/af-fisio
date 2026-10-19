# TASK 007 — Repasse mensal

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- ADR-0012 (supera ADR-0007): dois repasses independentes por consulta.
- 3 migrations:
  - `20261019100000_turnos_novos_ranges_e_pacientes_master`: ajuste de `turno_do_horario` (manhã 07:00–13:00, tarde 13:01–20:00), adição de `pacientes.fisioterapeuta_master_id` + `pacientes.percentual_master`.
  - `20261019110000_repasse_tabelas_rls`: enums (`status_fechamento`, `tipo_item_repasse`), tabelas `configuracoes_repasse` (seed 70 / 14,33 / 7,50), `fechamentos_repasse`, `itens_repasse` (append-only), `ajustes_fechamento` (append-only), RLS por policy.
  - `20261019120000_rpc_calcular_e_fechar_repasse`: RPCs `calcular_fechamento_repasse` + `fechar_fechamento_repasse`, SECURITY DEFINER com guard interna gestor/admin.
- Capacidades novas (6): `repasses.ler.proprios/todos`, `repasses.calcular/fechar/ajustar`, `configuracoes_repasse.gerenciar`.
- Módulo `payouts`:
  - Domain puro: `calcularLiquidoConsulta`, `calcularRepasseMaster`, `inicioFimDoMes`, types, Zod schemas (`calcularFechamento`, `fecharFechamento`, `ajusteFechamento`, `configuracaoRepasse`).
  - Server queries: `listarFechamentos`, `buscarFechamentoPorId`, `listarItensDoFechamento`, `listarAjustesDoFechamento`, `listarConfiguracoesRepasse`.
  - Server actions: `calcularFechamento`, `calcularFechamentoDoMesTodosFisios`, `fecharFechamento`, `registrarAjuste`, `criarVigenciaConfiguracao`.
- Form de paciente ganha campos "Fisioterapeuta master" (select) + "Percentual do master" (default 60).
- UI:
  - `/app/repasses` — lista mensal + seletor mes/ano + "Calcular mês" + "Nova configuração" (gestor).
  - `/app/repasses/[id]` — breakdown por turno/percentual + ajustes + botão "Fechar mês" com confirmação textual.
- Sidebar: item "Repasses" visível por capacidade.
- Docs permanentes atualizadas: `data-model.md`, `security/permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/repasse-mensal.md`.

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migrations: zero ERROR novo. Dois novos WARN "authenticated_security_definer_function_executable" para `calcular_fechamento_repasse` e `fechar_fechamento_repasse` — intencional, pattern dos demais RPCs do projeto; guard é feita internamente via `tem_papel`.
- Smoke SQL executado: consulta R$ 200 × (1 − 0,2183) × 60% = R$ 93,80 líquido master; recalcular aberto refaz itens; recalcular fechado falha com `fechamento_fechado`.
- Smoke manual pendente (responsável valida):
  - Cadastrar paciente escolhendo fisio master + percentual.
  - Concluir consulta.
  - Como gestor: `/app/repasses` → "Calcular mês" → ver fechamentos criados → entrar em um → ver itens turno + percentual → "Novo ajuste" (sinal negativo) → "Fechar mês" com confirmação.
  - Como fisio: ver apenas o próprio fechamento, sem botões de gestor.
  - Tentar re-fechar: erro amigável.
  - Tentar recalcular fechado: erro amigável.

## Próxima ação

TASK 008 — Fiscal/reembolso ou TASK 009 — Hardening pré-produção.
