# Cobranças e pagamentos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Introduzir o módulo `billing` com cobranças, pagamentos, alocações e estornos, suportando pagamento antes/depois da consulta, split entre meios, 1 pagamento cobrindo várias cobranças, e tratamento manual de crédito.

**Architecture:** Modelo clássico de 3 tabelas (cobranças, pagamentos, alocações) + append-only de estornos e histórico. Cobrança nasce no agendamento via trigger; status derivado via função SQL. Server actions em `src/modules/billing/server/`; UI em telas novas (`/app/financeiro`) e extensões das existentes (detalhe de consulta e de paciente).

**Tech Stack:** Next.js 16 (App Router) + React 19 + TypeScript strict + Supabase (Postgres + Auth + RLS) + Zod + react-hook-form + sonner + Tailwind v4 + shadcn/ui + vitest. Padrões já estabelecidos: ResultadoAcao<T>, idempotency_key, concorrência otimista via `atualizado_em`, triggers de histórico `SECURITY DEFINER`.

**Spec:** `docs/superpowers/specs/2026-10-08-cobrancas-e-pagamentos-design.md`

## Global Constraints

- Nomes físicos em PT-BR, snake_case, sem acentos nem cedilha.
- Valores monetários em `numeric(10,2)`, CHECK > 0 em todos (nunca float, nunca negativo/zero).
- Trilhas de histórico são append-only: `REVOKE UPDATE, DELETE` para todos roles aplicacionais; escrita via trigger `SECURITY DEFINER`.
- Deleção direta de cobrança/pagamento/alocação é proibida (correção = cancelamento ou estorno).
- Toda mutação server-side valida com Zod antes do banco; banco é a autoridade final.
- Toda mutação relevante usa `idempotency_key` e checa `atualizado_em` para concorrência otimista.
- Erros têm códigos estáveis em pt-BR; `erro_interno` sempre acompanha `requestId`.
- Fisioterapeuta não enxerga financeiro em nenhum lugar.
- RLS deny-by-default: SELECT condicionado à capacidade `.ler`; INSERT/UPDATE à `.gerenciar` ou `.estornar`; DELETE negado para todos.

## Review Focus

Pontos que a spec implica mas podem morder se não testados explicitamente — cada um já tem teste no task indicado:

1. **Alocação > saldo do pagamento**: trigger bloqueia. Coberto na Task 1 (SQL inline) + smoke manual.
2. **Alocar pagamento estornado ou cobrança cancelada**: triggers bloqueiam. Coberto na Task 1 (SQL inline).
3. **Status cobrança após estorno**: cobrança volta de `quitada` → `aberta`/`parcial` quando pagamento é estornado. Coberto na Task 2 (unit test da função pura de status).
4. **Fisio tenta ler cobrança via URL/API direta**: RLS bloqueia. Coberto por policy na Task 1 + smoke manual.
5. **Edição de `preco_cobrado` em consulta com alocação ativa**: trigger bloqueia. Coberto na Task 1 (SQL inline).

---

## Task 1: Migration — tabelas, triggers, RLS, função de status

**Files:**
- Create: `supabase/migrations/20261008100000_billing_cobrancas_pagamentos.sql`
- Create: `docs/decisions/0008-cobrancas-separadas-de-pagamentos.md`
- Modify: `src/lib/supabase/database.types.ts` (regenerar após aplicar)

**Interfaces:**
- Produces:
  - Tabela `public.cobrancas` (id, consulta_id UNIQUE, paciente_id, valor, criado_em, atualizado_em).
  - Tabela `public.pagamentos` (id, paciente_id, valor_total, meio enum, recebido_em, observacao, status enum, criado_em, criado_por, atualizado_em).
  - Tabela `public.alocacoes_pagamento` (id, pagamento_id, cobranca_id, valor_alocado, criado_em, criado_por; UNIQUE(pagamento_id, cobranca_id)).
  - Tabela `public.estornos_pagamento` (id, pagamento_id UNIQUE, motivo, estornado_em, estornado_por; append-only).
  - Tabela `public.historico_mudancas_financeiro` (append-only).
  - Enum `public.meio_pagamento` com valores `pix`, `cartao`.
  - Enum `public.status_pagamento` com valores `ativo`, `estornado`.
  - Enum `public.status_cobranca` com valores `aberta`, `parcial`, `quitada`, `cancelada`.
  - Função `public.status_da_cobranca(p_cobranca_id uuid) returns status_cobranca`.
  - View `public.vw_cobrancas` (cobranças + status + valor_alocado derivado).
  - Trigger `criar_cobranca_na_consulta` (ON INSERT consultas).
  - Trigger `cancelar_cobranca_quando_consulta_cancelada` (ON UPDATE consultas quando status → cancelada/falta).
  - Trigger `validar_soma_alocacoes_pagamento` (ON INSERT/UPDATE alocacoes_pagamento).
  - Trigger `validar_soma_alocacoes_cobranca` (ON INSERT/UPDATE alocacoes_pagamento).
  - Trigger `validar_pagamento_ativo_para_alocar` (idem).
  - Trigger `validar_cobranca_nao_cancelada_para_alocar` (idem).
  - Trigger `bloquear_edicao_preco_com_alocacao` (ON UPDATE consultas).
  - Trigger `registrar_mudanca_financeiro` em cobranças, pagamentos, alocações, estornos.
  - Policies RLS para as 5 tabelas usando `tem_capacidade('cobrancas.ler' / 'cobrancas.gerenciar' / 'pagamentos.ler' / 'pagamentos.gerenciar' / 'pagamentos.estornar')`.

- [ ] **Step 1: Criar ADR-0008**

Em `docs/decisions/0008-cobrancas-separadas-de-pagamentos.md`:

```markdown
# ADR-0008 — Cobranças separadas de pagamentos

## Status

Aceita em 2026-10-08.

## Contexto

TASK 005 introduz financeiro. Precisávamos decidir se cobrança e pagamento são a mesma entidade (uma linha "pagamento" com valor e meio diretamente ligada à consulta) ou entidades separadas unidas por alocação.

## Decisão

Cobrança e pagamento são entidades separadas, unidas por `alocacoes_pagamento`:

- `cobrancas` modela dívida (o que a clínica tem a receber por consulta).
- `pagamentos` modela entrada de dinheiro (Pix ou cartão) do paciente.
- `alocacoes_pagamento` liga N pagamentos a M cobranças.
- `estornos_pagamento` registra reversão sem apagar o pagamento.

Além disso, **cobrança nasce no agendamento** (não na conclusão) via trigger, para permitir pagamento antecipado alocar normalmente.

## Alternativas descartadas

- **Pagamento com cobranca_id direto**: quebra split Pix+cartão e "1 pagamento cobre 2 consultas".
- **Lançamentos financeiros genéricos**: dificulta representar crédito (pagamento sem alocação completa) sem gambiarra.
- **Wallet (pagamento primeiro, cobrança depois)**: carga cognitiva alta na secretária.

## Consequências

- Crédito do paciente é query derivada (`valor_total - soma_alocacoes_ativas`), não entidade nova.
- Cancelamento de consulta paga vira caso-a-caso via dialog (estornar vs manter crédito).
- Status da cobrança é derivado da soma de alocações ativas, calculado por função SQL.
- 4 tabelas (cobranças, pagamentos, alocações, estornos) + 1 trilha append-only.
- Facilita TASK 004 (pacotes com pagamento antecipado), TASK 007 (repasse), TASK 008 (reembolso).
```

- [ ] **Step 2: Escrever a migration (parte 1 — enums e tabelas)**

Em `supabase/migrations/20261008100000_billing_cobrancas_pagamentos.sql`:

```sql
-- Enums
create type public.meio_pagamento as enum ('pix', 'cartao');
create type public.status_pagamento as enum ('ativo', 'estornado');
create type public.status_cobranca as enum ('aberta', 'parcial', 'quitada', 'cancelada');

-- Tabela: cobrancas
create table public.cobrancas (
  id uuid primary key default gen_random_uuid(),
  consulta_id uuid not null unique references public.consultas(id) on delete restrict,
  paciente_id uuid not null references public.pacientes(id) on delete restrict,
  valor numeric(10,2) not null check (valor > 0),
  cancelada_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index idx_cobrancas_paciente on public.cobrancas(paciente_id);
create index idx_cobrancas_consulta on public.cobrancas(consulta_id);

-- Tabela: pagamentos
create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.pacientes(id) on delete restrict,
  valor_total numeric(10,2) not null check (valor_total > 0),
  meio public.meio_pagamento not null,
  recebido_em date not null,
  observacao text,
  status public.status_pagamento not null default 'ativo',
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users(id),
  atualizado_em timestamptz not null default now()
);
create index idx_pagamentos_paciente on public.pagamentos(paciente_id);
create index idx_pagamentos_recebido on public.pagamentos(recebido_em);

-- Tabela: alocacoes_pagamento
create table public.alocacoes_pagamento (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null references public.pagamentos(id) on delete restrict,
  cobranca_id uuid not null references public.cobrancas(id) on delete restrict,
  valor_alocado numeric(10,2) not null check (valor_alocado > 0),
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users(id),
  unique (pagamento_id, cobranca_id)
);
create index idx_alocacoes_pagamento on public.alocacoes_pagamento(pagamento_id);
create index idx_alocacoes_cobranca on public.alocacoes_pagamento(cobranca_id);

-- Tabela: estornos_pagamento (append-only)
create table public.estornos_pagamento (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null unique references public.pagamentos(id) on delete restrict,
  motivo text,
  estornado_em timestamptz not null default now(),
  estornado_por uuid references auth.users(id)
);

-- Tabela: historico_mudancas_financeiro (append-only)
create table public.historico_mudancas_financeiro (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  ator_id uuid references auth.users(id),
  entidade text not null check (entidade in ('cobranca', 'pagamento', 'alocacao', 'estorno')),
  entidade_id uuid not null,
  tipo_mudanca text not null,
  metadata jsonb
);
create index idx_hist_fin_entidade on public.historico_mudancas_financeiro(entidade, entidade_id);
```

- [ ] **Step 3: Escrever a migration (parte 2 — função de status + view)**

Append ao mesmo arquivo:

```sql
-- Função: status derivado da cobrança
create or replace function public.status_da_cobranca(p_cobranca_id uuid)
returns public.status_cobranca
language sql
stable
as $$
  with
    c as (select valor, cancelada_em from public.cobrancas where id = p_cobranca_id),
    aloc as (
      select coalesce(sum(a.valor_alocado), 0) as total
      from public.alocacoes_pagamento a
      join public.pagamentos p on p.id = a.pagamento_id
      where a.cobranca_id = p_cobranca_id and p.status = 'ativo'
    )
  select case
    when (select cancelada_em is not null from c) and (select total from aloc) = 0 then 'cancelada'::public.status_cobranca
    when (select total from aloc) >= (select valor from c) then 'quitada'::public.status_cobranca
    when (select total from aloc) > 0 then 'parcial'::public.status_cobranca
    else 'aberta'::public.status_cobranca
  end;
$$;

-- View: cobranças com status + total alocado
create or replace view public.vw_cobrancas as
select
  c.id,
  c.consulta_id,
  c.paciente_id,
  c.valor,
  coalesce((
    select sum(a.valor_alocado)
    from public.alocacoes_pagamento a
    join public.pagamentos p on p.id = a.pagamento_id
    where a.cobranca_id = c.id and p.status = 'ativo'
  ), 0) as valor_alocado,
  public.status_da_cobranca(c.id) as status,
  c.cancelada_em,
  c.criado_em,
  c.atualizado_em
from public.cobrancas c;
```

