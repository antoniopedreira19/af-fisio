# TASK 008 — Fechamento dinâmico, renomeação e importação em lote — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans.

**Goal:** Simplificar o modelo de repasse (fechamento dinâmico sem estado, base = valor recebido, taxa cartão proporcional); renomear `fisioterapeuta_master_id` → `fisioterapeuta_dono_id`; tornar o campo obrigatório após backfill; entregar importação em lote de pacientes.

**Architecture:** Fase A renomeia + atualiza docs. Fase B reescreve o fechamento como função SQL de leitura dinâmica (sem estado). Fase C entrega importação em lote. Fase D fecha com SET NOT NULL + validate.

**Tech Stack:** Next.js 16 + React 19 + TypeScript strict + Supabase + Zod + sonner + Tailwind v4 + shadcn/ui + vitest + `papaparse` (adicionar na Fase C).

**Spec:** `docs/superpowers/specs/2026-10-25-master-atendente-turno-e-importacao-design.md`

## Global Constraints

- Nomes físicos em PT-BR, snake_case.
- Fechamento **sem estado** — nenhuma coluna status, nenhum RPC fechar, nenhum ajuste manual.
- Base de cálculo do repasse ao dono = **valor recebido** (soma de alocações ativas), não `preco_cobrado`.
- Taxa de cartão proporcional ao recebido em cartão.
- Imposto 14,33% sobre valor recebido total.
- Período do fechamento = mês da `consultas.concluida_em` (regime de competência).
- Alíquota aplicada = vigente na data da consulta.
- Importação `tudo ou nada` por default; "ignorar inválidas" com checkbox explícito.
- `papaparse` como dependência nova (parser CSV robusto).
- CSV: UTF-8, delimitador `,` ou `;` autodetectado, BOM aceito.

## Review Focus

1. **Pagamento parcial**: consulta R$ 200, recebido R$ 150 → repasse sobre 150. Teste em Fase B.
2. **Split PIX+cartão**: taxa só sobre o pedaço em cartão. Teste em Fase B.
3. **Pagamento estornado**: contribui 0. Teste em Fase B.
4. **CSV delimitador `;`**: autodetect. Teste em Fase C.
5. **Reupload do mesmo arquivo**: retorna rascunho existente. Teste em Fase C.

---

## FASE A — Renomear coluna + atualizar docs

### Task 1: Renomear `fisioterapeuta_master_id` → `fisioterapeuta_dono_id` + `percentual_master` → `percentual_dono`

**Files:**
- Create: `supabase/migrations/<timestamp>_renomear_dono_do_paciente.sql`
- Modify: `src/lib/supabase/database.types.ts` (regen).
- Modify: `src/modules/patients/domain/paciente-schema.ts`.
- Modify: `src/modules/patients/server/paciente-actions.ts`.
- Modify: `src/app/app/pacientes/formulario-paciente.tsx` (rótulo "Dono" + campo obrigatório pra novos).
- Modify: `tests/unit/paciente-schema.test.ts`.

**Interfaces:**
- Produces: colunas `pacientes.fisioterapeuta_dono_id` e `pacientes.percentual_dono`.
- Consumes: nada.

- [ ] **Step 1: Escrever migration** (ALTER TABLE RENAME COLUMN pra ambas; renomeia índice `idx_pacientes_master` → `idx_pacientes_dono`; renomeia constraint do FK).
- [ ] **Step 2: Apply + regen types + typecheck.** Vai dar erro de compilação em vários lugares — próximo step corrige.
- [ ] **Step 3: Atualizar schema Zod** — campos renomeados.
- [ ] **Step 4: Atualizar actions e form** — campos renomeados; rótulo "Dono do paciente".
- [ ] **Step 5: Atualizar testes.**
- [ ] **Step 6: Typecheck + testes passam.**
- [ ] **Step 7: Commit.**

### Task 2: Atualizar docs permanentes

**Files:**
- Modify: `docs/data-model.md` — ShiftDefinition com horas corretas; Patient com `fisioterapeuta_dono_id` NOT NULL (post-backfill) + nova seção "Papéis em um ciclo clínico".
- Modify: `docs/domain-rules.md` — seção "Remuneração e repasses" descrevendo o modelo simples (consulta paga gera repasse ao dono + turno gera repasse por presença); remover decisões abertas resolvidas.
- Modify: `docs/features/repasse-mensal.md` — atualizar com novo modelo (ou criar `docs/features/repasses.md` novo).

**Interfaces:** nenhuma.

- [ ] **Step 1: Atualizar `data-model.md`.**
- [ ] **Step 2: Atualizar `domain-rules.md`.**
- [ ] **Step 3: Atualizar/reescrever `features/repasse-mensal.md`.**
- [ ] **Step 4: Commit.**

