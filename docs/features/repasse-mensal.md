# Feature — Repasse mensal

Entregue na TASK 007.

## O que esta feature permite

- Dois tipos de repasse por consulta concluída, independentes:
  - **Turno**: valor fixo (R$ 70 default) pago a quem está escalado no turno. Pago mesmo sem atender consultas.
  - **Percentual**: % do líquido da consulta pago ao **fisioterapeuta master** (dono do paciente), com desconto de impostos (14,33% default) e taxa de cartão (7,50% default) antes do cálculo.
- Fechamento mensal por fisioterapeuta (`fechamentos_repasse`), estado `aberto → fechado` (one-way).
- Recalcular um fechamento aberto apaga itens antigos e refaz. Recalcular fechado falha.
- Ajustes pós-fechamento são registros separados (positivo ou negativo), nunca editam o fechamento.
- Configurações de alíquota com vigência; snapshot em cada item.
- Página `/app/repasses` lista mensal; fisio vê só o próprio (RLS). Gestor/admin veem todos.
- Página `/app/repasses/[id]` detalha itens + ajustes + totais; gestor pode registrar ajuste e fechar.

## Garantias

- `UNIQUE(fisioterapeuta_id, mes, ano)` em fechamentos.
- `itens_repasse` e `ajustes_fechamento` são append-only (`REVOKE UPDATE, DELETE`).
- Mutação de `fechamentos_repasse` e `itens_repasse` só via RPC SECURITY DEFINER com guard interna (gestor/admin).
- RLS por policy: fisio vê o próprio; gestor/admin veem tudo.
- Snapshot em cada item: `imposto_pct_snap`, `taxa_cartao_pct_snap`, `percentual_master_snap`. Mudanças futuras não retroagem.
- Alíquota usada = vigente **na data de conclusão da consulta** (join lateral).
- ADR-0012 supera ADR-0007. `consultas.modalidade_repasse` e `consultas.percentual_snapshot` permanecem como colunas legadas, não participam do cálculo.

## Limitações herdadas para outras TASKs

- **Snapshot de master por consulta**: v1 usa `pacientes.fisioterapeuta_master_id` **atual**. Mudança de master afeta recálculo (consultas antigas vão pro master vigente no momento do cálculo). v2 planeja `consultas.master_id_na_conclusao` snapshotada por trigger.
- **Pagamento efetivo (PIX, transferência)**: fora de escopo. Fechamento gera o valor; registro de pagamento efetivo entra em TASK futura.
- **Nota fiscal eletrônica**: tratada em TASK 008 (fiscal/reembolso).
- **Ajuste automático em caso de estorno de pagamento meses depois**: não é automático — gestor registra ajuste manual.
- **Múltiplas moedas**: fora de escopo.
- **Smoke de autorização por fisio real**: adiado pra validação no browser (RPC guard via `tem_papel` depende de user real criado via Supabase Auth).

## Arquivos principais

- **Banco:**
  - `supabase/migrations/20261019100000_turnos_novos_ranges_e_pacientes_master.sql`
  - `supabase/migrations/20261019110000_repasse_tabelas_rls.sql`
  - `supabase/migrations/20261019120000_rpc_calcular_e_fechar_repasse.sql`
- **Domínio:** `src/modules/payouts/domain/` (types, Zod schemas, cálculos puros)
- **Server:** `src/modules/payouts/server/` (queries + actions)
- **UI:** `src/app/app/repasses/` (lista) e `src/app/app/repasses/[id]/` (detalhe)
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`

## Referências

- Spec: `docs/superpowers/specs/2026-10-19-repasse-mensal-design.md`
- Plano: `docs/superpowers/plans/2026-10-19-repasse-mensal.md`
- ADR-0012: `docs/decisions/0012-dois-repasses-por-consulta.md`
- ADR-0007 (superada): `docs/decisions/0007-modalidade-repasse-por-consulta.md`