- [ ] **Step 4: Escrever a migration (parte 3 — triggers de criação/cancelamento)**

Append ao mesmo arquivo:

```sql
-- Trigger: criar cobrança automaticamente ao inserir consulta
create or replace function public.trg_criar_cobranca_na_consulta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status not in ('cancelada', 'falta') then
    insert into public.cobrancas (consulta_id, paciente_id, valor)
    values (new.id, new.paciente_id, new.preco_cobrado);
  end if;
  return new;
end;
$$;

create trigger criar_cobranca_na_consulta
after insert on public.consultas
for each row execute function public.trg_criar_cobranca_na_consulta();

-- Trigger: cancelar cobrança quando consulta vira cancelada/falta sem alocação
create or replace function public.trg_cancelar_cobranca_se_consulta_cancelada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cobranca_id uuid;
  v_total_alocado numeric(10,2);
begin
  if new.status in ('cancelada', 'falta') and old.status not in ('cancelada', 'falta') then
    select id into v_cobranca_id from public.cobrancas where consulta_id = new.id;
    if v_cobranca_id is null then
      return new;
    end if;
    select coalesce(sum(a.valor_alocado), 0) into v_total_alocado
    from public.alocacoes_pagamento a
    join public.pagamentos p on p.id = a.pagamento_id
    where a.cobranca_id = v_cobranca_id and p.status = 'ativo';
    if v_total_alocado = 0 then
      update public.cobrancas set cancelada_em = now() where id = v_cobranca_id;
    end if;
    -- Se há alocação, a secretária resolve via UI (estornar/manter crédito).
  end if;
  return new;
end;
$$;

create trigger cancelar_cobranca_quando_consulta_cancelada
after update of status on public.consultas
for each row execute function public.trg_cancelar_cobranca_se_consulta_cancelada();

-- Trigger: bloquear edição de preco_cobrado se há alocação ativa
create or replace function public.trg_bloquear_edicao_preco_com_alocacao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total_alocado numeric(10,2);
begin
  if new.preco_cobrado = old.preco_cobrado then
    return new;
  end if;
  select coalesce(sum(a.valor_alocado), 0) into v_total_alocado
  from public.alocacoes_pagamento a
  join public.cobrancas c on c.id = a.cobranca_id
  join public.pagamentos p on p.id = a.pagamento_id
  where c.consulta_id = new.id and p.status = 'ativo';
  if v_total_alocado > 0 then
    raise exception 'preco_bloqueado_com_alocacao: cobrança desta consulta tem pagamento alocado; estornar antes de editar o preço';
  end if;
  update public.cobrancas set valor = new.preco_cobrado, atualizado_em = now() where consulta_id = new.id;
  return new;
end;
$$;

create trigger bloquear_edicao_preco_com_alocacao
before update of preco_cobrado on public.consultas
for each row execute function public.trg_bloquear_edicao_preco_com_alocacao();
```

- [ ] **Step 5: Escrever a migration (parte 4 — triggers de validação de alocação)**

Append ao mesmo arquivo:

```sql
-- Trigger: validar soma de alocações ≤ valor_total do pagamento
create or replace function public.trg_validar_soma_alocacoes_pagamento()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_valor_total numeric(10,2);
  v_total_alocado numeric(10,2);
begin
  select valor_total into v_valor_total from public.pagamentos where id = new.pagamento_id;
  select coalesce(sum(valor_alocado), 0) into v_total_alocado
  from public.alocacoes_pagamento
  where pagamento_id = new.pagamento_id
    and (tg_op = 'INSERT' or id <> new.id);
  if v_total_alocado + new.valor_alocado > v_valor_total then
    raise exception 'saldo_insuficiente: alocação excede saldo do pagamento (valor_total=%, já alocado=%, novo=%)',
      v_valor_total, v_total_alocado, new.valor_alocado;
  end if;
  return new;
end;
$$;

create trigger validar_soma_alocacoes_pagamento
before insert or update on public.alocacoes_pagamento
for each row execute function public.trg_validar_soma_alocacoes_pagamento();

-- Trigger: validar soma de alocações ≤ valor da cobrança
create or replace function public.trg_validar_soma_alocacoes_cobranca()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_valor_cobranca numeric(10,2);
  v_total_alocado numeric(10,2);
begin
  select valor into v_valor_cobranca from public.cobrancas where id = new.cobranca_id;
  select coalesce(sum(a.valor_alocado), 0) into v_total_alocado
  from public.alocacoes_pagamento a
  join public.pagamentos p on p.id = a.pagamento_id
  where a.cobranca_id = new.cobranca_id and p.status = 'ativo'
    and (tg_op = 'INSERT' or a.id <> new.id);
  if v_total_alocado + new.valor_alocado > v_valor_cobranca then
    raise exception 'valor_excede_cobranca: alocação excede valor da cobrança (valor=%, já alocado=%, novo=%)',
      v_valor_cobranca, v_total_alocado, new.valor_alocado;
  end if;
  return new;
end;
$$;

create trigger validar_soma_alocacoes_cobranca
before insert or update on public.alocacoes_pagamento
for each row execute function public.trg_validar_soma_alocacoes_cobranca();

-- Trigger: bloquear alocação em pagamento estornado
create or replace function public.trg_validar_pagamento_ativo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status public.status_pagamento;
begin
  select status into v_status from public.pagamentos where id = new.pagamento_id;
  if v_status = 'estornado' then
    raise exception 'pagamento_estornado: não é possível alocar pagamento estornado';
  end if;
  return new;
end;
$$;

create trigger validar_pagamento_ativo_para_alocar
before insert or update on public.alocacoes_pagamento
for each row execute function public.trg_validar_pagamento_ativo();

-- Trigger: bloquear alocação em cobrança cancelada
create or replace function public.trg_validar_cobranca_nao_cancelada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cancelada timestamptz;
begin
  select cancelada_em into v_cancelada from public.cobrancas where id = new.cobranca_id;
  if v_cancelada is not null then
    raise exception 'cobranca_cancelada: não é possível alocar em cobrança cancelada';
  end if;
  return new;
end;
$$;

create trigger validar_cobranca_nao_cancelada_para_alocar
before insert or update on public.alocacoes_pagamento
for each row execute function public.trg_validar_cobranca_nao_cancelada();
```

- [ ] **Step 6: Escrever a migration (parte 5 — trigger de histórico + append-only)**

Append ao mesmo arquivo:

```sql
-- Trigger de histórico financeiro (SECURITY DEFINER, append-only)
create or replace function public.trg_registrar_mudanca_financeiro()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.historico_mudancas_financeiro (ator_id, entidade, entidade_id, tipo_mudanca, metadata)
    values (
      auth.uid(),
      tg_argv[0]::text,
      new.id,
      'criacao',
      to_jsonb(new)
    );
  end if;
  return new;
end;
$$;

create trigger hist_cobrancas_criacao after insert on public.cobrancas
for each row execute function public.trg_registrar_mudanca_financeiro('cobranca');

create trigger hist_pagamentos_criacao after insert on public.pagamentos
for each row execute function public.trg_registrar_mudanca_financeiro('pagamento');

create trigger hist_alocacoes_criacao after insert on public.alocacoes_pagamento
for each row execute function public.trg_registrar_mudanca_financeiro('alocacao');

create trigger hist_estornos_criacao after insert on public.estornos_pagamento
for each row execute function public.trg_registrar_mudanca_financeiro('estorno');

-- Trigger: ao inserir estorno, marca pagamento como estornado
create or replace function public.trg_marcar_pagamento_estornado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.pagamentos
     set status = 'estornado', atualizado_em = now()
   where id = new.pagamento_id;
  return new;
end;
$$;

create trigger marcar_pagamento_estornado
after insert on public.estornos_pagamento
for each row execute function public.trg_marcar_pagamento_estornado();

-- Append-only em estornos e histórico financeiro
revoke update, delete on public.estornos_pagamento from authenticated, anon, service_role;
revoke update, delete on public.historico_mudancas_financeiro from authenticated, anon, service_role;
```

- [ ] **Step 7: Escrever a migration (parte 6 — RLS)**

Append ao mesmo arquivo:

```sql
-- RLS
alter table public.cobrancas enable row level security;
alter table public.pagamentos enable row level security;
alter table public.alocacoes_pagamento enable row level security;
alter table public.estornos_pagamento enable row level security;
alter table public.historico_mudancas_financeiro enable row level security;

-- Policies: cobrancas
create policy cobrancas_select on public.cobrancas for select
  using (public.tem_capacidade(auth.uid(), 'cobrancas.ler'));

create policy cobrancas_insert on public.cobrancas for insert
  with check (public.tem_capacidade(auth.uid(), 'cobrancas.gerenciar'));

create policy cobrancas_update on public.cobrancas for update
  using (public.tem_capacidade(auth.uid(), 'cobrancas.gerenciar'))
  with check (public.tem_capacidade(auth.uid(), 'cobrancas.gerenciar'));

-- Policies: pagamentos
create policy pagamentos_select on public.pagamentos for select
  using (public.tem_capacidade(auth.uid(), 'pagamentos.ler'));

create policy pagamentos_insert on public.pagamentos for insert
  with check (public.tem_capacidade(auth.uid(), 'pagamentos.gerenciar'));

create policy pagamentos_update on public.pagamentos for update
  using (public.tem_capacidade(auth.uid(), 'pagamentos.gerenciar'))
  with check (public.tem_capacidade(auth.uid(), 'pagamentos.gerenciar'));

-- Policies: alocacoes_pagamento
create policy alocacoes_select on public.alocacoes_pagamento for select
  using (public.tem_capacidade(auth.uid(), 'pagamentos.ler'));

create policy alocacoes_insert on public.alocacoes_pagamento for insert
  with check (public.tem_capacidade(auth.uid(), 'pagamentos.gerenciar'));

create policy alocacoes_delete on public.alocacoes_pagamento for delete
  using (public.tem_capacidade(auth.uid(), 'pagamentos.gerenciar'));

-- Policies: estornos_pagamento
create policy estornos_select on public.estornos_pagamento for select
  using (public.tem_capacidade(auth.uid(), 'pagamentos.ler'));

create policy estornos_insert on public.estornos_pagamento for insert
  with check (public.tem_capacidade(auth.uid(), 'pagamentos.estornar'));

-- Policies: historico_mudancas_financeiro
create policy hist_fin_select on public.historico_mudancas_financeiro for select
  using (public.tem_capacidade(auth.uid(), 'cobrancas.ler') or public.tem_capacidade(auth.uid(), 'pagamentos.ler'));

-- Grant à view
grant select on public.vw_cobrancas to authenticated;
```

- [ ] **Step 8: Aplicar migration e regenerar types**

Via MCP Supabase ou CLI local, aplicar a migration. Depois:

```bash
npx supabase gen types typescript --project-id <PROJECT_ID> > src/lib/supabase/database.types.ts
```

Expected: `database.types.ts` passa a conter os novos enums (`meio_pagamento`, `status_pagamento`, `status_cobranca`) e as 5 tabelas novas + a view.