---

## FASE B — Fechamento dinâmico

### Task 3: Dropar artefatos da TASK 007 (ajustes, status, RPCs)

**Files:**
- Create: `supabase/migrations/<timestamp>_remover_fechamento_estatico.sql`

**Interfaces:**
- Produces: schema sem `ajustes_fechamento`, sem `fechamentos_repasse.status/.fechado_em/.fechado_por`, sem RPCs `fechar_fechamento_repasse` e `calcular_fechamento_repasse`.
- Consumes: Task 1 (coluna renomeada).

- [ ] **Step 1: Migration**:
  ```sql
  drop function if exists public.calcular_fechamento_repasse(uuid, smallint, smallint);
  drop function if exists public.fechar_fechamento_repasse(uuid);
  drop table if exists public.ajustes_fechamento;
  drop table if exists public.itens_repasse;
  drop table if exists public.fechamentos_repasse;
  drop type if exists public.status_fechamento;
  drop type if exists public.tipo_item_repasse;
  ```
- [ ] **Step 2: Apply + regen types + typecheck.** Vai quebrar o módulo payouts — próxima task reescreve.

### Task 4: Nova função SQL `fechamento_do_mes`

**Files:**
- Create: `supabase/migrations/<timestamp>_funcao_fechamento_do_mes.sql`

**Interfaces:**
- Produces: função `fechamento_do_mes(p_fisio uuid, p_mes smallint, p_ano smallint)` retornando setof (ver spec).

- [ ] **Step 1: Migration** com a função SQL completa da spec. `security invoker`, `stable`, `grant to authenticated`.
- [ ] **Step 2: Apply.**
- [ ] **Step 3: Smoke SQL**:
  - Cria fisio + paciente (dono=fisio, 60%) + consulta R$ 200 concluída + cobrança + pagamento R$ 150 cartão + alocação.
  - `select * from fechamento_do_mes(fisio_id, mes, ano)`.
  - Expectativa: 1 linha tipo `consulta`, `valor_recebido=150`, `recebido_cartao=150`, `imposto_pct_snap=14.33`, `taxa_cartao_pct_snap=7.5`, `percentual_dono_snap=60`.
  - Cálculo esperado: líquido = 150 − 150×0.1433 − 150×0.075 = 150 − 21.495 − 11.25 = 117.255 → 117.26. Repasse dono = 117.26 × 0.60 = 70.36.
- [ ] **Step 4: Smoke 2 — split PIX+cartão**:
  - R$ 200 consulta, R$ 100 PIX + R$ 100 cartão.
  - Expectativa: `valor_recebido=200`, `recebido_cartao=100`. Líquido = 200 − 200×0.1433 − 100×0.075 = 200 − 28.66 − 7.5 = 163.84. Repasse = 163.84 × 0.60 = 98.30.
- [ ] **Step 5: Smoke 3 — pagamento estornado**:
  - Pagamento estornado → contribuição 0.
- [ ] **Step 6: Smoke 4 — consulta sem pagamento**:
  - Entra na listagem (`tipo='consulta'`), `valor_recebido=0`, `pago=false`, `repasse_dono=0`.
- [ ] **Step 7: Regen types + typecheck.**
- [ ] **Step 8: Commit.**

### Task 5: Server queries dinâmicas

**Files:**
- Modify: `src/modules/payouts/server/fechamento-queries.ts` — reescreve: usar RPC `fechamento_do_mes`.
- Delete: `src/modules/payouts/server/fechamento-actions.ts` (não precisa mais — nenhuma mutação de fechamento).
- Delete: `src/modules/payouts/server/configuracao-actions.ts` (configuração continua existindo mas ação pode ser preservada só se precisar). Mantém `listarConfiguracoesRepasse` em queries.
- Delete: `src/modules/payouts/domain/calcular-fechamento-schema.ts`, `fechar-fechamento-schema.ts`, `ajuste-fechamento-schema.ts`.
- Modify: `src/modules/payouts/domain/fechamento-types.ts` — tipos refletindo o retorno da função.
- Delete: `src/modules/payouts/domain/item-repasse-types.ts`.

**Interfaces:**
- Produces:
  - `listarFechamentoDoMes({fisio_id, mes, ano}): Promise<LinhaFechamento[]>` → chama RPC.
  - `listarFisiosComFechamento({mes, ano}): Promise<Array<{fisio_id, nome, total}>>` → agrega.
- Consumes: Task 4.

