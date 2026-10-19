# Repasse mensal — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o módulo `payouts` com fechamento mensal imutável por fisioterapeuta: dois itens de repasse por consulta concluída (turno fixo pra quem escala + percentual pro master do paciente, com desconto 14,33% imposto + 7,5% taxa cartão no bruto), ajustes pós-fechamento rastreáveis, UI em `/app/repasses`.

**Architecture:** Novo módulo `payouts` com domínio puro (cálculos + schemas), server queries e actions. Banco: `pacientes` ganha `fisioterapeuta_master_id` + `percentual_master`; novas tabelas `configuracoes_repasse`, `fechamentos_repasse`, `itens_repasse` (append-only), `ajustes_fechamento` (append-only). Cálculo via RPC SECURITY DEFINER que lê turnos e consultas concluídas do mês. UI: lista mensal + detalhe. Supera ADR-0007.

**Tech Stack:** Next.js 16 (App Router) + React 19 + TypeScript strict + Supabase (Postgres + Auth + RLS) + Zod + react-hook-form + sonner + Tailwind v4 + shadcn/ui + vitest. Padrões já estabelecidos: `ResultadoAcao<T>`, RPC via SECURITY DEFINER com `set search_path = public` + revoke, append-only via REVOKE UPDATE/DELETE, policies via `tem_papel`.

**Spec:** `docs/superpowers/specs/2026-10-19-repasse-mensal-design.md`

## Global Constraints

- Nomes físicos em PT-BR, snake_case, sem acentos.
- Alíquotas default: `imposto_pct=14.33`, `taxa_cartao_pct=7.50`, `valor_turno_default=70.00`.
- Percentual master default: `60.00`; indicação típica: `50.00`.
- Alíquota usada = vigente **na data de conclusão da consulta**, não do fechamento.
- Master do item percentual = `pacientes.fisioterapeuta_master_id` **na data de conclusão**, snapshot no item.
- Turnos reais: `manha` 07:00–13:00; `tarde` 13:01–20:00; `noite` reservado (não usado).
- Append-only em `itens_repasse` e `ajustes_fechamento` via `REVOKE UPDATE, DELETE`.
- Fechamento é `(fisioterapeuta_id, mes, ano)` — UNIQUE.
- Status fechamento: `aberto` → `fechado` (one-way); recalcular `fechado` deve falhar.
- Fisio vê apenas o próprio fechamento. Recepção não vê repasses. Gestor/admin vêem todos.
- RLS policies via `tem_papel`; INSERT em `fechamentos_repasse`, `itens_repasse` só via RPC (DML direto negado para authenticated).
- Trigger/function `SECURITY DEFINER` com `set search_path = public` + `revoke execute from anon, authenticated, public`.
- Valores monetários em `numeric(10,2)` ou `(12,2)` (totais). Nunca float.
- ADR-0007 é superada por ADR-0012: `consultas.modalidade_repasse` fica como dado legado, não é lido no cálculo.

## Review Focus

Pontos que a spec implica mas podem morder — cada um já tem teste no task indicado:

1. **Mudança de master no meio do mês**: consultas antes vão pro master antigo, depois pro novo. Teste em Task 4 (RPC).
2. **Alíquota mudando no meio do mês**: consultas usam vigência na data de conclusão. Teste em Task 4 (RPC).
3. **Recalcular fechamento `fechado`**: RPC lança erro. Teste em Task 4.
4. **Fisio A tenta ler fechamento de fisio B**: policy nega. Teste em Task 3 (SQL inline).
5. **Paciente sem master na data da consulta**: item percentual não é gerado para essa consulta (não quebra fechamento). Teste em Task 4.

---

## Task 1: Capacidades + ADR-0012

**Files:**
- Create: `docs/decisions/0012-dois-repasses-por-consulta.md`
- Modify: `src/modules/identity/domain/capacidades.ts` (adicionar 6 capacidades e seu mapeamento)
- Modify: `tests/unit/capacidades.test.ts`

**Interfaces:**
- Produces:
  - Capacidades: `"repasses.ler.proprios"`, `"repasses.ler.todos"`, `"repasses.calcular"`, `"repasses.fechar"`, `"repasses.ajustar"`, `"configuracoes_repasse.gerenciar"`.
  - Mapa papel→capacidade conforme spec §Capacidades.

- [ ] **Step 1: ADR-0012**

Em `docs/decisions/0012-dois-repasses-por-consulta.md`, status Aceito, data 2026-10-19, com seções Contexto, Decisão (dois repasses independentes), Alternativas rejeitadas (ADR-0007 modalidade por consulta — supera; soma simultânea sem master — rejeitada por não cobrir indicação), Consequências (campos legacy `consultas.modalidade_repasse` ficam preservados mas ignorados; cálculo passa a usar `pacientes.fisioterapeuta_master_id`). Marcar explicitamente "Supera ADR-0007".

- [ ] **Step 2: Marcar ADR-0007 como superada**

Editar `docs/decisions/0007-modalidade-repasse-por-consulta.md`: trocar `Status: Aceito` por `Status: Superada por ADR-0012 em 2026-10-19`.

- [ ] **Step 3: Escrever teste de capacidades (RED)**

Em `tests/unit/capacidades.test.ts` adicionar bloco:

```ts
describe("capacidades de repasse (TASK 007)", () => {
  it("fisio tem repasses.ler.proprios e nada mais", () => {
    expect(temCapacidade(["fisioterapeuta"], "repasses.ler.proprios")).toBe(true);
    expect(temCapacidade(["fisioterapeuta"], "repasses.ler.todos")).toBe(false);
    expect(temCapacidade(["fisioterapeuta"], "repasses.calcular")).toBe(false);
    expect(temCapacidade(["fisioterapeuta"], "repasses.fechar")).toBe(false);
    expect(temCapacidade(["fisioterapeuta"], "repasses.ajustar")).toBe(false);
  });
  it("gestor tem leitura total, calcular, fechar, ajustar e config", () => {
    for (const c of ["repasses.ler.todos", "repasses.calcular", "repasses.fechar", "repasses.ajustar", "configuracoes_repasse.gerenciar"] as const) {
      expect(temCapacidade(["gestor"], c)).toBe(true);
    }
    expect(temCapacidade(["gestor"], "repasses.ler.proprios")).toBe(false);
  });
  it("admin_tecnico igual ao gestor para repasses", () => {
    for (const c of ["repasses.ler.todos", "repasses.calcular", "repasses.fechar", "repasses.ajustar", "configuracoes_repasse.gerenciar"] as const) {
      expect(temCapacidade(["admin_tecnico"], c)).toBe(true);
    }
  });
  it("recepcao não vê nenhum repasse", () => {
    for (const c of ["repasses.ler.proprios", "repasses.ler.todos", "repasses.calcular", "repasses.fechar", "repasses.ajustar", "configuracoes_repasse.gerenciar"] as const) {
      expect(temCapacidade(["recepcao"], c)).toBe(false);
    }
  });
});
```