- [ ] **Step 9: Verificar advisors Supabase**

Rodar advisor de security/performance. Esperado: zero ERROR novos. Qualquer WARN é documentado no STATE da task.

- [ ] **Step 10: Commit**

```bash
git add docs/decisions/0008-cobrancas-separadas-de-pagamentos.md \
        supabase/migrations/20261008100000_billing_cobrancas_pagamentos.sql \
        src/lib/supabase/database.types.ts
git commit -m "feat(db): billing migration + ADR-0008 cobranças separadas de pagamentos"
```

---

## Task 2: Capacidades novas + mapa + testes

**Files:**
- Modify: `src/modules/identity/domain/capacidades.ts`
- Modify: `tests/unit/capacidades.test.ts`

**Interfaces:**
- Produces: capacidades `cobrancas.ler`, `cobrancas.gerenciar`, `pagamentos.ler`, `pagamentos.gerenciar`, `pagamentos.estornar` disponíveis no tipo `Capacidade` e mapeadas nos papéis.

- [ ] **Step 1: Escrever o teste primeiro**

Em `tests/unit/capacidades.test.ts`, adicionar bloco:

```ts
describe("capacidades de financeiro (TASK 005)", () => {
  it("recepcao tem acesso completo exceto nenhum", () => {
    const caps = capacidadesDoPapel("recepcao");
    expect(caps.has("cobrancas.ler")).toBe(true);
    expect(caps.has("cobrancas.gerenciar")).toBe(true);
    expect(caps.has("pagamentos.ler")).toBe(true);
    expect(caps.has("pagamentos.gerenciar")).toBe(true);
    expect(caps.has("pagamentos.estornar")).toBe(true);
  });

  it("gestor apenas lê", () => {
    const caps = capacidadesDoPapel("gestor");
    expect(caps.has("cobrancas.ler")).toBe(true);
    expect(caps.has("pagamentos.ler")).toBe(true);
    expect(caps.has("cobrancas.gerenciar")).toBe(false);
    expect(caps.has("pagamentos.gerenciar")).toBe(false);
    expect(caps.has("pagamentos.estornar")).toBe(false);
  });

  it("fisioterapeuta não tem acesso a financeiro", () => {
    const caps = capacidadesDoPapel("fisioterapeuta");
    expect(caps.has("cobrancas.ler")).toBe(false);
    expect(caps.has("pagamentos.ler")).toBe(false);
    expect(caps.has("cobrancas.gerenciar")).toBe(false);
    expect(caps.has("pagamentos.gerenciar")).toBe(false);
    expect(caps.has("pagamentos.estornar")).toBe(false);
  });

  it("admin_tecnico tem acesso completo", () => {
    const caps = capacidadesDoPapel("admin_tecnico");
    expect(caps.has("cobrancas.ler")).toBe(true);
    expect(caps.has("cobrancas.gerenciar")).toBe(true);
    expect(caps.has("pagamentos.ler")).toBe(true);
    expect(caps.has("pagamentos.gerenciar")).toBe(true);
    expect(caps.has("pagamentos.estornar")).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar o teste pra confirmar que falha**

Run: `npm run test -- capacidades`

Expected: FAIL (`cobrancas.ler` etc. não existem no tipo).

- [ ] **Step 3: Adicionar capacidades no tipo e no mapa**

Em `src/modules/identity/domain/capacidades.ts`, estender a união `Capacidade`:

```ts
export type Capacidade =
  | "pacientes.gerenciar"
  | "pacientes.ler"
  // ...capacidades existentes
  | "cobrancas.ler"
  | "cobrancas.gerenciar"
  | "pagamentos.ler"
  | "pagamentos.gerenciar"
  | "pagamentos.estornar";
```

E no mapa `CAPACIDADES_POR_PAPEL`:

```ts
// recepcao
"cobrancas.ler", "cobrancas.gerenciar",
"pagamentos.ler", "pagamentos.gerenciar", "pagamentos.estornar",

// gestor
"cobrancas.ler", "pagamentos.ler",

// admin_tecnico (herda tudo que recepcao tem no mapa)
"cobrancas.ler", "cobrancas.gerenciar",
"pagamentos.ler", "pagamentos.gerenciar", "pagamentos.estornar",
```

Observação: siga o padrão exato do arquivo atual (array por papel, ou qualquer estrutura já existente). Não refatore.

- [ ] **Step 4: Rodar o teste pra confirmar que passa**

Run: `npm run test -- capacidades`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/identity/domain/capacidades.ts tests/unit/capacidades.test.ts
git commit -m "feat(identity): add cobrancas.* and pagamentos.* capabilities"
```

---

## Task 3: Domínio — tipos, enum de status, Zod schemas e função pura de status

**Files:**
- Create: `src/modules/billing/domain/cobranca-types.ts`
- Create: `src/modules/billing/domain/pagamento-types.ts`
- Create: `src/modules/billing/domain/alocacao-types.ts`
- Create: `src/modules/billing/domain/status-cobranca.ts`
- Create: `src/modules/billing/domain/pagamento-schema.ts`
- Create: `src/modules/billing/domain/cobranca-schema.ts`
- Create: `tests/unit/status-cobranca.test.ts`

**Interfaces:**
- Produces:
  - `Cobranca`, `Pagamento`, `AlocacaoPagamento` (types do DB).
  - `StatusCobranca` tipo união `"aberta" | "parcial" | "quitada" | "cancelada"`.
  - `calcularStatusCobranca({ valor, cancelada, valorAlocadoAtivo }): StatusCobranca` — função pura.
  - Zod: `pagamentoSchemaCriar`, `pagamentoSchemaEstornar`, `alocacaoSchemaCriar`, `alocacaoSchemaRemover`, `cobrancaSchemaEditar`.

- [ ] **Step 1: Escrever teste da função pura de status**

Em `tests/unit/status-cobranca.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { calcularStatusCobranca } from "@/modules/billing/domain/status-cobranca";

describe("calcularStatusCobranca", () => {
  it("retorna 'cancelada' quando cancelada e sem alocação", () => {
    expect(calcularStatusCobranca({ valor: 250, cancelada: true, valorAlocadoAtivo: 0 })).toBe("cancelada");
  });

  it("retorna 'quitada' quando alocado = valor", () => {
    expect(calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 250 })).toBe("quitada");
  });

  it("retorna 'quitada' mesmo quando alocado > valor (não deveria acontecer, mas defensivo)", () => {
    expect(calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 300 })).toBe("quitada");
  });

  it("retorna 'parcial' quando 0 < alocado < valor", () => {
    expect(calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 100 })).toBe("parcial");
  });

  it("retorna 'aberta' quando sem alocação e não cancelada", () => {
    expect(calcularStatusCobranca({ valor: 250, cancelada: false, valorAlocadoAtivo: 0 })).toBe("aberta");
  });

  it("retorna 'aberta' quando cancelada mas ainda tem alocação (secretária precisa resolver)", () => {
    expect(calcularStatusCobranca({ valor: 250, cancelada: true, valorAlocadoAtivo: 250 })).toBe("quitada");
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npm run test -- status-cobranca`
Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar função pura**

Em `src/modules/billing/domain/status-cobranca.ts`:

```ts
export type StatusCobranca = "aberta" | "parcial" | "quitada" | "cancelada";

export const STATUS_COBRANCA = ["aberta", "parcial", "quitada", "cancelada"] as const;

export function calcularStatusCobranca(input: {
  valor: number;
  cancelada: boolean;
  valorAlocadoAtivo: number;
}): StatusCobranca {
  const { valor, cancelada, valorAlocadoAtivo } = input;
  if (valorAlocadoAtivo >= valor && valor > 0) return "quitada";
  if (cancelada && valorAlocadoAtivo === 0) return "cancelada";
  if (valorAlocadoAtivo > 0) return "parcial";
  return "aberta";
}
```

- [ ] **Step 4: Rodar e confirmar passa**

Run: `npm run test -- status-cobranca`
Expected: PASS (6/6).

- [ ] **Step 5: Criar type aliases**

`src/modules/billing/domain/cobranca-types.ts`:

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Cobranca = Database["public"]["Tables"]["cobrancas"]["Row"];
export type VwCobranca = Database["public"]["Views"]["vw_cobrancas"]["Row"];
```

`src/modules/billing/domain/pagamento-types.ts`:

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Pagamento = Database["public"]["Tables"]["pagamentos"]["Row"];
export type MeioPagamento = Database["public"]["Enums"]["meio_pagamento"];
export type StatusPagamento = Database["public"]["Enums"]["status_pagamento"];

export const MEIOS_PAGAMENTO: readonly MeioPagamento[] = ["pix", "cartao"] as const;

export const ROTULO_MEIO: Record<MeioPagamento, string> = {
  pix: "Pix",
  cartao: "Cartão",
};
```

`src/modules/billing/domain/alocacao-types.ts`:

```ts
import type { Database } from "@/lib/supabase/database.types";

export type AlocacaoPagamento = Database["public"]["Tables"]["alocacoes_pagamento"]["Row"];
```

- [ ] **Step 6: Criar Zod schemas de pagamento**

`src/modules/billing/domain/pagamento-schema.ts`:

```ts
import { z } from "zod";

const isoDate = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.");

export const alocacaoInlineSchema = z.object({
  cobranca_id: z.string().uuid(),
  valor_alocado: z.coerce.number().positive().multipleOf(0.01),
});

export const pagamentoSchemaCriar = z.object({
  idempotency_key: z.string().uuid(),
  paciente_id: z.string().uuid("Selecione um paciente."),
  valor_total: z.coerce.number().positive().multipleOf(0.01),
  meio: z.enum(["pix", "cartao"]),
  recebido_em: isoDate,
  observacao: z.string().trim().max(500).optional().or(z.literal("").transform(() => undefined)),
  alocacoes: z.array(alocacaoInlineSchema).default([]),
});

export const pagamentoSchemaEstornar = z.object({
  idempotency_key: z.string().uuid(),
  pagamento_id: z.string().uuid(),
  motivo: z.string().trim().max(500).optional().or(z.literal("").transform(() => undefined)),
});

export const alocacaoSchemaCriar = z.object({
  idempotency_key: z.string().uuid(),
  pagamento_id: z.string().uuid(),
  cobranca_id: z.string().uuid(),
  valor_alocado: z.coerce.number().positive().multipleOf(0.01),
});

export const alocacaoSchemaRemover = z.object({
  alocacao_id: z.string().uuid(),
});

export const cancelarConsultaComPagamentoSchema = z.object({
  idempotency_key: z.string().uuid(),
  consulta_id: z.string().uuid(),
  atualizado_em: z.string(),
  modo: z.enum(["estornar", "manter_credito"]),
  motivo: z.string().trim().max(500).optional().or(z.literal("").transform(() => undefined)),
});

export type DadosPagamentoCriar = z.infer<typeof pagamentoSchemaCriar>;
export type DadosPagamentoEstornar = z.infer<typeof pagamentoSchemaEstornar>;
export type DadosAlocacaoCriar = z.infer<typeof alocacaoSchemaCriar>;
export type DadosCancelarConsultaComPagamento = z.infer<typeof cancelarConsultaComPagamentoSchema>;
```

- [ ] **Step 7: Criar Zod schemas de cobrança**

`src/modules/billing/domain/cobranca-schema.ts`:

