-- TASK 005 — Billing: cobranças, pagamentos, alocações e estornos
-- Enums, tabelas, função de status, view, triggers e RLS.

-- =========================================================
-- Enums
-- =========================================================
create type public.meio_pagamento as enum ('pix', 'cartao');
create type public.status_pagamento as enum ('ativo', 'estornado');
create type public.status_cobranca as enum ('aberta', 'parcial', 'quitada', 'cancelada');

-- =========================================================
-- Tabela: cobrancas
-- =========================================================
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

-- =========================================================
-- Tabela: pagamentos
-- =========================================================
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

-- =========================================================
-- Tabela: alocacoes_pagamento
-- =========================================================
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

-- =========================================================
-- Tabela: estornos_pagamento (append-only)
-- =========================================================
create table public.estornos_pagamento (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null unique references public.pagamentos(id) on delete restrict,
  motivo text,
  estornado_em timestamptz not null default now(),
  estornado_por uuid references auth.users(id)
);

-- =========================================================
-- Tabela: historico_mudancas_financeiro (append-only)
-- =========================================================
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

-- =========================================================
-- Função: status derivado da cobrança
-- =========================================================
create or replace function public.status_da_cobranca(p_cobranca_id uuid)
returns public.status_cobranca
language sql
stable
set search_path = public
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
    when (select total from aloc) >= (select valor from c) then 'quitada'::public.status_cobranca
    when (select cancelada_em is not null from c) and (select total from aloc) = 0 then 'cancelada'::public.status_cobranca
    when (select total from aloc) > 0 then 'parcial'::public.status_cobranca
    else 'aberta'::public.status_cobranca
  end;
$$;

-- =========================================================
-- View: cobranças com status + total alocado
-- =========================================================
create or replace view public.vw_cobrancas
with (security_invoker = true)
as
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

-- =========================================================
-- Trigger: criar cobrança automaticamente ao inserir consulta
-- =========================================================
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

-- =========================================================
-- Trigger: cancelar cobrança quando consulta vira cancelada/falta sem alocação
-- =========================================================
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
      update public.cobrancas set cancelada_em = now(), atualizado_em = now() where id = v_cobranca_id;
    end if;
    -- Se há alocação, a secretária resolve via UI (estornar/manter crédito).
  end if;
  return new;
end;
$$;

create trigger cancelar_cobranca_quando_consulta_cancelada
after update of status on public.consultas
for each row execute function public.trg_cancelar_cobranca_se_consulta_cancelada();

-- =========================================================
-- Trigger: bloquear edição de preco_cobrado se há alocação ativa
-- Também sincroniza cobranca.valor quando permitido.
-- =========================================================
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

-- =========================================================
-- Trigger: validar soma de alocações ≤ valor_total do pagamento
-- =========================================================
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

-- =========================================================
-- Trigger: validar soma de alocações ≤ valor da cobrança
-- =========================================================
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

-- =========================================================
-- Trigger: bloquear alocação em pagamento estornado
-- =========================================================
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

-- =========================================================
-- Trigger: bloquear alocação em cobrança cancelada
-- =========================================================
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

-- =========================================================
-- Trigger de histórico financeiro (SECURITY DEFINER, append-only)
-- =========================================================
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

-- =========================================================
-- Trigger: ao inserir estorno, marca pagamento como estornado
-- =========================================================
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

-- =========================================================
-- Append-only em estornos e histórico financeiro
-- =========================================================
revoke update, delete on public.estornos_pagamento from authenticated, anon, service_role;
revoke update, delete on public.historico_mudancas_financeiro from authenticated, anon, service_role;

-- Trigger functions não são chamáveis via RPC (padrão de hardening Supabase)
revoke execute on function public.trg_criar_cobranca_na_consulta() from public;
revoke execute on function public.trg_cancelar_cobranca_se_consulta_cancelada() from public;
revoke execute on function public.trg_bloquear_edicao_preco_com_alocacao() from public;
revoke execute on function public.trg_validar_soma_alocacoes_pagamento() from public;
revoke execute on function public.trg_validar_soma_alocacoes_cobranca() from public;
revoke execute on function public.trg_validar_pagamento_ativo() from public;
revoke execute on function public.trg_validar_cobranca_nao_cancelada() from public;
revoke execute on function public.trg_registrar_mudanca_financeiro() from public;
revoke execute on function public.trg_marcar_pagamento_estornado() from public;

-- =========================================================
-- RLS
-- =========================================================
alter table public.cobrancas enable row level security;
alter table public.pagamentos enable row level security;
alter table public.alocacoes_pagamento enable row level security;
alter table public.estornos_pagamento enable row level security;
alter table public.historico_mudancas_financeiro enable row level security;

-- Nota: policies usam tem_papel diretamente (padrão do projeto).
-- Mapeamento capacidade → papéis:
--   cobrancas.ler, pagamentos.ler, estornos.ler → recepcao + gestor + admin_tecnico
--   cobrancas.gerenciar, pagamentos.gerenciar, pagamentos.estornar → recepcao + admin_tecnico

-- Policies: cobrancas
create policy cobrancas_select on public.cobrancas for select
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

create policy cobrancas_insert on public.cobrancas for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy cobrancas_update on public.cobrancas for update
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- Policies: pagamentos
create policy pagamentos_select on public.pagamentos for select
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

create policy pagamentos_insert on public.pagamentos for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy pagamentos_update on public.pagamentos for update
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- Policies: alocacoes_pagamento
create policy alocacoes_select on public.alocacoes_pagamento for select
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

create policy alocacoes_insert on public.alocacoes_pagamento for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy alocacoes_delete on public.alocacoes_pagamento for delete
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- Policies: estornos_pagamento
create policy estornos_select on public.estornos_pagamento for select
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

create policy estornos_insert on public.estornos_pagamento for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- Policies: historico_mudancas_financeiro
create policy hist_fin_select on public.historico_mudancas_financeiro for select
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

-- Grant à view
grant select on public.vw_cobrancas to authenticated;