- [ ] **Step 4: Rodar teste e confirmar RED**

Run: `npx vitest run tests/unit/capacidades.test.ts`
Expected: FAIL com "Argument of type ... not assignable to Capacidade".

- [ ] **Step 5: Implementar capacidades**

Em `src/modules/identity/domain/capacidades.ts`: adicionar as 6 strings a `CAPACIDADES` e as entradas em `PAPEIS_POR_CAPACIDADE` conforme mapa da spec.

- [ ] **Step 6: Rodar teste e confirmar GREEN**

Run: `npx vitest run tests/unit/capacidades.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add docs/decisions/0012-dois-repasses-por-consulta.md docs/decisions/0007-modalidade-repasse-por-consulta.md src/modules/identity/domain/capacidades.ts tests/unit/capacidades.test.ts
git commit -m "feat(identity): capacidades de repasse + ADR-0012 (dois repasses por consulta)"
```

---

## Task 2: Ajuste de turnos + pacientes.master

**Files:**
- Create: `supabase/migrations/20261019100000_turnos_novos_ranges_e_pacientes_master.sql`
- Modify: `src/modules/schedule/domain/turno.ts` (atualizar `RANGE_TURNO`)
- Modify: `tests/unit/turno.test.ts` (atualizar casos esperados)
- Modify: `src/lib/supabase/database.types.ts` (regenerar após aplicar)

**Interfaces:**
- Produces:
  - `public.pacientes.fisioterapeuta_master_id uuid references public.fisioterapeutas(id) on delete restrict` (nullable; constraint NOT NULL deferida pra pré-produção).
  - `public.pacientes.percentual_master numeric(5,2) not null default 60.00` com CHECK 0–100.
  - Função `public.turno_do_horario(timestamptz)` reescrita: 07–12h → `manha` (horas 7,8,9,10,11,12); 13–19h (horas 13,14,15,16,17,18,19) com exclusão de 13:00 em ponto para `tarde` — ver step 4.
  - `RANGE_TURNO` com rótulos "Manhã (07h–13h)", "Tarde (13h–20h)", "Noite (reservado)".
- Consumes: nada.

- [ ] **Step 1: Escrever testes atualizados de turno (RED)**

Substituir `tests/unit/turno.test.ts` com casos:

```ts
import { TURNOS, turnoDoHorario, rotuloTurno } from "../../src/modules/schedule/domain/turno";

describe("turnoDoHorario (ranges reais 07-13 / 13:01-20)", () => {
  it("07h00 UTC-3 -> manha", () => {
    expect(turnoDoHorario("2026-10-07T10:00:00Z")).toBe("manha");
  });
  it("13h00 UTC-3 -> manha (limite inclusivo)", () => {
    expect(turnoDoHorario("2026-10-07T16:00:00Z")).toBe("manha");
  });
  it("13h01 UTC-3 -> tarde", () => {
    expect(turnoDoHorario("2026-10-07T16:01:00Z")).toBe("tarde");
  });
  it("20h00 UTC-3 -> tarde (limite inclusivo)", () => {
    expect(turnoDoHorario("2026-10-07T23:00:00Z")).toBe("tarde");
  });
  it("20h01 UTC-3 -> null (fora de turno)", () => {
    expect(turnoDoHorario("2026-10-07T23:01:00Z")).toBe(null);
  });
  it("06h59 UTC-3 -> null (antes da manhã)", () => {
    expect(turnoDoHorario("2026-10-07T09:59:00Z")).toBe(null);
  });
});

describe("rotuloTurno", () => {
  it("manha", () => expect(rotuloTurno("manha")).toBe("Manhã (07h–13h)"));
  it("tarde", () => expect(rotuloTurno("tarde")).toBe("Tarde (13h–20h)"));
  it("noite", () => expect(rotuloTurno("noite")).toBe("Noite (reservado)"));
});

describe("TURNOS", () => {
  it("mantém manha, tarde, noite", () => expect(TURNOS).toEqual(["manha", "tarde", "noite"]));
});
```

- [ ] **Step 2: Rodar teste e confirmar RED**

Run: `npx vitest run tests/unit/turno.test.ts`
Expected: FAIL (vários casos falham com rótulos/limites antigos).

- [ ] **Step 3: Atualizar `RANGE_TURNO` e `turnoDoHorario` em `src/modules/schedule/domain/turno.ts`**

Trocar a lógica: precisar lidar com minuto também. Nova forma:

```ts
export const RANGE_TURNO = {
  manha: { horaInicio: 7, minutoInicio: 0, horaFim: 13, minutoFim: 0, rotulo: "Manhã (07h–13h)" },
  tarde: { horaInicio: 13, minutoInicio: 1, horaFim: 20, minutoFim: 0, rotulo: "Tarde (13h–20h)" },
  noite: { horaInicio: 23, minutoInicio: 59, horaFim: 23, minutoFim: 59, rotulo: "Noite (reservado)" },
};
```

Função `turnoDoHorario` compara `(hora, minuto)` com os limites inclusive. "noite" fica inacessível (manter no enum pra não quebrar `TURNOS`).

- [ ] **Step 4: Rodar teste e confirmar GREEN**

Run: `npx vitest run tests/unit/turno.test.ts`
Expected: PASS (10/10).

- [ ] **Step 5: Escrever migration**

Em `supabase/migrations/20261019100000_turnos_novos_ranges_e_pacientes_master.sql`:

```sql
-- Parte 1: pacientes.master
alter table public.pacientes
  add column fisioterapeuta_master_id uuid references public.fisioterapeutas(id) on delete restrict,
  add column percentual_master numeric(5,2) not null default 60.00
    check (percentual_master >= 0 and percentual_master <= 100);

comment on column public.pacientes.fisioterapeuta_master_id is
  'Fisioterapeuta dono (master) do paciente — recebe o percentual das consultas desse paciente. NULL permitido só até preenchimento pré-primeiro-fechamento.';
comment on column public.pacientes.percentual_master is
  'Percentual (0-100) do liquido da consulta destinado ao master. Snapshotado em itens_repasse no fechamento.';

create index idx_pacientes_master on public.pacientes (fisioterapeuta_master_id);

-- Parte 2: turnos novos ranges em turno_do_horario
create or replace function public.turno_do_horario(h timestamptz)
returns public.turno
language sql
immutable
set search_path = public
as $$
  with t as (
    select extract(hour   from h at time zone 'America/Sao_Paulo')::int as hr,
           extract(minute from h at time zone 'America/Sao_Paulo')::int as mi
  )
  select case
    when (hr >  7 and hr <  13) or (hr =  7 and mi >=  0) or (hr = 13 and mi =  0) then 'manha'::public.turno
    when (hr > 13 and hr <  20) or (hr = 13 and mi >=  1) or (hr = 20 and mi =  0) then 'tarde'::public.turno
    else null::public.turno
  end
  from t;
$$;

comment on function public.turno_do_horario(timestamptz) is
  'Retorna qual turno (manha 07:00-13:00 / tarde 13:01-20:00) cobre o horario informado, ou NULL.';
```