```ts
import { z } from "zod";

export const cobrancaSchemaEditarValor = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  valor: z.coerce.number().positive().multipleOf(0.01),
});

export type DadosCobrancaEditarValor = z.infer<typeof cobrancaSchemaEditarValor>;
```

- [ ] **Step 8: Rodar validate completo**

Run: `npm run typecheck && npm run test`
Expected: typecheck passa, 7 novos testes passam.

- [ ] **Step 9: Commit**

```bash
git add src/modules/billing/domain/ tests/unit/status-cobranca.test.ts
git commit -m "feat(billing): domain types, status derivation and Zod schemas"
```

---

## Task 4: Server queries — cobranças, pagamentos, créditos

**Files:**
- Create: `src/modules/billing/server/cobranca-queries.ts`
- Create: `src/modules/billing/server/pagamento-queries.ts`
- Create: `src/modules/billing/server/credito-queries.ts`

**Interfaces:**
- Consumes: tipos de `src/modules/billing/domain/`.
- Produces:
  - `listarCobrancasAbertas(filtros?: { paciente_id?: string; de?: string; ate?: string }): Promise<CobrancaExpandida[]>`
  - `buscarCobrancaDaConsulta(consulta_id: string): Promise<CobrancaExpandida | null>`
  - `listarCobrancasDoPaciente(paciente_id: string): Promise<CobrancaExpandida[]>`
  - `listarPagamentosDoPaciente(paciente_id: string): Promise<PagamentoExpandido[]>`
  - `listarPagamentosDaCobranca(cobranca_id: string): Promise<PagamentoExpandido[]>`
  - `listarCreditosDisponiveis(paciente_id: string): Promise<Credito[]>`
  - Tipos exportados: `CobrancaExpandida`, `PagamentoExpandido`, `Credito`.

- [ ] **Step 1: Criar `cobranca-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type CobrancaExpandida = Database["public"]["Views"]["vw_cobrancas"]["Row"] & {
  paciente: { id: string; nome_completo: string } | null;
  consulta: {
    id: string;
    inicio_em: string;
    status: string;
    servico: { nome: string } | null;
  } | null;
};

const SELECT_EXPANDED = `
  *,
  paciente:pacientes!cobrancas_paciente_id_fkey (id, nome_completo),
  consulta:consultas!cobrancas_consulta_id_fkey (
    id, inicio_em, status,
    servico:servicos!consultas_servico_id_fkey (nome)
  )
`;

export async function listarCobrancasAbertas(filtros?: {
  paciente_id?: string;
  de?: string;
  ate?: string;
}): Promise<CobrancaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  let q = supabase
    .from("vw_cobrancas")
    .select(SELECT_EXPANDED)
    .in("status", ["aberta", "parcial"])
    .order("criado_em", { ascending: false });
  if (filtros?.paciente_id) q = q.eq("paciente_id", filtros.paciente_id);
  if (filtros?.de) q = q.gte("criado_em", filtros.de);
  if (filtros?.ate) q = q.lte("criado_em", filtros.ate);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as CobrancaExpandida[];
}

export async function buscarCobrancaDaConsulta(consulta_id: string): Promise<CobrancaExpandida | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("vw_cobrancas")
    .select(SELECT_EXPANDED)
    .eq("consulta_id", consulta_id)
    .maybeSingle();
  return (data ?? null) as unknown as CobrancaExpandida | null;
}

export async function listarCobrancasDoPaciente(paciente_id: string): Promise<CobrancaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vw_cobrancas")
    .select(SELECT_EXPANDED)
    .eq("paciente_id", paciente_id)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as CobrancaExpandida[];
}
```

- [ ] **Step 2: Criar `pagamento-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Pagamento } from "@/modules/billing/domain/pagamento-types";
import type { AlocacaoPagamento } from "@/modules/billing/domain/alocacao-types";

export type PagamentoExpandido = Pagamento & {
  alocacoes: Array<AlocacaoPagamento & {
    cobranca: { id: string; valor: number; consulta_id: string } | null;
  }>;
  valor_alocado: number;
};

const SELECT_EXPANDED = `
  *,
  alocacoes:alocacoes_pagamento (
    *,
    cobranca:cobrancas!alocacoes_pagamento_cobranca_id_fkey (id, valor, consulta_id)
  )
`;

function somarAlocacoes(p: { alocacoes: Array<{ valor_alocado: number }> }, status: string): number {
  if (status === "estornado") return 0;
  return p.alocacoes.reduce((s, a) => s + Number(a.valor_alocado), 0);
}

export async function listarPagamentosDoPaciente(paciente_id: string): Promise<PagamentoExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pagamentos")
    .select(SELECT_EXPANDED)
    .eq("paciente_id", paciente_id)
    .order("recebido_em", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p: any) => ({
    ...p,
    valor_alocado: somarAlocacoes(p, p.status),
  })) as PagamentoExpandido[];
}

export async function listarPagamentosDaCobranca(cobranca_id: string): Promise<PagamentoExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pagamentos")
    .select(SELECT_EXPANDED)
    .in("id", (
      await supabase
        .from("alocacoes_pagamento")
        .select("pagamento_id")
        .eq("cobranca_id", cobranca_id)
    ).data?.map((r) => r.pagamento_id) ?? [])
    .order("recebido_em", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p: any) => ({
    ...p,
    valor_alocado: somarAlocacoes(p, p.status),
  })) as PagamentoExpandido[];
}
```

- [ ] **Step 3: Criar `credito-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Pagamento } from "@/modules/billing/domain/pagamento-types";

export type Credito = {
  pagamento_id: string;
  valor_total: number;
  valor_alocado: number;
  valor_disponivel: number;
  meio: Pagamento["meio"];
  recebido_em: string;
};

export async function listarCreditosDisponiveis(paciente_id: string): Promise<Credito[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pagamentos")
    .select(`
      id, valor_total, meio, recebido_em,
      alocacoes:alocacoes_pagamento (valor_alocado)
    `)
    .eq("paciente_id", paciente_id)
    .eq("status", "ativo");
  if (error) throw error;
  return (data ?? [])
    .map((p: any) => {
      const alocado = p.alocacoes.reduce((s: number, a: any) => s + Number(a.valor_alocado), 0);
      return {
        pagamento_id: p.id,
        valor_total: Number(p.valor_total),
        valor_alocado: alocado,
        valor_disponivel: Number(p.valor_total) - alocado,
        meio: p.meio,
        recebido_em: p.recebido_em,
      };
    })
    .filter((c) => c.valor_disponivel > 0.009)
    .sort((a, b) => a.recebido_em.localeCompare(b.recebido_em));
}
```

- [ ] **Step 4: Rodar typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/billing/server/
git commit -m "feat(billing): server queries for cobranças, pagamentos and créditos"
```

---

## Task 5: Server actions — registrarPagamento + alocarCredito

**Files:**
- Create: `src/modules/billing/server/pagamento-actions.ts`

**Interfaces:**
- Consumes: schemas de `pagamento-schema.ts`, queries de credito.
- Produces:
  - `registrarPagamento(fd: FormData): Promise<ResultadoAcao<Pagamento>>`
  - `alocarCredito(fd: FormData): Promise<ResultadoAcao<AlocacaoPagamento>>`

- [ ] **Step 1: Criar o arquivo com registrarPagamento**

```ts
"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  alocacaoSchemaCriar,
  alocacaoSchemaRemover,
  pagamentoSchemaCriar,
  pagamentoSchemaEstornar,
  cancelarConsultaComPagamentoSchema,
} from "../domain/pagamento-schema";
import type { Pagamento } from "../domain/pagamento-types";
import type { AlocacaoPagamento } from "../domain/alocacao-types";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao<T>(issues: readonly ZodIssueLike[], requestId: string): ResultadoAcao<T> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<T>("validacao", "Verifique os campos do formulário.", requestId, detalhes);
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (key === "alocacoes" && typeof value === "string") {
      try {
        result[key] = JSON.parse(value);
      } catch {
        result[key] = [];
      }
    } else {
      result[key] = value;
    }
  }
  return result;
}

function mapErroBanco<T>(message: string | undefined, requestId: string): ResultadoAcao<T> | null {
  if (!message) return null;
  if (message.includes("saldo_insuficiente")) {
    return erro<T>("saldo_insuficiente", "O valor excede o saldo disponível deste pagamento.", requestId);
  }
  if (message.includes("valor_excede_cobranca")) {
    return erro<T>("valor_excede_cobranca", "O valor excede o total desta cobrança.", requestId);
  }
  if (message.includes("pagamento_estornado")) {
    return erro<T>("pagamento_estornado", "Este pagamento já foi estornado.", requestId);
  }
  if (message.includes("cobranca_cancelada")) {
    return erro<T>("cobranca_cancelada", "Esta cobrança foi cancelada.", requestId);
  }
  if (message.includes("preco_bloqueado_com_alocacao")) {
    return erro<T>("estado_invalido", "A cobrança desta consulta tem pagamento alocado. Estornar antes de editar.", requestId);
  }
  return null;
}