- [ ] **Step 1: Novo type `LinhaFechamento`** espelhando o retorno da função.
- [ ] **Step 2: Nova query `listarFechamentoDoMes`.**
- [ ] **Step 3: Nova query `listarFisiosComFechamento`** — itera fisios ativos chamando a função e somando.
- [ ] **Step 4: Deletar arquivos obsoletos** (actions, schemas Zod sem uso).
- [ ] **Step 5: Typecheck.**
- [ ] **Step 6: Commit.**

### Task 6: Simplificar UI de repasses

**Files:**
- Modify: `src/app/app/repasses/page.tsx` — lista fisios do mês com total.
- Modify ou Delete: `src/app/app/repasses/[id]/page.tsx` — virar `src/app/app/repasses/[fisio_id]/page.tsx` com detalhe dinâmico, ou unificar numa rota só com `?fisio=`.
- Delete: `src/app/app/repasses/[id]/botao-fechar.tsx`, `lista-ajustes.tsx`.
- Modify: `src/app/app/repasses/[id]/tabela-turnos.tsx`, `tabela-percentual.tsx` — ajustar pra novo tipo.
- Delete: `src/app/app/repasses/botoes-acao.tsx` (remove "Calcular mês"; a configuração continua acessível de outra forma, ou deixa no mesmo lugar sem "Calcular").

**Interfaces:**
- Consumes: queries da Task 5.

- [ ] **Step 1: Reescrever `/app/repasses/page.tsx`** — tabela de fisios × total do mês (sem badge status, sem botão fechar/calcular).
- [ ] **Step 2: Reescrever rota de detalhe** — mostra linhas do `fechamento_do_mes` separadas por tipo (turnos / consultas). Consulta sem pagamento aparece com badge "não paga" + repasse zerado.
- [ ] **Step 3: Deletar botões/dialogs obsoletos.**
- [ ] **Step 4: Mantém dialog "Nova configuração"** (vigência de alíquotas) — gestor ainda precisa poder mudar.
- [ ] **Step 5: Smoke manual (anotar).**
- [ ] **Step 6: Validate + commit.**

---

## FASE C — Importação em lote

### Task 7: Domain — parser CSV + validação

**Files:**
- Create: `src/modules/import/domain/parse-csv.ts`.
- Create: `src/modules/import/domain/normalizar-linha.ts`.
- Create: `src/modules/import/domain/validar-linha-paciente.ts`.
- Create: `src/modules/import/domain/importacao-types.ts`.
- Create: `tests/unit/parse-csv.test.ts`.
- Create: `tests/unit/normalizar-linha.test.ts`.
- Create: `tests/unit/validar-linha-paciente.test.ts`.
- Add dep: `papaparse` (`npm i papaparse`, `npm i -D @types/papaparse`).

**Interfaces:**
- Produces:
  - `parseCSV(conteudo: string): { linhas: Record<string,string>[]; delimitador: ','|';'; erro?: string }`
  - `normalizarLinhaPaciente(linha): Record<string, unknown>`
  - `validarLinhaPaciente(linha, fisios, cpfsExistentes): { ok: true, dados } | { ok: false, erros }`

- [ ] **Step 1: Instalar papaparse.**
- [ ] **Step 2: Teste parseCSV com `,` + `;` + BOM** (RED → implementar → GREEN).
- [ ] **Step 3: Teste normalização** (RED → implementar → GREEN): CPF sem pontuação, UF upper, trim geral.
- [ ] **Step 4: Teste validação** (RED → implementar → GREEN): obrigatórios, CPF DV, dedupe interno, fisio dono existente.
- [ ] **Step 5: Commit.**

### Task 8: Migration — tabelas de importação

**Files:**
- Create: `supabase/migrations/<timestamp>_importacao_pacientes.sql`.

**Interfaces:**
- Produces: enum `status_importacao`, tabelas `importacoes_pacientes` + `linhas_importacao`, RLS, REVOKEs.

- [ ] **Step 1: Migration** com estrutura da spec. RLS: gestor + admin.
- [ ] **Step 2: Apply + advisors.**
- [ ] **Step 3: Regen types + typecheck.**
- [ ] **Step 4: Commit.**

### Task 9: Capacidade + RPC `aplicar_importacao_pacientes` + Server actions

**Files:**
- Create: `supabase/migrations/<timestamp>_rpc_aplicar_importacao.sql`.
- Modify: `src/modules/identity/domain/capacidades.ts` — adiciona `pacientes.importar` (gestor + admin).
- Modify: `tests/unit/capacidades.test.ts`.
- Create: `src/modules/import/server/importacao-queries.ts`.
- Create: `src/modules/import/server/importacao-actions.ts`.