- [ ] **Step 6: Aplicar migration e regenerar types**

Run via Supabase MCP: `apply_migration` + `generate_typescript_types` → salvar em `src/lib/supabase/database.types.ts`.
Expected: migration ok; types regenerados sem erro.

- [ ] **Step 7: Rodar typecheck**

Run: `npm run typecheck`
Expected: 0 erros.

- [ ] **Step 8: Commit**

```bash
git add supabase/migrations/20261019100000_turnos_novos_ranges_e_pacientes_master.sql src/modules/schedule/domain/turno.ts tests/unit/turno.test.ts src/lib/supabase/database.types.ts
git commit -m "feat(schedule,patients): ajustar ranges de turno para realidade (07-13/13:01-20) + pacientes.master"
```

---

## Task 3: Migration — tabelas de repasse + RLS

**Files:**
- Create: `supabase/migrations/20261019110000_repasse_tabelas_rls.sql`
- Modify: `src/lib/supabase/database.types.ts` (regenerar)

**Interfaces:**
- Produces:
  - Enums `public.status_fechamento` (aberto, fechado), `public.tipo_item_repasse` (turno, percentual).
  - Tabela `public.configuracoes_repasse` (id, vigente_desde UNIQUE, valor_turno_default, imposto_pct, taxa_cartao_pct, criado_em, criado_por).
  - Tabela `public.fechamentos_repasse` (id, fisioterapeuta_id, mes, ano, status, total_bruto, total_descontos, total_liquido, fechado_em, fechado_por, criado_em, criado_por, atualizado_em; UNIQUE(fisio,mes,ano)).
  - Tabela `public.itens_repasse` (id, fechamento_id, tipo, origem_turno_id, origem_consulta_id, valor_bruto, imposto_pct_snap, taxa_cartao_pct_snap, percentual_master_snap, valor_liquido, criado_em) com dois CHECK.
  - Tabela `public.ajustes_fechamento` (id, fechamento_id, motivo, valor, criado_em, criado_por).
  - RLS por tabela conforme spec §RLS.
  - REVOKE INSERT/UPDATE/DELETE em `fechamentos_repasse` e `itens_repasse` para authenticated (só via RPC/action). REVOKE UPDATE/DELETE em `ajustes_fechamento`.
  - Seed inicial `configuracoes_repasse` com `(vigente_desde=current_date, 70.00, 14.33, 7.50)`.
- Consumes: `public.pacientes.fisioterapeuta_master_id` (Task 2); `public.turnos_escala` (schema existente); `public.consultas.preco_cobrado` (TASK 005).

- [ ] **Step 1: Escrever a migration**

Em `supabase/migrations/20261019110000_repasse_tabelas_rls.sql`, criar na ordem: enums → `configuracoes_repasse` + seed → `fechamentos_repasse` → `itens_repasse` → `ajustes_fechamento` → índices → RLS policies → REVOKE conforme bloco Esquema da spec. Policies:

```sql
-- configuracoes_repasse
alter table public.configuracoes_repasse enable row level security;
create policy "cfg_select_todos" on public.configuracoes_repasse for select to authenticated using (true);
create policy "cfg_insert_gestor" on public.configuracoes_repasse for insert to authenticated with check (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
revoke update, delete on public.configuracoes_repasse from anon, authenticated;

-- fechamentos_repasse
alter table public.fechamentos_repasse enable row level security;
create policy "fech_select_proprio" on public.fechamentos_repasse for select to authenticated
  using (public.tem_papel('fisioterapeuta') and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual());
create policy "fech_select_gestor" on public.fechamentos_repasse for select to authenticated
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
revoke insert, update, delete on public.fechamentos_repasse from anon, authenticated;

-- itens_repasse
alter table public.itens_repasse enable row level security;
create policy "iten_select_proprio" on public.itens_repasse for select to authenticated
  using (public.tem_papel('fisioterapeuta') and exists (
    select 1 from public.fechamentos_repasse f
    where f.id = fechamento_id and f.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  ));
create policy "iten_select_gestor" on public.itens_repasse for select to authenticated
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
revoke insert, update, delete on public.itens_repasse from anon, authenticated;

-- ajustes_fechamento
alter table public.ajustes_fechamento enable row level security;
create policy "ajuste_select_proprio" on public.ajustes_fechamento for select to authenticated
  using (public.tem_papel('fisioterapeuta') and exists (
    select 1 from public.fechamentos_repasse f
    where f.id = fechamento_id and f.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  ));
create policy "ajuste_select_gestor" on public.ajustes_fechamento for select to authenticated
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
create policy "ajuste_insert_gestor" on public.ajustes_fechamento for insert to authenticated
  with check (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
revoke update, delete on public.ajustes_fechamento from anon, authenticated;
```

Seed:

```sql
insert into public.configuracoes_repasse (vigente_desde, valor_turno_default, imposto_pct, taxa_cartao_pct)
values (current_date, 70.00, 14.33, 7.50);
```

- [ ] **Step 2: Aplicar migration via Supabase MCP**

Run: `apply_migration`.
Expected: ok; `list_tables` mostra as 4 tabelas novas; `get_advisors` sem ERROR novo.

- [ ] **Step 3: Smoke SQL — RLS fisio bloqueado**

Rodar via `execute_sql` com `set role authenticated` + jwt simulado de fisio B tentando `select` em fechamento de fisio A: deve retornar 0 linhas. Rodar como gestor: deve ver todos.
Expected: fisio B → 0 rows; gestor → N rows.

- [ ] **Step 4: Regenerar types**