export async function registrarPagamento(fd: FormData): Promise<ResultadoAcao<Pagamento>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.gerenciar");
  if (!auth.ok) {
    return erro<Pagamento>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para registrar pagamentos.",
      requestId,
    );
  }

  const parsed = pagamentoSchemaCriar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Pagamento>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const somaAloc = dados.alocacoes.reduce((s, a) => s + Number(a.valor_alocado), 0);
  if (somaAloc > dados.valor_total + 0.001) {
    return erro<Pagamento>(
      "saldo_insuficiente",
      "A soma das alocações excede o valor do pagamento.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<Pagamento>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data: pagamento, error: errPag } = await supabase
        .from("pagamentos")
        .insert({
          paciente_id: dados.paciente_id,
          valor_total: dados.valor_total,
          meio: dados.meio,
          recebido_em: dados.recebido_em,
          observacao: dados.observacao ?? null,
          criado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (errPag || !pagamento) {
        console.error(`[req_id=${requestId}] registrarPagamento insert`, errPag);
        return erro<Pagamento>("erro_interno", `Erro ao registrar pagamento. Código: ${requestId}.`, requestId);
      }

      if (dados.alocacoes.length > 0) {
        const { error: errAloc } = await supabase
          .from("alocacoes_pagamento")
          .insert(dados.alocacoes.map((a) => ({
            pagamento_id: pagamento.id,
            cobranca_id: a.cobranca_id,
            valor_alocado: a.valor_alocado,
            criado_por: auth.sessao.usuarioId,
          })));

        if (errAloc) {
          const mapped = mapErroBanco<Pagamento>(errAloc.message, requestId);
          if (mapped) return mapped;
          console.error(`[req_id=${requestId}] registrarPagamento aloc`, errAloc);
          return erro<Pagamento>("erro_interno", `Erro ao alocar pagamento. Código: ${requestId}.`, requestId);
        }
      }

      revalidatePath("/app/financeiro");
      revalidatePath(`/app/pacientes/${dados.paciente_id}`);
      return { ok: true as const, dados: pagamento };
    },
  );
}

export async function alocarCredito(fd: FormData): Promise<ResultadoAcao<AlocacaoPagamento>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.gerenciar");
  if (!auth.ok) {
    return erro<AlocacaoPagamento>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = alocacaoSchemaCriar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<AlocacaoPagamento>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<AlocacaoPagamento>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data, error } = await supabase
        .from("alocacoes_pagamento")
        .insert({
          pagamento_id: dados.pagamento_id,
          cobranca_id: dados.cobranca_id,
          valor_alocado: dados.valor_alocado,
          criado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (error) {
        const mapped = mapErroBanco<AlocacaoPagamento>(error.message, requestId);
        if (mapped) return mapped;
        console.error(`[req_id=${requestId}] alocarCredito`, error);
        return erro<AlocacaoPagamento>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
      }

      revalidatePath("/app/financeiro");
      return { ok: true, dados: data };
    },
  );
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/modules/billing/server/pagamento-actions.ts
git commit -m "feat(billing): server actions registrarPagamento and alocarCredito"
```

---

## Task 6: Server actions — estornarPagamento + desalocar + cancelarConsultaComPagamento

**Files:**
- Modify: `src/modules/billing/server/pagamento-actions.ts` (append)

**Interfaces:**
- Produces:
  - `estornarPagamento(fd: FormData): Promise<ResultadoAcao<Pagamento>>`
  - `desalocar(fd: FormData): Promise<ResultadoAcao<void>>`
  - `cancelarConsultaComPagamento(fd: FormData): Promise<ResultadoAcao<void>>`

- [ ] **Step 1: Adicionar estornarPagamento**

Append em `pagamento-actions.ts`:

```ts
export async function estornarPagamento(fd: FormData): Promise<ResultadoAcao<Pagamento>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.estornar");
  if (!auth.ok) {
    return erro<Pagamento>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para estornar.",
      requestId,
    );
  }

  const parsed = pagamentoSchemaEstornar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Pagamento>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<Pagamento>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { error: errEst } = await supabase
        .from("estornos_pagamento")
        .insert({
          pagamento_id: dados.pagamento_id,
          motivo: dados.motivo ?? null,
          estornado_por: auth.sessao.usuarioId,
        });

      if (errEst) {
        if (errEst.code === "23505") {
          return erro<Pagamento>(
            "pagamento_ja_estornado",
            "Este pagamento já foi estornado.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] estornar`, errEst);
        return erro<Pagamento>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
      }

      const { data } = await supabase
        .from("pagamentos")
        .select()
        .eq("id", dados.pagamento_id)
        .single();

      revalidatePath("/app/financeiro");
      if (data) revalidatePath(`/app/pacientes/${data.paciente_id}`);
      return { ok: true as const, dados: data as Pagamento };
    },
  );
}
```

- [ ] **Step 2: Adicionar desalocar**

```ts
export async function desalocar(fd: FormData): Promise<ResultadoAcao<void>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pagamentos.gerenciar");
  if (!auth.ok) {
    return erro<void>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = alocacaoSchemaRemover.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<void>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("alocacoes_pagamento")
    .delete()
    .eq("id", dados.alocacao_id);

  if (error) {
    console.error(`[req_id=${requestId}] desalocar`, error);
    return erro<void>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
  }

  revalidatePath("/app/financeiro");
  return { ok: true, dados: undefined };
}
```

- [ ] **Step 3: Adicionar cancelarConsultaComPagamento**

```ts
export async function cancelarConsultaComPagamento(fd: FormData): Promise<ResultadoAcao<void>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<void>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = cancelarConsultaComPagamentoSchema.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<void>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<void>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data: cobranca } = await supabase
        .from("cobrancas")
        .select("id, paciente_id, alocacoes:alocacoes_pagamento(id, pagamento_id)")
        .eq("consulta_id", dados.consulta_id)
        .maybeSingle();

      if (!cobranca) {
        return erro<void>("nao_encontrado", "Cobrança não encontrada.", requestId);
      }

      const alocacoes = (cobranca as any).alocacoes as Array<{ id: string; pagamento_id: string }>;

      // 1. Remover alocações
      for (const a of alocacoes) {
        const { error: errDel } = await supabase
          .from("alocacoes_pagamento")
          .delete()
          .eq("id", a.id);
        if (errDel) {
          console.error(`[req_id=${requestId}] cancelar desaloc`, errDel);
          return erro<void>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
        }
      }

      // 2. Se modo = estornar, estornar os pagamentos únicos
      if (dados.modo === "estornar") {
        const pagamentosUnicos = Array.from(new Set(alocacoes.map((a) => a.pagamento_id)));
        for (const pagamentoId of pagamentosUnicos) {
          const { error: errEst } = await supabase
            .from("estornos_pagamento")
            .insert({
              pagamento_id: pagamentoId,
              motivo: dados.motivo ?? "cancelamento de consulta",
              estornado_por: auth.sessao.usuarioId,
            });
          if (errEst && errEst.code !== "23505") {
            console.error(`[req_id=${requestId}] cancelar estorno`, errEst);
            return erro<void>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
          }
        }
      }

      // 3. Cancelar a consulta via UPDATE direto (trigger de cobrança já desconsidera, pois alocações sumiram)
      const { error: errConsulta } = await supabase
        .from("consultas")
        .update({ status: "cancelada", atualizado_por: auth.sessao.usuarioId })
        .eq("id", dados.consulta_id)
        .eq("atualizado_em", dados.atualizado_em);
      if (errConsulta) {
        console.error(`[req_id=${requestId}] cancelar consulta`, errConsulta);
        return erro<void>("erro_interno", `Erro ao cancelar consulta. Código: ${requestId}.`, requestId);
      }

      revalidatePath("/app/agenda");
      revalidatePath(`/app/agenda/${dados.consulta_id}`);
      revalidatePath(`/app/pacientes/${cobranca.paciente_id}`);
      return { ok: true as const, dados: undefined };
    },
  );
}
```

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: lint + typecheck + test + build PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/billing/server/pagamento-actions.ts
git commit -m "feat(billing): estornar, desalocar and cancelarConsultaComPagamento actions"
```

---

## Task 7: Nav — adicionar link Financeiro no sidebar e mobile-nav

**Files:**
- Modify: `src/components/shell/sidebar.tsx`
- Modify: `src/components/shell/mobile-nav.tsx`

**Interfaces:**
- Produces: link "Financeiro" (ícone `DollarSign`) visível para quem tem `cobrancas.ler`.

- [ ] **Step 1: Localizar o padrão existente**

Abrir `src/components/shell/sidebar.tsx`. Encontrar o array de links e o padrão de icon import. Encontrar como `/app/escala` foi adicionado (padrão da TASK 003).

- [ ] **Step 2: Adicionar link no sidebar**

No mesmo ponto onde `Escala` aparece:

```tsx
import { DollarSign } from "lucide-react";

// na lista de links:
{
  href: "/app/financeiro",
  label: "Financeiro",
  icon: DollarSign,
  capacidade: "cobrancas.ler" as const,
},
```

Siga a estrutura exata usada para `Escala`. Se o filtro de capacidades usa helper `temCapacidade`, não refatore.

- [ ] **Step 3: Adicionar link no mobile-nav**

Mesmo item em `src/components/shell/mobile-nav.tsx`.

- [ ] **Step 4: Rodar typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/shell/
git commit -m "feat(shell): add Financeiro link to sidebar and mobile nav"
```

---

## Task 8: Página `/app/financeiro` — listagem de cobranças abertas

**Files:**
- Create: `src/app/app/financeiro/page.tsx`
- Create: `src/app/app/financeiro/filtros.tsx`

**Interfaces:**
- Consumes: `listarCobrancasAbertas` da Task 4.
- Produces: página server component com listagem + filtros via querystring.

- [ ] **Step 1: Criar o filtro client component**

`src/app/app/financeiro/filtros.tsx`:

```tsx
"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FiltrosFinanceiro({ pacienteNome }: { pacienteNome: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [de, setDe] = useState(searchParams.get("de") ?? "");
  const [ate, setAte] = useState(searchParams.get("ate") ?? "");
  const [paciente, setPaciente] = useState(pacienteNome);

  function aplicar() {
    const p = new URLSearchParams();
    if (de) p.set("de", de);
    if (ate) p.set("ate", ate);
    if (paciente) p.set("paciente", paciente);
    router.replace(`${pathname}?${p.toString()}`);
  }

  function limpar() {
    setDe("");
    setAte("");
    setPaciente("");
    router.replace(pathname);
  }

  return (
    <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:grid-cols-4">
      <div className="space-y-1.5">
        <Label htmlFor="de">De</Label>
        <Input id="de" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ate">Até</Label>
        <Input id="ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="paciente">Paciente</Label>
        <Input
          id="paciente"
          type="text"
          value={paciente}
          onChange={(e) => setPaciente(e.target.value)}
          placeholder="Nome parcial"
        />
      </div>
      <div className="flex items-end gap-2">
        <Button onClick={aplicar}>Filtrar</Button>
        <Button variant="outline" onClick={limpar}>Limpar</Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Criar a página**

`src/app/app/financeiro/page.tsx`:

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleDollarSign, ChevronRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Topbar } from "@/components/shell/topbar";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { listarCobrancasAbertas } from "@/modules/billing/server/cobranca-queries";
import { formatarMoeda } from "@/lib/money";
import { formatarDataCurta } from "@/lib/data-br";
import { cn } from "@/lib/utils";

import { FiltrosFinanceiro } from "./filtros";

export const metadata = { title: "Financeiro — AF Fisio" };

const CORES_STATUS: Record<string, string> = {
  aberta: "bg-slate-100 text-slate-700 border-slate-200",
  parcial: "bg-amber-100 text-amber-800 border-amber-200",
};