**Interfaces:**
- Produces:
  - `criarRascunhoImportacao(fd)`: parsea + valida + grava `importacoes_pacientes` + `linhas_importacao`.
  - `aplicarImportacao(fd)`: chama RPC com guard gestor/admin.
  - RPC `aplicar_importacao_pacientes(p_importacao_id uuid, p_ignorar_invalidas boolean)`.

- [ ] **Step 1: Teste capacidade `pacientes.importar`** (RED → implementar → GREEN).
- [ ] **Step 2: Migration RPC** (SECURITY DEFINER + guard interno).
- [ ] **Step 3: Server queries.**
- [ ] **Step 4: Server actions com Zod.**
- [ ] **Step 5: Smoke SQL** — rascunho válido + aplicar + verifica `pacientes` criados + `paciente_id_criado` em linhas.
- [ ] **Step 6: Commit.**

### Task 10: UI de importação

**Files:**
- Create: `src/app/app/pacientes/importar/page.tsx`.
- Create: `src/app/app/pacientes/importar/formulario-upload.tsx`.
- Create: `src/app/app/pacientes/importar/[id]/page.tsx`.
- Create: `src/app/app/pacientes/importar/[id]/tabela-linhas.tsx`.
- Create: `src/app/app/pacientes/importar/[id]/botao-aplicar.tsx`.
- Create: `public/templates/template-importacao-pacientes.csv`.
- Modify: `src/app/app/pacientes/page.tsx` — botão "Importar planilha" visível a gestor/admin.

**Interfaces:**
- Consumes: Task 9.

- [ ] **Step 1: Página de upload com dry-run.**
- [ ] **Step 2: Preview com totais + tabela paginada.**
- [ ] **Step 3: Dialog "aplicar" com confirmação textual.**
- [ ] **Step 4: Relatório pós-aplicação.**
- [ ] **Step 5: Botão "Importar planilha" em `/app/pacientes`.**
- [ ] **Step 6: Validate + commit.**

### Task 11: Docs + feature doc

**Files:**
- Modify: `docs/data-model.md` — nova seção para `importacoes_pacientes` + `linhas_importacao`.
- Modify: `docs/security/permissions-matrix.md` — nova capacidade.
- Create: `docs/features/importacao-pacientes.md`.

- [ ] **Step 1: Atualizar docs.**
- [ ] **Step 2: Commit.**

---

## FASE D — Finalizar

### Task 12: SET NOT NULL em `fisioterapeuta_dono_id`

> Só rodar depois do backfill (importação em lote aplicada OU gestor corrigindo manualmente pacientes antigos).

**Files:**
- Create: `supabase/migrations/<timestamp>_dono_do_paciente_not_null.sql`.

**Interfaces:**
- Produces: coluna `fisioterapeuta_dono_id` NOT NULL.

- [ ] **Step 1: Precondição** — `select count(*) from pacientes where fisioterapeuta_dono_id is null` deve retornar 0.
- [ ] **Step 2: Migration** `alter table ... set not null;`.
- [ ] **Step 3: Regen types + typecheck.**
- [ ] **Step 4: Atualizar schema Zod** (campo passa de nullable pra obrigatório).
- [ ] **Step 5: Smoke** — insert sem dono falha.
- [ ] **Step 6: Commit.**

### Task 13: STATE + feature docs finais + validate

**Files:**
- Modify: `tasks/active/007-repasse-mensal.md` — marca como superada pela TASK 008.
- Create: `tasks/active/008-fechamento-dinamico-e-importacao.md`.
- Create: `docs/decisions/0013-fechamento-dinamico.md` (supera parcialmente ADR-0012).

- [ ] **Step 1: STATE 008 + marca 007 como superada.**
- [ ] **Step 2: ADR-0013.**
- [ ] **Step 3: `npm run validate` + `npm run check:agent-docs`.**
- [ ] **Step 4: Commit final.**

---

## Riscos

- **DROP das tabelas da TASK 007**: se já houver fechamento em uso real, perde-se. Verificado antes: smoke manual pendente → não há dados reais. Seguro.
- **Renomeação da coluna**: código em uso parcial pode quebrar. Mitigação: Task 1 inclui código + testes num único commit coordenado.
- **SET NOT NULL com pacientes sem dono**: migration falha. Mitigação: Task 12 valida antes.
- **CSV com 10.000+ linhas**: performance. Começar com loop; otimizar com `COPY` ou batch depois se necessário.

## Self-review

- Spec coverage: todos pontos cobertos (renomear, docs, fechamento dinâmico, importação).
- Step scan: steps com comando específico; nenhum "handle errors".
- Type consistency: nomes propagam entre tasks.
- Review Focus: 5 pontos mapeados.
- Proportion: plan tem ~350 linhas vs spec ~400 — tamanho razoável; SQL executável domina.