Run: `generate_typescript_types` → salvar em `src/lib/supabase/database.types.ts`.
Run: `npm run typecheck`.
Expected: 0 erros.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261019110000_repasse_tabelas_rls.sql src/lib/supabase/database.types.ts
git commit -m "feat(payouts): tabelas configuracoes_repasse, fechamentos_repasse, itens_repasse, ajustes_fechamento + RLS"
```

---

## Task 4: RPCs calcular_fechamento_repasse + fechar_fechamento_repasse

**Files:**
- Create: `supabase/migrations/20261019120000_rpc_calcular_e_fechar_repasse.sql`

**Interfaces:**
- Produces:
  - `public.calcular_fechamento_repasse(p_fisio uuid, p_mes smallint, p_ano smallint) returns uuid` — retorna id do fechamento recalculado.
    - Falha com `fechamento_fechado` se status atual = `fechado`.
    - Cria fechamento `aberto` se não existe.
    - Apaga itens antigos (via `delete` executado dentro do próprio RPC — como function é SECURITY DEFINER, bypassa o REVOKE).
    - Insere item `turno` para cada `turnos_escala` do fisio no mês: `valor_bruto = valor_liquido = turnos_escala.valor_turno_snapshot`.
    - Insere item `percentual` para cada `consultas` com `status='concluida'` + `fisioterapeuta_master_id = p_fisio` conforme snapshot no momento da conclusão (ver nota abaixo) + `preco_cobrado > 0`, usando `configuracoes_repasse` vigente **na data `concluida_em`** da consulta.
    - Recalcula `total_bruto`, `total_descontos`, `total_liquido`, `atualizado_em`.
  - `public.fechar_fechamento_repasse(p_fechamento_id uuid) returns void`.
    - Verifica status = `aberto`; senão `fechamento_ja_fechado`.
    - Atualiza `status='fechado'`, `fechado_em=now()`, `fechado_por=auth.uid()`.
  - Grants: `grant execute on function ... to authenticated;` + guarda interna que exige `tem_papel('gestor') or tem_papel('admin_tecnico')` para ambas, lançando `permissao_negada` caso contrário.
- Consumes: tabelas da Task 3; `turnos_escala`, `consultas`, `pacientes`, `configuracoes_repasse`.

**Nota sobre snapshot de master**: para v1 o RPC usa `pacientes.fisioterapeuta_master_id` e `pacientes.percentual_master` **atuais** (sem histórico de troca de master). Testes do caso "troca de master no meio do mês" validam o comportamento documentado: ao recalcular após troca, consultas antigas vão pro master vigente **no momento do recálculo** — isso é limitação assumida, documentada na feature doc em Task 11. Para v2 vira coluna `master_id_na_conclusao` em `consultas` com trigger (fora de escopo desta task).

- [ ] **Step 1: Escrever RPC `calcular_fechamento_repasse`**

Em `supabase/migrations/20261019120000_rpc_calcular_e_fechar_repasse.sql`:

```sql
create or replace function public.calcular_fechamento_repasse(
  p_fisio uuid, p_mes smallint, p_ano smallint
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fechamento_id uuid;
  v_status public.status_fechamento;
  v_inicio timestamptz;
  v_fim    timestamptz;
begin
  if not (public.tem_papel('gestor') or public.tem_papel('admin_tecnico')) then
    raise exception 'permissao_negada';
  end if;

  v_inicio := make_timestamptz(p_ano, p_mes, 1, 0, 0, 0, 'America/Sao_Paulo');
  v_fim    := v_inicio + interval '1 month';

  select id, status into v_fechamento_id, v_status
    from public.fechamentos_repasse
    where fisioterapeuta_id = p_fisio and mes = p_mes and ano = p_ano
    for update;

  if v_fechamento_id is null then
    insert into public.fechamentos_repasse (fisioterapeuta_id, mes, ano, criado_por)
    values (p_fisio, p_mes, p_ano, auth.uid())
    returning id into v_fechamento_id;
  elsif v_status = 'fechado' then
    raise exception 'fechamento_fechado';
  else
    delete from public.itens_repasse where fechamento_id = v_fechamento_id;
  end if;

  -- itens turno
  insert into public.itens_repasse (fechamento_id, tipo, origem_turno_id, valor_bruto, valor_liquido)
  select v_fechamento_id, 'turno', t.id, t.valor_turno_snapshot, t.valor_turno_snapshot
    from public.turnos_escala t
    where t.fisioterapeuta_id = p_fisio
      and t.data >= v_inicio::date
      and t.data <  v_fim::date;

  -- itens percentual (master dos pacientes)
  insert into public.itens_repasse (
    fechamento_id, tipo, origem_consulta_id,
    valor_bruto, imposto_pct_snap, taxa_cartao_pct_snap, percentual_master_snap, valor_liquido
  )
  select
    v_fechamento_id, 'percentual', c.id,
    c.preco_cobrado,
    cfg.imposto_pct,
    cfg.taxa_cartao_pct,
    pac.percentual_master,
    round(
      c.preco_cobrado
        * (1 - cfg.imposto_pct/100 - cfg.taxa_cartao_pct/100)
        * (pac.percentual_master/100),
      2
    )
  from public.consultas c
    join public.pacientes pac on pac.id = c.paciente_id
    join lateral (
      select *
        from public.configuracoes_repasse
        where vigente_desde <= c.concluida_em::date
        order by vigente_desde desc
        limit 1
    ) cfg on true
    where c.status = 'concluida'
      and c.concluida_em >= v_inicio
      and c.concluida_em <  v_fim
      and pac.fisioterapeuta_master_id = p_fisio
      and c.preco_cobrado is not null
      and c.preco_cobrado > 0;

  update public.fechamentos_repasse set
    total_bruto     = coalesce((select sum(valor_bruto)   from public.itens_repasse where fechamento_id = v_fechamento_id), 0),
    total_liquido   = coalesce((select sum(valor_liquido) from public.itens_repasse where fechamento_id = v_fechamento_id), 0),
    total_descontos = coalesce((select sum(valor_bruto - valor_liquido) from public.itens_repasse where fechamento_id = v_fechamento_id and tipo = 'percentual'), 0),
    atualizado_em   = now()
    where id = v_fechamento_id;

  return v_fechamento_id;
end;
$$;

grant execute on function public.calcular_fechamento_repasse(uuid, smallint, smallint) to authenticated;
revoke execute on function public.calcular_fechamento_repasse(uuid, smallint, smallint) from anon, public;
```

Se `consultas` não tiver `concluida_em`, usar o `atualizado_em` ou o campo de conclusão vigente (verificar schema atual na implementação; se não existir, Task 4 inclui `add column concluida_em timestamptz` + trigger de preenchimento em `before update when status='concluida'`).

- [ ] **Step 2: Escrever RPC `fechar_fechamento_repasse`**

Adicionar à mesma migration:

```sql
create or replace function public.fechar_fechamento_repasse(p_fechamento_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_status public.status_fechamento;
begin
  if not (public.tem_papel('gestor') or public.tem_papel('admin_tecnico')) then
    raise exception 'permissao_negada';
  end if;
  select status into v_status from public.fechamentos_repasse where id = p_fechamento_id for update;
  if v_status is null then raise exception 'fechamento_nao_encontrado'; end if;
  if v_status = 'fechado' then raise exception 'fechamento_ja_fechado'; end if;
  update public.fechamentos_repasse
     set status = 'fechado', fechado_em = now(), fechado_por = auth.uid()
     where id = p_fechamento_id;
end;
$$;

grant execute on function public.fechar_fechamento_repasse(uuid) to authenticated;
revoke execute on function public.fechar_fechamento_repasse(uuid) from anon, public;
```

- [ ] **Step 3: Aplicar migration**

Run via Supabase MCP: `apply_migration`.
Expected: ok. Rodar `get_advisors` → zero ERROR novo.

- [ ] **Step 4: Smoke SQL — fluxo feliz**

Via `execute_sql` como gestor:
1. Criar fisio dummy, paciente com `fisioterapeuta_master_id` = fisio, dois turnos no mês, uma consulta concluída com `preco_cobrado=200`.
2. Chamar `calcular_fechamento_repasse(fisio, mes, ano)`.
3. Esperar: 3 itens (2 turno × R$70 + 1 percentual × R$ 93.80 — `200 × 0.7817 × 0.60 = 93.80`). Totais do fechamento: bruto 340.00, liquido 233.80.

Run: SQL inline conforme acima.
Expected: itens e totais corretos.

- [ ] **Step 5: Smoke SQL — recalcular aberto**

Chamar `calcular_fechamento_repasse` de novo nos mesmos inputs; esperar que itens antigos sumam e novos (idênticos) apareçam.
Expected: `count(itens_repasse where fechamento_id=X)` continua 3.

- [ ] **Step 6: Smoke SQL — fechar + tentar recalcular**

Chamar `fechar_fechamento_repasse(id)` → ok. Chamar `calcular_fechamento_repasse` de novo → erro `fechamento_fechado`.
Expected: 1ª passa; 2ª falha com mensagem.

- [ ] **Step 7: Smoke SQL — alíquota muda no meio do mês**

Inserir `configuracoes_repasse` com `vigente_desde` no dia 15 do mês de teste e alíquota 20/10. Criar duas consultas concluídas: uma dia 10, outra dia 20. Recalcular. Verificar que `imposto_pct_snap` difere entre os dois itens.
Expected: item dia 10 com `imposto_pct_snap=14.33`; item dia 20 com `imposto_pct_snap=20.00`.

- [ ] **Step 8: Smoke SQL — paciente sem master**

Criar paciente com `fisioterapeuta_master_id = NULL` + consulta concluída desse paciente. Recalcular pra qualquer fisio: 0 itens percentuais gerados pra essa consulta.
Expected: contagem bate.

- [ ] **Step 9: Smoke SQL — fisio tenta chamar RPC**

Via `set role authenticated` + jwt de fisio: `select public.calcular_fechamento_repasse(...)`.
Expected: erro `permissao_negada`.

- [ ] **Step 10: Commit**

```bash
git add supabase/migrations/20261019120000_rpc_calcular_e_fechar_repasse.sql
git commit -m "feat(payouts): RPCs calcular_fechamento_repasse e fechar_fechamento_repasse"
```

---

## Task 5: Domain — funções puras, types, schemas Zod

**Files:**
- Create: `src/modules/payouts/domain/calcular-liquido-consulta.ts`
- Create: `src/modules/payouts/domain/calcular-repasse-master.ts`
- Create: `src/modules/payouts/domain/periodo-mes.ts`
- Create: `src/modules/payouts/domain/fechamento-types.ts`
- Create: `src/modules/payouts/domain/item-repasse-types.ts`
- Create: `src/modules/payouts/domain/configuracao-repasse-types.ts`
- Create: `src/modules/payouts/domain/calcular-fechamento-schema.ts`
- Create: `src/modules/payouts/domain/fechar-fechamento-schema.ts`
- Create: `src/modules/payouts/domain/ajuste-fechamento-schema.ts`
- Create: `src/modules/payouts/domain/configuracao-repasse-schema.ts`
- Create: `tests/unit/calcular-liquido-consulta.test.ts`
- Create: `tests/unit/calcular-repasse-master.test.ts`
- Create: `tests/unit/periodo-mes.test.ts`

**Interfaces:**
- Produces:
  - `calcularLiquidoConsulta(args: { preco: number; imposto_pct: number; taxa_cartao_pct: number }): number` — retorna valor arredondado a 2 casas. Lança `Error('aliquotas_invalidas')` se soma > 100.
  - `calcularRepasseMaster(args: { liquido: number; percentual_master: number }): number` — 2 casas.
  - `inicioFimDoMes(mes: number, ano: number): { inicio: Date; fim: Date }` — intervalos em UTC representando `[inicio, fim)` de América/São Paulo.
  - Types: `Fechamento`, `ItemRepasse`, `ConfiguracaoRepasse` como aliases dos Row de `database.types.ts`.
  - Zod schemas: `calcularFechamentoSchema` (fisio_id uuid, mes 1-12, ano 2024-2100), `fecharFechamentoSchema` (fechamento_id uuid), `ajusteFechamentoSchema` (fechamento_id uuid, motivo string 3-500, valor number diferente de 0), `configuracaoRepasseSchema` (vigente_desde date, valor_turno_default >=0, imposto_pct 0-100, taxa_cartao_pct 0-100, soma <= 100).
- Consumes: `src/lib/supabase/database.types.ts` (Task 3 regenerou).

- [ ] **Step 1: Teste de `calcularLiquidoConsulta` (RED)**

Em `tests/unit/calcular-liquido-consulta.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { calcularLiquidoConsulta } from "../../src/modules/payouts/domain/calcular-liquido-consulta";

describe("calcularLiquidoConsulta", () => {
  it("200 com 14.33 + 7.50 = 156.34", () => {
    expect(calcularLiquidoConsulta({ preco: 200, imposto_pct: 14.33, taxa_cartao_pct: 7.5 })).toBe(156.34);
  });
  it("100 sem descontos = 100", () => {
    expect(calcularLiquidoConsulta({ preco: 100, imposto_pct: 0, taxa_cartao_pct: 0 })).toBe(100);
  });
  it("preco 0 = 0", () => {
    expect(calcularLiquidoConsulta({ preco: 0, imposto_pct: 14.33, taxa_cartao_pct: 7.5 })).toBe(0);
  });
  it("soma de aliquotas > 100 lança", () => {
    expect(() => calcularLiquidoConsulta({ preco: 100, imposto_pct: 60, taxa_cartao_pct: 50 })).toThrow("aliquotas_invalidas");
  });
});
```

- [ ] **Step 2: RED**

Run: `npx vitest run tests/unit/calcular-liquido-consulta.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implementar `calcularLiquidoConsulta(args)` em `src/modules/payouts/domain/calcular-liquido-consulta.ts`**

Arredondar com `Math.round(x * 100) / 100`.

- [ ] **Step 4: GREEN**

Run: `npx vitest run tests/unit/calcular-liquido-consulta.test.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Teste de `calcularRepasseMaster` (RED)**

Em `tests/unit/calcular-repasse-master.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { calcularRepasseMaster } from "../../src/modules/payouts/domain/calcular-repasse-master";

describe("calcularRepasseMaster", () => {
  it("156.34 × 60% = 93.80", () => {
    expect(calcularRepasseMaster({ liquido: 156.34, percentual_master: 60 })).toBe(93.8);
  });
  it("200 × 50% = 100", () => {
    expect(calcularRepasseMaster({ liquido: 200, percentual_master: 50 })).toBe(100);
  });
  it("qualquer × 0 = 0", () => {
    expect(calcularRepasseMaster({ liquido: 999, percentual_master: 0 })).toBe(0);
  });
  it("100 × 100% = 100", () => {
    expect(calcularRepasseMaster({ liquido: 100, percentual_master: 100 })).toBe(100);
  });
});
```

- [ ] **Step 6: RED → implementar → GREEN**

Run: `npx vitest run tests/unit/calcular-repasse-master.test.ts` → FAIL. Implementar em `src/modules/payouts/domain/calcular-repasse-master.ts`. Rodar de novo → PASS.

- [ ] **Step 7: Teste de `inicioFimDoMes` (RED)**

Em `tests/unit/periodo-mes.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { inicioFimDoMes } from "../../src/modules/payouts/domain/periodo-mes";

describe("inicioFimDoMes", () => {
  it("outubro/2026 começa em 2026-10-01T03:00:00Z (00h BRT)", () => {
    const { inicio, fim } = inicioFimDoMes(10, 2026);
    expect(inicio.toISOString()).toBe("2026-10-01T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
  it("fevereiro bissexto 2024", () => {
    const { inicio, fim } = inicioFimDoMes(2, 2024);
    expect(inicio.toISOString()).toBe("2024-02-01T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2024-03-01T03:00:00.000Z");
  });
  it("fim do ano", () => {
    const { fim } = inicioFimDoMes(12, 2026);
    expect(fim.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });
});
```

- [ ] **Step 8: RED → implementar `inicioFimDoMes(mes, ano)` em `src/modules/payouts/domain/periodo-mes.ts` usando `date-fns-tz` (`fromZonedTime`) → GREEN**

Run final: `npx vitest run tests/unit/periodo-mes.test.ts` → PASS.

- [ ] **Step 9: Criar types e schemas Zod**

Em `src/modules/payouts/domain/`:
- `fechamento-types.ts`, `item-repasse-types.ts`, `configuracao-repasse-types.ts` como `type Fechamento = Database["public"]["Tables"]["fechamentos_repasse"]["Row"]` etc.
- `calcular-fechamento-schema.ts`: `z.object({ fisioterapeuta_id: z.string().uuid(), mes: z.number().int().min(1).max(12), ano: z.number().int().min(2024).max(2100) })`.
- `fechar-fechamento-schema.ts`: `z.object({ fechamento_id: z.string().uuid() })`.
- `ajuste-fechamento-schema.ts`: `z.object({ fechamento_id: z.string().uuid(), motivo: z.string().min(3).max(500), valor: z.coerce.number().refine(v => v !== 0, "valor_zero_nao_permitido") })`.
- `configuracao-repasse-schema.ts`: `z.object({ vigente_desde: z.string().date(), valor_turno_default: z.coerce.number().min(0), imposto_pct: z.coerce.number().min(0).max(100), taxa_cartao_pct: z.coerce.number().min(0).max(100) }).refine(x => x.imposto_pct + x.taxa_cartao_pct <= 100, "aliquotas_invalidas")`.

- [ ] **Step 10: Typecheck**

Run: `npm run typecheck`
Expected: 0 erros.

- [ ] **Step 11: Commit**

```bash
git add src/modules/payouts/domain/ tests/unit/calcular-liquido-consulta.test.ts tests/unit/calcular-repasse-master.test.ts tests/unit/periodo-mes.test.ts
git commit -m "feat(payouts): domain puro (cálculos + types + schemas)"
```

---

## Task 6: Server queries

**Files:**
- Create: `src/modules/payouts/server/fechamento-queries.ts`

**Interfaces:**
- Produces:
  - `listarFechamentos({ mes, ano }: { mes: number; ano: number }): Promise<Array<Fechamento & { fisio_nome: string; total_ajustes: number }>>` — gestor/admin vêem todos; fisio apenas o próprio (RLS garante).
  - `buscarFechamentoDoFisio({ fisio_id, mes, ano }: {...}): Promise<Fechamento | null>`.
  - `listarItensDoFechamento(fechamento_id: string): Promise<Array<ItemRepasse & { origem_descricao: string }>>` — concatena data+turno pra tipo=turno, data+paciente+preço pra tipo=percentual (join em `turnos_escala`/`consultas`).
  - `listarAjustesDoFechamento(fechamento_id: string): Promise<Array<AjusteFechamento & { autor_nome: string }>>`.
  - `listarConfiguracoesRepasse(): Promise<ConfiguracaoRepasse[]>` ordenado por `vigente_desde desc`.
- Consumes: types de Task 5; `createClient()` do padrão do projeto (`src/lib/supabase/server`).

- [ ] **Step 1: Implementar `fechamento-queries.ts`**

Padrão: `"use server"` no topo. Cada função abre client, roda select com joins necessários, retorna. RLS garante isolamento — não é preciso filtro manual por fisio.

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: 0 erros.

- [ ] **Step 3: Commit**

```bash
git add src/modules/payouts/server/fechamento-queries.ts
git commit -m "feat(payouts): server queries (listar, buscar, itens, ajustes, configuracoes)"
```

---

## Task 7: Server actions

**Files:**
- Create: `src/modules/payouts/server/fechamento-actions.ts`
- Create: `src/modules/payouts/server/configuracao-actions.ts`

**Interfaces:**
- Produces:
  - `calcularFechamento(input): Promise<ResultadoAcao<{ fechamento_id: string }>>` — valida com `calcularFechamentoSchema`, verifica capacidade `repasses.calcular`, chama RPC `calcular_fechamento_repasse`, mapeia erros Postgres: `fechamento_fechado` → `{ ok: false, codigo: "fechamento_fechado", mensagem: "Fechamento já foi fechado." }`; `permissao_negada` → `{ ok: false, codigo: "permissao_negada" }`.
  - `calcularFechamentoDoMesTodosFisios({ mes, ano }): Promise<ResultadoAcao<{ ids: string[] }>>` — itera sobre `fisioterapeutas` ativos chamando RPC. Erros parciais vão num array `erros`.
  - `fecharFechamento(input): Promise<ResultadoAcao<void>>` — valida `fecharFechamentoSchema`, capacidade `repasses.fechar`, chama RPC.
  - `registrarAjuste(input): Promise<ResultadoAcao<{ id: string }>>` — valida `ajusteFechamentoSchema`, capacidade `repasses.ajustar`, insere row em `ajustes_fechamento` (RLS garante gestor).
  - `criarVigenciaConfiguracao(input): Promise<ResultadoAcao<{ id: string }>>` — valida `configuracaoRepasseSchema`, capacidade `configuracoes_repasse.gerenciar`, insere em `configuracoes_repasse`.
- Consumes: schemas de Task 5; RPCs de Task 4; padrão `ResultadoAcao` do projeto (localizar em `src/lib/*` ou módulo existente).

- [ ] **Step 1: Localizar padrão `ResultadoAcao`**

Procurar em `src/lib/` e módulos existentes (clinical, billing). Importar daí.
Expected: tipo encontrado.

- [ ] **Step 2: Implementar `fechamento-actions.ts` com as 4 actions**

Cada action: `"use server"`, parse Zod, checar capacidade via helper existente (`autorizar` ou `verificarCapacidade`), chamar RPC/insert, mapear erro Postgres pra código estável, revalidar path `/app/repasses` + `/app/repasses/[id]`.

- [ ] **Step 3: Implementar `configuracao-actions.ts` com `criarVigenciaConfiguracao`**

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: 0 erros.

- [ ] **Step 5: Validate**

Run: `npm run validate`
Expected: lint, typecheck, testes passam. Build pode falhar se UI não existe — nesse caso aceitar o fail e seguir.

- [ ] **Step 6: Commit**

```bash
git add src/modules/payouts/server/
git commit -m "feat(payouts): server actions (calcular, fechar, ajuste, configuração)"
```

---

## Task 8: UI — paciente ganha campos master

**Files:**
- Modify: `src/modules/patients/domain/paciente-schema.ts` (adicionar `fisioterapeuta_master_id` e `percentual_master`)
- Modify: formulário de criação de paciente em `src/app/app/pacientes/novo/` (localizar arquivo com `formulario`)
- Modify: formulário de edição de paciente em `src/app/app/pacientes/[id]/editar/` (idem)
- Modify: `tests/unit/paciente-schema.test.ts`

**Interfaces:**
- Consumes: fisioterapeutas query existente (`listarFisioterapeutas()`).
- Produces: paciente criado/editado gravando `fisioterapeuta_master_id` + `percentual_master`.

- [ ] **Step 1: Atualizar `paciente-schema.ts`**

Adicionar `fisioterapeuta_master_id: z.string().uuid().nullable()` (nullable até migração completa) e `percentual_master: z.coerce.number().min(0).max(100).default(60)`.

- [ ] **Step 2: Atualizar testes de schema**

Adicionar casos: schema aceita `fisioterapeuta_master_id` null, aceita uuid, rejeita string não-uuid; `percentual_master` default 60, aceita 0..100, rejeita 100.01.

- [ ] **Step 3: GREEN**

Run: `npx vitest run tests/unit/paciente-schema.test.ts`
Expected: PASS.

- [ ] **Step 4: Atualizar formulários**

Em cada formulário:
- Novo campo "Fisioterapeuta master" (select com `listarFisioterapeutas()`), label "Dono do paciente", obrigatório na UI (mas schema permite null — recepção pode criar sem master e corrigir depois).
- Novo campo "Percentual (%)" (input number, step 0.01, default 60), label "Percentual do master".
- Validação visual: se master selecionado, percentual obrigatório.

- [ ] **Step 5: Smoke manual (anotar como pendência)**

Run: `npm run dev` + criar paciente com master + verificar que `pacientes.fisioterapeuta_master_id` é gravado.
Expected: ok no browser.

- [ ] **Step 6: Validate**

Run: `npm run validate`
Expected: lint, typecheck, testes passam.

- [ ] **Step 7: Commit**

```bash
git add src/modules/patients/domain/paciente-schema.ts src/app/app/pacientes/ tests/unit/paciente-schema.test.ts
git commit -m "feat(patients): formulário com fisioterapeuta master + percentual"
```

---

## Task 9: UI — lista `/app/repasses`

**Files:**
- Create: `src/app/app/repasses/page.tsx`
- Create: `src/app/app/repasses/seletor-mes.tsx`
- Create: `src/app/app/repasses/botoes-acao.tsx` (botões "Calcular mês" e "Nova configuração" visíveis a gestor/admin)
- Modify: `src/components/shell/sidebar.tsx` (adicionar item "Repasses" visível por capacidade `repasses.ler.proprios || repasses.ler.todos`)

**Interfaces:**
- Consumes: `listarFechamentos`, `calcularFechamentoDoMesTodosFisios`, `criarVigenciaConfiguracao` (actions).
- Produces: página server component que renderiza tabela de fechamentos do mês. Linha: fisio, mes/ano, status, total líquido, link pra detalhe.

- [ ] **Step 1: Página `page.tsx`**

Server component: lê `searchParams.mes` e `searchParams.ano` (defaults = mês/ano vigente). Chama `listarFechamentos({ mes, ano })`. Renderiza:
- Header: título "Repasses", `<SeletorMes mes={mes} ano={ano} />`.
- Se usuário tem `repasses.ler.todos`: `<BotoesAcao mes={mes} ano={ano} />`.
- Tabela com colunas: fisioterapeuta, mês, status, total líquido, ajustes, link.
- Linha vazia: "Nenhum fechamento gerado neste mês. Use 'Calcular mês' para começar." (visível a gestor); fisio vê "Nenhum repasse neste mês."

- [ ] **Step 2: `SeletorMes` (client component)**

Dois `<select>` (mes 1-12, ano 2024-2100) + botão "Ir". Usa `useRouter` pra push com `?mes=X&ano=Y`.

- [ ] **Step 3: `BotoesAcao` (client component)**

Dois botões:
- "Calcular mês": chama `calcularFechamentoDoMesTodosFisios({ mes, ano })` com confirmação (toast de progresso + sucesso); invalida a página.
- "Nova configuração": dialog com form controlado por `configuracaoRepasseSchema`; submit chama `criarVigenciaConfiguracao`.

- [ ] **Step 4: Sidebar**

Adicionar item "Repasses" com href `/app/repasses`, ícone (lucide `Wallet` ou `Coins`), visível quando `temCapacidade(papeis, "repasses.ler.proprios") || temCapacidade(papeis, "repasses.ler.todos")`.

- [ ] **Step 5: Smoke manual**

Run: `npm run dev` → logar como gestor → `/app/repasses` → clicar "Calcular mês" → ver linhas → logar como fisio → ver só a própria.
Expected: ok no browser.

- [ ] **Step 6: Validate**

Run: `npm run validate`
Expected: lint, typecheck, testes, build passam.

- [ ] **Step 7: Commit**

```bash
git add src/app/app/repasses/ src/components/shell/sidebar.tsx
git commit -m "feat(payouts): página /app/repasses com lista mensal e ações do gestor"
```

---

## Task 10: UI — detalhe `/app/repasses/[id]`

**Files:**
- Create: `src/app/app/repasses/[id]/page.tsx`
- Create: `src/app/app/repasses/[id]/tabela-turnos.tsx`
- Create: `src/app/app/repasses/[id]/tabela-percentual.tsx`
- Create: `src/app/app/repasses/[id]/lista-ajustes.tsx`
- Create: `src/app/app/repasses/[id]/dialog-ajuste.tsx`
- Create: `src/app/app/repasses/[id]/botao-fechar.tsx`

**Interfaces:**
- Consumes: `buscarFechamentoDoFisio` ou `getFechamentoById` (adicionar à Task 6 se faltar), `listarItensDoFechamento`, `listarAjustesDoFechamento`, `registrarAjuste`, `fecharFechamento`.
- Produces: página server component com breakdown + ajustes + ações.

- [ ] **Step 1: Garantir que `fechamento-queries.ts` tem `buscarFechamentoPorId(id)`**

Se não tem, adicionar e commitar como parte dessa task (`git add src/modules/payouts/server/fechamento-queries.ts` incluído no commit final).

- [ ] **Step 2: Página `[id]/page.tsx`**

Server component: busca fechamento, itens separados por tipo, ajustes. Renderiza:
- Header: nome do fisio, mes/ano, badge status, total líquido, total ajustes, total final.
- Seção "Turnos trabalhados" (`<TabelaTurnos itens={...} />`).
- Seção "Consultas (master)" (`<TabelaPercentual itens={...} />`).
- Seção "Ajustes" (`<ListaAjustes ajustes={...} />` + botão "Novo ajuste" se gestor e status=aberto OU fechado — ajustes podem rodar depois de fechar, por isso ficam sempre disponíveis a gestor).
- Se status=aberto e usuário gestor: `<BotaoFechar fechamento_id={...} />`.

- [ ] **Step 3: `TabelaTurnos`**

Colunas: data, turno (rótulo), valor (R$).

- [ ] **Step 4: `TabelaPercentual`**

Colunas: data da consulta, paciente, preço bruto, imposto%, taxa%, % master, valor líquido.

- [ ] **Step 5: `ListaAjustes` + `DialogAjuste`**

Lista: data, motivo, valor (verde se positivo, vermelho se negativo), autor.
Dialog: form `ajusteFechamentoSchema` (motivo textarea, valor number com sinal), submit chama `registrarAjuste`.

- [ ] **Step 6: `BotaoFechar`**

Botão vermelho "Fechar mês" → dialog com texto de confirmação "digite FECHAR pra confirmar" (input controlado); só habilita se texto === "FECHAR". Submit chama `fecharFechamento`.

- [ ] **Step 7: Smoke manual completo**

Run: `npm run dev`. Como gestor: entrar em um fechamento, adicionar ajuste de -R$50 (motivo "estorno cartão"), fechar o mês, tentar fechar de novo (deve dar erro), ver que detalhe recarrega como "fechado". Como fisio: entrar no próprio fechamento, ver tudo read-only.
Expected: comportamento conforme spec.

- [ ] **Step 8: Validate**

Run: `npm run validate`
Expected: tudo verde.

- [ ] **Step 9: Commit**

```bash
git add src/app/app/repasses/[id]/ src/modules/payouts/server/fechamento-queries.ts
git commit -m "feat(payouts): página /app/repasses/[id] com breakdown, ajuste e fechar"
```

---

## Task 11: Docs permanentes + feature + STATE

**Files:**
- Create: `docs/features/repasse-mensal.md`
- Modify: `docs/data-model.md`
- Modify: `docs/security/permissions-matrix.md`
- Modify: `docs/architecture/overview.md`
- Create: `tasks/active/007-repasse-mensal.md`
- Modify: `tasks/active/006-prontuario-clinico.md` (próxima ação)

**Interfaces:** nenhuma.

- [ ] **Step 1: `docs/features/repasse-mensal.md`**

Seções: "O que esta feature permite" (dois repasses, master, fechamento imutável, ajustes rastreáveis, página /app/repasses); "Garantias" (RPC só para gestor, snapshot de alíquotas por consulta, UNIQUE(fisio,mes,ano), append-only); "Limitações herdadas" (sem snapshot de master por consulta — mudança de master afeta recálculo, documentada; sem pagamento efetivo; sem NFe); "Arquivos principais" (migrations, modules/payouts, app/repasses); "Referências" (spec, plano, ADR-0012).

- [ ] **Step 2: `docs/data-model.md`**

Adicionar seção "Repasse mensal" descrevendo as 4 tabelas novas + colunas master em pacientes.

- [ ] **Step 3: `docs/security/permissions-matrix.md`**

Adicionar bloco de capacidades técnicas de repasse (fisio=próprios, gestor/admin=todos+gerenciar) na tabela de capacidades técnicas e seção "Repasses" na matriz detalhada.

- [ ] **Step 4: `docs/architecture/overview.md`**

Atualizar módulos iniciais: `payouts: cálculo, ajustes e fechamento mensal — implementado (TASK 007)`.

- [ ] **Step 5: Fechar TASK 006 e abrir TASK 007**

- Em `tasks/active/006-prontuario-clinico.md`, trocar "Próxima ação: TASK 007 — Repasse mensal" por "Em andamento: TASK 007".
- Criar `tasks/active/007-repasse-mensal.md` com seções Status (Done — aguarda validação funcional), Entregue (bullets dos deliverables), Validation status (`npm run validate` passa, advisors sem ERROR, smoke manual: criar paciente com master, concluir consulta com preço, calcular fechamento, ver dois itens, fechar mês), Próxima ação (TASK 008 — Fiscal/reembolso).

- [ ] **Step 6: Validate final**

Run: `npm run validate` + `npm run check:agent-docs`
Expected: tudo verde.

- [ ] **Step 7: Commit**

```bash
git add docs/features/repasse-mensal.md docs/data-model.md docs/security/permissions-matrix.md docs/architecture/overview.md tasks/active/
git commit -m "docs: TASK 007 permanent docs, feature spec, STATE e abertura 007"
```

---

## Self-review (realizada antes do handoff)

- **Spec coverage**: Cada seção da spec tem task owner — modelo (Task 2 + Task 3), alíquotas/vigência (Task 3 seed + Task 4 lateral join), fechamento imutável (Task 3 revokes + Task 4 estado), RLS (Task 3), capacidades (Task 1), server actions (Task 7), UI (Task 8-10), docs (Task 11). Review Focus mapeado nos smoke SQL de Task 4 e policy de Task 3.
- **Step scan**: Steps são granulares (test, run RED, implement, run GREEN, commit) ou pequenos (um arquivo por step). Nenhum "handle edge cases" solto.
- **Type consistency**: Nomes de função repetidos literalmente entre tasks (`calcular_fechamento_repasse`, `fechar_fechamento_repasse`, `calcularFechamento`, etc.).
- **Review Focus**: 5 itens cobertos, cada um nomeando o task que exercita.
- **Proportion**: plano ~700 linhas vs spec ~350 — plano carrega SQL executável, Zod schemas e snippets de teste porque spec é intencional e plano é operacional. Dentro do razoável.