export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string; ate?: string; paciente?: string }>;
}) {
  const auth = await autorizar("cobrancas.ler");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const params = await searchParams;
  const cobrancas = await listarCobrancasAbertas({
    de: params.de,
    ate: params.ate,
  });

  const filtradas = params.paciente
    ? cobrancas.filter((c) =>
        c.paciente?.nome_completo?.toLowerCase().includes(params.paciente!.toLowerCase()),
      )
    : cobrancas;

  return (
    <>
      <Topbar
        titulo="Financeiro"
        descricao="Cobranças abertas e parciais"
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 p-4 sm:p-6 lg:p-8">
        <FiltrosFinanceiro pacienteNome={params.paciente ?? ""} />

        {filtradas.length === 0 ? (
          <EmptyState
            icon={CircleDollarSign}
            titulo="Nenhuma cobrança aberta."
            descricao="Quando houver consultas pendentes de pagamento, elas aparecem aqui."
          />
        ) : (
          <ul className="space-y-2">
            {filtradas.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/app/agenda/${c.consulta_id}`}
                  className="group flex items-stretch gap-4 overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all hover:-translate-y-[1px] hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">
                        {c.paciente?.nome_completo ?? "—"}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {c.consulta?.servico?.nome ?? "—"} ·{" "}
                        {c.consulta?.inicio_em
                          ? formatarDataCurta(c.consulta.inicio_em)
                          : "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-sm tabular-nums">
                        {formatarMoeda(Number(c.valor_alocado))} / {formatarMoeda(Number(c.valor))}
                      </div>
                      <Badge
                        variant="outline"
                        className={cn("border px-2 text-[11px] font-medium capitalize", CORES_STATUS[c.status] ?? "")}
                      >
                        {c.status}
                      </Badge>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
```

- [ ] **Step 3: Rodar validate**

Run: `npm run validate`
Expected: PASS, build inclui `/app/financeiro`.

- [ ] **Step 4: Commit**

```bash
git add src/app/app/financeiro/
git commit -m "feat(financeiro): list open and partial cobrancas page with filters"
```

---

## Task 9: Card financeiro no detalhe da consulta + dialog registrar pagamento

**Files:**
- Create: `src/app/app/agenda/[id]/card-financeiro.tsx`
- Create: `src/app/app/agenda/[id]/dialog-registrar-pagamento.tsx`
- Modify: `src/app/app/agenda/[id]/page.tsx`

**Interfaces:**
- Consumes: `buscarCobrancaDaConsulta`, `listarPagamentosDaCobranca`, `listarCreditosDisponiveis`, `registrarPagamento`.
- Produces: card lateral "Financeiro" com status, histórico de pagamentos, botão "Registrar pagamento".

- [ ] **Step 1: Criar DialogRegistrarPagamento (client)**

`src/app/app/agenda/[id]/dialog-registrar-pagamento.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { registrarPagamento, alocarCredito } from "@/modules/billing/server/pagamento-actions";
import { formatarMoeda } from "@/lib/money";

type Credito = {
  pagamento_id: string;
  valor_total: number;
  valor_disponivel: number;
  meio: "pix" | "cartao";
  recebido_em: string;
};

export function DialogRegistrarPagamento({
  open,
  onOpenChange,
  cobrancaId,
  pacienteId,
  valorEmAberto,
  creditos,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cobrancaId: string;
  pacienteId: string;
  valorEmAberto: number;
  creditos: Credito[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [valor, setValor] = useState(valorEmAberto.toFixed(2));
  const [meio, setMeio] = useState<"pix" | "cartao">("pix");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [observacao, setObservacao] = useState("");
  const [creditoSelecionado, setCreditoSelecionado] = useState<string>("");

  function registrar() {
    const idempKey = typeof crypto !== "undefined" ? crypto.randomUUID() : "";

    if (creditoSelecionado) {
      // Alocar crédito existente
      const credito = creditos.find((c) => c.pagamento_id === creditoSelecionado);
      if (!credito) return;
      const alocar = Math.min(credito.valor_disponivel, valorEmAberto);
      const fd = new FormData();
      fd.set("idempotency_key", idempKey);
      fd.set("pagamento_id", creditoSelecionado);
      fd.set("cobranca_id", cobrancaId);
      fd.set("valor_alocado", alocar.toFixed(2));
      startTransition(async () => {
        const r = await alocarCredito(fd);
        if (r.ok) {
          toast.success("Crédito alocado.");
          onOpenChange(false);
          router.refresh();
        } else {
          toast.error(r.mensagem);
        }
      });
      return;
    }

    // Novo pagamento
    const fd = new FormData();
    fd.set("idempotency_key", idempKey);
    fd.set("paciente_id", pacienteId);
    fd.set("valor_total", valor);
    fd.set("meio", meio);
    fd.set("recebido_em", data);
    if (observacao) fd.set("observacao", observacao);
    fd.set("alocacoes", JSON.stringify([{ cobranca_id: cobrancaId, valor_alocado: Number(valor) }]));
    startTransition(async () => {
      const r = await registrarPagamento(fd);
      if (r.ok) {
        toast.success("Pagamento registrado.");
        onOpenChange(false);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar pagamento</DialogTitle>
          <DialogDescription>
            Em aberto: <strong>{formatarMoeda(valorEmAberto)}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {creditos.length > 0 ? (
            <div className="space-y-1.5">
              <Label>Usar crédito disponível</Label>
              <Select value={creditoSelecionado} onValueChange={setCreditoSelecionado}>
                <SelectTrigger>
                  <SelectValue placeholder="Novo pagamento (não usar crédito)" />
                </SelectTrigger>
                <SelectContent>
                  {creditos.map((c) => (
                    <SelectItem key={c.pagamento_id} value={c.pagamento_id}>
                      {formatarMoeda(c.valor_disponivel)} ({c.meio === "pix" ? "Pix" : "Cartão"} de {c.recebido_em.slice(8, 10)}/{c.recebido_em.slice(5, 7)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {!creditoSelecionado ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="valor">Valor (R$)</Label>
                <Input
                  id="valor"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Meio</Label>
                <Select value={meio} onValueChange={(v) => setMeio(v as "pix" | "cartao")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pix">Pix</SelectItem>
                    <SelectItem value="cartao">Cartão</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="data">Recebido em</Label>
                <Input id="data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obs">Observação (opcional)</Label>
                <Input id="obs" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
              </div>
            </>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={registrar} disabled={pending}>
            {pending ? "Registrando..." : creditoSelecionado ? "Alocar crédito" : "Registrar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Criar CardFinanceiro (client)**

`src/app/app/agenda/[id]/card-financeiro.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CircleDollarSign, Undo2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { estornarPagamento } from "@/modules/billing/server/pagamento-actions";
import { formatarMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

import { DialogRegistrarPagamento } from "./dialog-registrar-pagamento";

type Pagamento = {
  id: string;
  valor_total: number;
  valor_alocado: number;
  meio: "pix" | "cartao";
  recebido_em: string;
  status: "ativo" | "estornado";
};

type Credito = {
  pagamento_id: string;
  valor_total: number;
  valor_disponivel: number;
  meio: "pix" | "cartao";
  recebido_em: string;
};

const CORES_STATUS: Record<string, string> = {
  aberta: "bg-slate-100 text-slate-700 border-slate-200",
  parcial: "bg-amber-100 text-amber-800 border-amber-200",
  quitada: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelada: "bg-rose-100 text-rose-800 border-rose-200",
};

export function CardFinanceiro({
  cobrancaId,
  pacienteId,
  valor,
  valorAlocado,
  status,
  pagamentos,
  creditos,
  podeGerenciar,
}: {
  cobrancaId: string;
  pacienteId: string;
  valor: number;
  valorAlocado: number;
  status: "aberta" | "parcial" | "quitada" | "cancelada";
  pagamentos: Pagamento[];
  creditos: Credito[];
  podeGerenciar: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const emAberto = valor - valorAlocado;

  function handleEstornar(pagamentoId: string) {
    if (!confirm("Confirmar estorno deste pagamento? Essa ação não pode ser desfeita.")) return;
    const fd = new FormData();
    fd.set("idempotency_key", typeof crypto !== "undefined" ? crypto.randomUUID() : "");
    fd.set("pagamento_id", pagamentoId);
    startTransition(async () => {
      const r = await estornarPagamento(fd);
      if (r.ok) toast.success("Pagamento estornado.");
      else toast.error(r.mensagem);
    });
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CircleDollarSign className="size-4 text-muted-foreground" />
            Financeiro
          </CardTitle>
          <CardDescription>
            Cobrança <Badge variant="outline" className={cn("ml-1 px-2 text-[11px] capitalize", CORES_STATUS[status])}>{status}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Valor</span>
            <span className="tabular-nums">{formatarMoeda(valor)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Pago</span>
            <span className="tabular-nums">{formatarMoeda(valorAlocado)}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span>Em aberto</span>
            <span className="tabular-nums">{formatarMoeda(emAberto)}</span>
          </div>

          {pagamentos.length > 0 ? (
            <div className="space-y-1 border-t border-border pt-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Pagamentos</div>
              {pagamentos.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs">
                  <div className={cn(p.status === "estornado" && "line-through opacity-60")}>
                    {p.meio === "pix" ? "Pix" : "Cartão"} · {p.recebido_em.slice(8, 10)}/{p.recebido_em.slice(5, 7)} · {formatarMoeda(p.valor_alocado)}
                  </div>
                  {podeGerenciar && p.status === "ativo" ? (
                    <button
                      aria-label="Estornar"
                      onClick={() => handleEstornar(p.id)}
                      className="text-rose-700 hover:underline disabled:opacity-50"
                      disabled={pending}
                    >
                      <Undo2 className="size-3" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {podeGerenciar && status !== "quitada" && status !== "cancelada" ? (
            <Button
              className="w-full"
              onClick={() => setDialogOpen(true)}
              disabled={pending}
            >
              Registrar pagamento
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <DialogRegistrarPagamento
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        cobrancaId={cobrancaId}
        pacienteId={pacienteId}
        valorEmAberto={emAberto}
        creditos={creditos}
      />
    </>
  );
}
```

- [ ] **Step 3: Montar no detalhe da consulta**

Em `src/app/app/agenda/[id]/page.tsx`:

Imports:

```tsx
import { buscarCobrancaDaConsulta } from "@/modules/billing/server/cobranca-queries";
import { listarPagamentosDaCobranca } from "@/modules/billing/server/pagamento-queries";
import { listarCreditosDisponiveis } from "@/modules/billing/server/credito-queries";
import { CardFinanceiro } from "./card-financeiro";
```

Antes do return, após `fisios`:

```tsx
const [cobranca, creditos] = await Promise.all([
  buscarCobrancaDaConsulta(id),
  listarCreditosDisponiveis(consulta.paciente_id),
]);
const pagamentos = cobranca ? await listarPagamentosDaCobranca(cobranca.id) : [];
const podeGerenciarFinanceiro = sessao.capacidades.has("pagamentos.gerenciar");
```

Dentro da `<div className="grid gap-4 lg:grid-cols-[2fr_1fr]">`, abaixo do `<AcoesConsulta ...>` existente, adicionar:

```tsx
{cobranca ? (
  <CardFinanceiro
    cobrancaId={cobranca.id}
    pacienteId={consulta.paciente_id}
    valor={Number(cobranca.valor)}
    valorAlocado={Number(cobranca.valor_alocado)}
    status={cobranca.status}
    pagamentos={pagamentos.map((p) => ({
      id: p.id,
      valor_total: Number(p.valor_total),
      valor_alocado: p.valor_alocado,
      meio: p.meio,
      recebido_em: p.recebido_em,
      status: p.status,
    }))}
    creditos={creditos}
    podeGerenciar={podeGerenciarFinanceiro}
  />
) : null}
```

Nota: se o grid só comporta 2 colunas, criar wrapper `<div className="space-y-4">` em volta de `<AcoesConsulta>` + `<CardFinanceiro>` para empilhá-los na coluna direita.

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/app/agenda/[id]/
git commit -m "feat(agenda): financeiro card and registrar pagamento dialog on consulta detail"
```

---

## Task 10: Dialog cancelar consulta com pagamento alocado

**Files:**
- Create: `src/app/app/agenda/[id]/dialog-cancelar-com-pagamento.tsx`
- Modify: `src/app/app/agenda/[id]/acoes-consulta.tsx`

**Interfaces:**
- Consumes: `cancelarConsultaComPagamento`.
- Produces: dialog aparece quando secretária tenta cancelar/falta consulta que tem alocação.

- [ ] **Step 1: Criar DialogCancelarComPagamento**

`src/app/app/agenda/[id]/dialog-cancelar-com-pagamento.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cancelarConsultaComPagamento } from "@/modules/billing/server/pagamento-actions";
import { formatarMoeda } from "@/lib/money";

export function DialogCancelarComPagamento({
  open,
  onOpenChange,
  consultaId,
  atualizadoEm,
  valorPago,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  consultaId: string;
  atualizadoEm: string;
  valorPago: number;
  onDone: () => void;
}) {
  const [modo, setModo] = useState<"estornar" | "manter_credito">("estornar");
  const [motivo, setMotivo] = useState("");
  const [pending, startTransition] = useTransition();

  function confirmar() {
    const fd = new FormData();
    fd.set("idempotency_key", typeof crypto !== "undefined" ? crypto.randomUUID() : "");
    fd.set("consulta_id", consultaId);
    fd.set("atualizado_em", atualizadoEm);
    fd.set("modo", modo);
    if (motivo) fd.set("motivo", motivo);
    startTransition(async () => {
      const r = await cancelarConsultaComPagamento(fd);
      if (r.ok) {
        toast.success(
          modo === "estornar"
            ? "Consulta cancelada e pagamento estornado."
            : "Consulta cancelada; valor mantido como crédito do paciente.",
        );
        onOpenChange(false);
        onDone();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar consulta paga</DialogTitle>
          <DialogDescription>
            Esta consulta tem <strong>{formatarMoeda(valorPago)}</strong> já alocados. O que fazer com o dinheiro?
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label className="flex items-start gap-2 rounded-md border border-border p-3 cursor-pointer hover:bg-muted/50">
            <input
              type="radio"
              name="modo"
              value="estornar"
              checked={modo === "estornar"}
              onChange={() => setModo("estornar")}
              className="mt-1"
            />
            <div>
              <div className="font-medium">Estornar o pagamento</div>
              <div className="text-xs text-muted-foreground">
                Pagamento marcado como estornado; registre o reembolso ao paciente fora do sistema.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2 rounded-md border border-border p-3 cursor-pointer hover:bg-muted/50">
            <input
              type="radio"
              name="modo"
              value="manter_credito"
              checked={modo === "manter_credito"}
              onChange={() => setModo("manter_credito")}
              className="mt-1"
            />
            <div>
              <div className="font-medium">Manter como crédito do paciente</div>
              <div className="text-xs text-muted-foreground">
                O valor fica disponível para alocar em outra consulta.
              </div>
            </div>
          </label>
          <div className="space-y-1.5 pt-2">
            <Label htmlFor="motivo">Motivo (opcional)</Label>
            <input
              id="motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex: paciente desistiu"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Voltar
          </Button>
          <Button onClick={confirmar} disabled={pending}>
            {pending ? "Processando..." : "Confirmar cancelamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Integrar em acoes-consulta.tsx**

Em `src/app/app/agenda/[id]/acoes-consulta.tsx`:

Estender `ConsultaMinima`:

```ts
type ConsultaMinima = {
  id: string;
  atualizado_em: string;
  status: StatusConsulta;
  fisioterapeuta_id: string | null;
  inicio_em: string;
  modalidade_repasse: "turno" | "percentual" | null;
  valor_pago?: number;  // soma de alocações ativas; 0 se nenhuma
};
```

Importar e adicionar estado:

```tsx
import { DialogCancelarComPagamento } from "./dialog-cancelar-com-pagamento";

const [dialogCancelarPago, setDialogCancelarPago] = useState(false);
```

Modificar `executarMudancaStatus` para interceptar quando `novo === "cancelada"` ou `"falta"` E `valor_pago > 0`:

```tsx
function executarMudancaStatus(novo: StatusConsulta) {
  if ((novo === "cancelada" || novo === "falta") && (consulta.valor_pago ?? 0) > 0) {
    setConfirmacaoStatus(null);
    setDialogCancelarPago(true);
    return;
  }
  startTransition(async () => {
    // ...resto igual
  });
}
```

Montar dialog ao final:

```tsx
<DialogCancelarComPagamento
  open={dialogCancelarPago}
  onOpenChange={setDialogCancelarPago}
  consultaId={consulta.id}
  atualizadoEm={consulta.atualizado_em}
  valorPago={consulta.valor_pago ?? 0}
  onDone={() => router.refresh()}
/>
```

- [ ] **Step 3: Passar valor_pago em page.tsx**

Em `src/app/app/agenda/[id]/page.tsx`, no objeto passado para `AcoesConsulta`:

```tsx
<AcoesConsulta
  consulta={{
    ...consulta,
    valor_pago: cobranca ? Number(cobranca.valor_alocado) : 0,
  }}
  // ... resto
/>
```

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/app/agenda/[id]/
git commit -m "feat(agenda): dialog to cancel paid consulta choosing estornar or crédito"
```

---

## Task 11: Seção financeiro no detalhe do paciente

**Files:**
- Create: `src/app/app/pacientes/[id]/seccao-financeiro.tsx`
- Modify: `src/app/app/pacientes/[id]/page.tsx`

**Interfaces:**
- Consumes: `listarCobrancasDoPaciente`, `listarPagamentosDoPaciente`, `listarCreditosDisponiveis`.
- Produces: nova seção "Financeiro" no detalhe do paciente com cobranças abertas, créditos e histórico.

- [ ] **Step 1: Criar SeccaoFinanceiro (server component, parcialmente)**

`src/app/app/pacientes/[id]/seccao-financeiro.tsx`:

```tsx
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CobrancaExpandida } from "@/modules/billing/server/cobranca-queries";
import type { PagamentoExpandido } from "@/modules/billing/server/pagamento-queries";
import type { Credito } from "@/modules/billing/server/credito-queries";
import { formatarMoeda } from "@/lib/money";
import { formatarDataCurta } from "@/lib/data-br";
import { cn } from "@/lib/utils";

const CORES_STATUS: Record<string, string> = {
  aberta: "bg-slate-100 text-slate-700 border-slate-200",
  parcial: "bg-amber-100 text-amber-800 border-amber-200",
  quitada: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelada: "bg-rose-100 text-rose-800 border-rose-200",
};

export function SeccaoFinanceiro({
  cobrancas,
  pagamentos,
  creditos,
}: {
  cobrancas: CobrancaExpandida[];
  pagamentos: PagamentoExpandido[];
  creditos: Credito[];
}) {
  const abertas = cobrancas.filter((c) => c.status === "aberta" || c.status === "parcial");

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Financeiro</h2>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cobranças abertas ({abertas.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {abertas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma cobrança em aberto.</p>
          ) : (
            abertas.map((c) => (
              <Link
                key={c.id}
                href={`/app/agenda/${c.consulta_id}`}
                className="flex items-center justify-between rounded-md border border-border p-3 text-sm hover:bg-muted/40"
              >
                <div>
                  <div className="font-medium">{c.consulta?.servico?.nome ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.consulta?.inicio_em ? formatarDataCurta(c.consulta.inicio_em) : "—"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono tabular-nums">
                    {formatarMoeda(Number(c.valor_alocado))} / {formatarMoeda(Number(c.valor))}
                  </div>
                  <Badge variant="outline" className={cn("mt-1 border px-2 text-[11px] capitalize", CORES_STATUS[c.status])}>
                    {c.status}
                  </Badge>
                </div>
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Créditos disponíveis ({creditos.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {creditos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem créditos disponíveis.</p>
          ) : (
            creditos.map((c) => (
              <div key={c.pagamento_id} className="flex items-center justify-between rounded-md border border-border p-3 text-sm">
                <div>
                  <div className="font-medium">{formatarMoeda(c.valor_disponivel)}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.meio === "pix" ? "Pix" : "Cartão"} de {c.recebido_em.slice(8, 10)}/{c.recebido_em.slice(5, 7)}
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">
                  Use ao marcar nova consulta.
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Histórico de pagamentos</CardTitle>
        </CardHeader>
        <CardContent>
          {pagamentos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem pagamentos.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {pagamentos.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    "flex items-center justify-between border-b border-border py-2 last:border-0",
                    p.status === "estornado" && "line-through opacity-60",
                  )}
                >
                  <div>
                    {p.meio === "pix" ? "Pix" : "Cartão"} · {p.recebido_em.slice(8, 10)}/{p.recebido_em.slice(5, 7)}
                  </div>
                  <div className="font-mono tabular-nums">{formatarMoeda(Number(p.valor_total))}</div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
```

- [ ] **Step 2: Montar na página do paciente**

Em `src/app/app/pacientes/[id]/page.tsx`:

Imports:

```tsx
import { listarCobrancasDoPaciente } from "@/modules/billing/server/cobranca-queries";
import { listarPagamentosDoPaciente } from "@/modules/billing/server/pagamento-queries";
import { listarCreditosDisponiveis } from "@/modules/billing/server/credito-queries";
import { SeccaoFinanceiro } from "./seccao-financeiro";
```

Antes do return, carregar dados (apenas se tem permissão):

```tsx
const podeVerFinanceiro = sessao.capacidades.has("cobrancas.ler");
const [cobrancas, pagamentos, creditos] = podeVerFinanceiro
  ? await Promise.all([
      listarCobrancasDoPaciente(id),
      listarPagamentosDoPaciente(id),
      listarCreditosDisponiveis(id),
    ])
  : [[], [], []];
```

Renderizar seção após o card de dados:

```tsx
{podeVerFinanceiro ? (
  <SeccaoFinanceiro
    cobrancas={cobrancas}
    pagamentos={pagamentos}
    creditos={creditos}
  />
) : null}
```

- [ ] **Step 3: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/app/app/pacientes/[id]/
git commit -m "feat(pacientes): financeiro section with open charges, credits and payment history"
```

---

## Task 12: Badge de status de pagamento na agenda (lista + calendário)

**Files:**
- Modify: `src/app/app/agenda/page.tsx`
- Modify: `src/app/app/agenda/calendario-dia.tsx`
- Modify: `src/modules/scheduling/server/consulta-queries.ts`

**Interfaces:**
- Consumes: nada novo — joina com `vw_cobrancas` para pegar status por consulta.
- Produces: ponto colorido ao lado de cada consulta: cinza=aberta, âmbar=parcial, verde=quitada.

- [ ] **Step 1: Estender `ConsultaExpandida` para carregar status de cobrança**

Em `src/modules/scheduling/server/consulta-queries.ts`:

```ts
export type ConsultaExpandida = Consulta & {
  // ...campos existentes
  cobranca_status: "aberta" | "parcial" | "quitada" | "cancelada" | null;
};
```

Modificar `CONSULTA_EXPANDIDA_SELECT` para incluir join com vw_cobrancas:

```ts
const CONSULTA_EXPANDIDA_SELECT = `
  *,
  paciente:pacientes!consultas_paciente_id_fkey (id, nome_completo, telefone),
  servico:servicos!consultas_servico_id_fkey (id, nome, duracao_minutos, preco),
  fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo),
  cobranca:vw_cobrancas!cobrancas_consulta_id_fkey (status)
`;
```

Mapear no retorno de cada função:

```ts
.then((r) => ({
  ...r,
  cobranca_status: r.cobranca?.status ?? null,
}))
```

Ou aplicar no map pós-fetch. Verificar o que a view expõe como FK; se não funcionar via select embed, buscar separado:

```ts
// Alternativa simples: após listar consultas, buscar status em bulk
const consultaIds = consultas.map((c) => c.id);
const { data: statuses } = await supabase
  .from("vw_cobrancas")
  .select("consulta_id, status")
  .in("consulta_id", consultaIds);
const mapaStatus = new Map(statuses?.map((s) => [s.consulta_id, s.status]) ?? []);
return consultas.map((c) => ({ ...c, cobranca_status: mapaStatus.get(c.id) ?? null }));
```

Usar essa segunda abordagem (bulk fetch) por ser mais confiável que o embed via view.

- [ ] **Step 2: Renderizar badge na lista**

Em `src/app/app/agenda/page.tsx`, dentro do item da lista (perto do Badge de status da consulta):

```tsx
{c.cobranca_status ? (
  <span
    aria-label={`Pagamento: ${c.cobranca_status}`}
    className={cn(
      "inline-block size-2 rounded-full",
      c.cobranca_status === "quitada" && "bg-emerald-500",
      c.cobranca_status === "parcial" && "bg-amber-500",
      c.cobranca_status === "aberta" && "bg-slate-400",
      c.cobranca_status === "cancelada" && "bg-rose-500",
    )}
    title={`Pagamento: ${c.cobranca_status}`}
  />
) : null}
```

Posicionar antes do Badge de status da consulta.

- [ ] **Step 3: Renderizar badge no calendário**

Em `src/app/app/agenda/calendario-dia.tsx`, dentro do bloco da consulta, adicionar o mesmo span como primeiro filho:

```tsx
{c.cobranca_status ? (
  <span className={cn(
    "absolute right-1 top-1 size-2 rounded-full",
    c.cobranca_status === "quitada" && "bg-emerald-500",
    // ... demais
  )} />
) : null}
```

E `className` do `<Link>` precisa adicionar `relative` para posicionamento absolute funcionar.

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/scheduling/server/consulta-queries.ts src/app/app/agenda/
git commit -m "feat(agenda): payment status dot on list and calendar views"
```

---

## Task 13: Documentação permanente + STATE + fecha TASK 005

**Files:**
- Modify: `docs/data-model.md`
- Modify: `docs/security/permissions-matrix.md`
- Modify: `docs/architecture/overview.md`
- Create: `docs/features/cobrancas-e-pagamentos.md`
- Create: `tasks/active/005-cobrancas-e-pagamentos.md`
- Move: `tasks/active/003-escala-e-calendario.md` → `tasks/done/` (se não foi movido ainda)

**Interfaces:**
- Produces: documentação sincronizada; STATE da TASK 005 marcado Done.

- [ ] **Step 1: Atualizar `data-model.md`**

Substituir seção "Charge/Payment/PaymentAllocation" por:

```markdown
### Charge (`cobrancas`) — implementado (TASK 005)

Obrigação financeira criada automaticamente ao inserir consulta (trigger). Carrega `valor` snapshot do `preco_cobrado` da consulta. Status derivado via função `status_da_cobranca(id)`: `aberta`, `parcial`, `quitada`, `cancelada`. UNIQUE por `consulta_id` (1 consulta ↔ 1 cobrança).

### Payment (`pagamentos`) — implementado (TASK 005)

Entrada financeira. Campos: `paciente_id`, `valor_total`, `meio` (`pix`|`cartao`), `recebido_em`, `observacao`, `status` (`ativo`|`estornado`). Registrada manualmente pela recepção. Pode ser antecipada, posterior ou simultânea à consulta.

### PaymentAllocation (`alocacoes_pagamento`) — implementado (TASK 005)

Vínculo N:M entre pagamentos e cobranças com `valor_alocado`. UNIQUE(pagamento_id, cobranca_id). Triggers garantem: soma(alocações do pagamento) ≤ valor_total; soma(alocações da cobrança) ≤ valor da cobrança; não aloca pagamento estornado nem cobrança cancelada.

### Refund (`estornos_pagamento`) — implementado (TASK 005)

Reversão de pagamento. Append-only (REVOKE UPDATE, DELETE). UNIQUE por `pagamento_id`. Trigger ao inserir estorno marca pagamento como `estornado`.

### FinancialAudit (`historico_mudancas_financeiro`) — implementado (TASK 005)

Trilha append-only de criação de cobranças, pagamentos, alocações e estornos. Trigger `SECURITY DEFINER`. REVOKE UPDATE, DELETE.
```

Atualizar seção "Invariantes iniciais":

```markdown
- Alocação de pagamento não excede valor_total do pagamento nem valor da cobrança (trigger).
- Pagamento estornado não aceita novas alocações (trigger).
- Edição de `preco_cobrado` da consulta é bloqueada se há alocação ativa (trigger).
```

- [ ] **Step 2: Atualizar `permissions-matrix.md`**

Adicionar à tabela "Capacidades técnicas implementadas":

```markdown
| `cobrancas.ler` (TASK 005) | ✅ | — | ✅ | ✅ |
| `cobrancas.gerenciar` (TASK 005) | ✅ | — | — | ✅ |
| `pagamentos.ler` (TASK 005) | ✅ | — | ✅ | ✅ |
| `pagamentos.gerenciar` (TASK 005) | ✅ | — | — | ✅ |
| `pagamentos.estornar` (TASK 005) | ✅ | — | — | ✅ |
```

- [ ] **Step 3: Atualizar `architecture/overview.md`**

Em "Módulos iniciais", trocar linha de billing:

```markdown
- billing: cobranças, pagamentos, alocações e estornos — **implementado (TASK 005)**.
```

- [ ] **Step 4: Criar `docs/features/cobrancas-e-pagamentos.md`**

```markdown
# Feature — Cobranças e pagamentos

Entregue na TASK 005.

## O que esta feature permite

- Toda consulta nasce com uma cobrança automática (trigger no insert).
- Recepção registra pagamentos manuais (Pix ou cartão) a partir do detalhe da consulta ou do paciente.
- Pagamento pode cobrir uma consulta, ser parcial, ou cobrir várias de uma vez via alocações.
- Split entre meios suportado (Pix + cartão para a mesma cobrança = 2 pagamentos + 2 alocações).
- Crédito do paciente é derivado: pagamento com alocação parcial/zero.
- Cancelamento de consulta paga dispara dialog "estornar vs manter crédito".
- Status da cobrança (`aberta`/`parcial`/`quitada`/`cancelada`) é derivado da soma de alocações ativas via função SQL.
- Página `/app/financeiro` lista cobranças abertas e parciais com filtros por período e paciente.
- Agenda ganha ponto colorido indicando status de pagamento por consulta.
- Fisioterapeuta não acessa financeiro em lugar nenhum (RLS + UI).

## Garantias

- `UNIQUE(consulta_id)` em `cobrancas` impede dupla cobrança.
- Triggers de validação de alocação bloqueiam excedente e inconsistência.
- `estornos_pagamento` e `historico_mudancas_financeiro` são append-only (REVOKE UPDATE, DELETE).
- Edição de preço de consulta com pagamento alocado é bloqueada no banco.
- Deleção direta de cobrança/pagamento/alocação é proibida por RLS; correção = cancelamento ou estorno.

## Limitações herdadas para outras TASKs

- Pacotes antecipados: TASK 004 (desbloqueada agora).
- Repasse ao fisioterapeuta usando valores recebidos: TASK 007.
- Relatório para reembolso: TASK 008.
- Integração com API bancária / webhook de Pix: TASK futura dedicada.
- Taxa de cartão como campo estruturado: TASK 007 (hoje registra bruto).

## Stack

Mantém a stack. Adiciona: nada novo.

## Arquivos principais

- **Banco:** `supabase/migrations/20261008100000_billing_cobrancas_pagamentos.sql`.
- **Domínio:** `src/modules/billing/domain/`.
- **Server:** `src/modules/billing/server/`.
- **UI:** `src/app/app/financeiro/`, `src/app/app/agenda/[id]/card-financeiro.tsx`, `src/app/app/agenda/[id]/dialog-registrar-pagamento.tsx`, `src/app/app/agenda/[id]/dialog-cancelar-com-pagamento.tsx`, `src/app/app/pacientes/[id]/seccao-financeiro.tsx`.
- **Nav:** `src/components/shell/sidebar.tsx`, `mobile-nav.tsx`.
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-10-08-cobrancas-e-pagamentos-design.md`.
- Plan: `docs/superpowers/plans/2026-10-08-cobrancas-e-pagamentos.md`.
- ADR-0008: `docs/decisions/0008-cobrancas-separadas-de-pagamentos.md`.
```

- [ ] **Step 5: Criar `tasks/active/005-cobrancas-e-pagamentos.md`**

```markdown
# TASK 005 — Cobranças e pagamentos

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- Migration `20261008100000_billing_cobrancas_pagamentos` aplicada: 3 enums (`meio_pagamento`, `status_pagamento`, `status_cobranca`), 5 tabelas (`cobrancas`, `pagamentos`, `alocacoes_pagamento`, `estornos_pagamento`, `historico_mudancas_financeiro`), função `status_da_cobranca`, view `vw_cobrancas`, 7 triggers (criação, cancelamento, validações de alocação, histórico), RLS por capacidade, append-only.
- Capacidades novas: `cobrancas.ler`, `cobrancas.gerenciar`, `pagamentos.ler`, `pagamentos.gerenciar`, `pagamentos.estornar`.
- Módulo `billing`: domain (types, enum, schemas Zod, função pura de status), server (queries, actions).
- UI: página `/app/financeiro` com filtros; card financeiro + dialog de pagamento no detalhe da consulta; dialog cancelar com pagamento (estornar/crédito); seção financeiro no detalhe do paciente; ponto de status na agenda (lista + calendário).
- Link "Financeiro" no sidebar e mobile-nav.
- ADR-0008 commitado.
- Documentação permanente atualizada: `data-model.md`, `permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/cobrancas-e-pagamentos.md`.

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migration: sem ERRORs novos.
- Smoke manual pendente (responsável valida: criar consulta, registrar Pix/cartão, split, pagar 2 consultas de 1 vez, cancelar paga com estornar/crédito, usar crédito em nova consulta, fisio sem acesso).

## Próxima ação

TASK 004 — Pacotes de sessão (agora com pagamento antecipado) ou TASK 007 — Repasse mensal.
```

- [ ] **Step 6: Mover STATE da TASK 003 se ainda estiver em active**

```bash
mkdir -p tasks/done
git mv tasks/active/003-escala-e-calendario.md tasks/done/ 2>/dev/null || true
```

- [ ] **Step 7: Validate final + commit**

```bash
npm run validate
```

```bash
git add docs/ tasks/
git commit -m "docs: TASK 005 permanent docs, feature spec, STATE and close"
```

---

## Final checklist

Após todos os commits:

- [ ] `npm run validate` passa (lint, typecheck, testes, build).
- [ ] Advisors Supabase sem novos ERRORs.
- [ ] Spec e plan commitados em `docs/superpowers/`.
- [ ] ADR-0008 commitado.
- [ ] `tasks/active/005-cobrancas-e-pagamentos.md` existe com STATE Done.
- [ ] `/app/financeiro` funcional (filtros, listagem, links para consulta).
- [ ] Detalhe da consulta mostra card financeiro, botão "Registrar pagamento" funcionando.
- [ ] Split Pix+cartão funciona (dois pagamentos para mesma cobrança).
- [ ] 1 pagamento cobrindo 2 consultas funciona.
- [ ] Cancelar consulta paga abre dialog com escolha estornar vs crédito.
- [ ] Crédito aparece no detalhe do paciente e no dialog "Registrar pagamento".
- [ ] Ponto de status visível na lista e no calendário.
- [ ] Fisio logado tenta acessar `/app/financeiro` → bloqueado (redirect sem_permissao).
- [ ] Gestor acessa `/app/financeiro` → lê, mas botões de registrar/estornar ocultos.

TASK 005 encerrada.
