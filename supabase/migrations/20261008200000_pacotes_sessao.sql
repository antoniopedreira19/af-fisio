-- TASK 004 — Pacotes de sessão

-- =========================================================
-- Tabela: pacotes_sessao
-- =========================================================
create table public.pacotes_sessao (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.pacientes(id) on delete restrict,
  servico_id uuid not null references public.servicos(id) on delete restrict,
  fisioterapeuta_id uuid references public.fisioterapeutas(id) on delete restrict,
  quantidade_total int not null check (quantidade_total > 0),
  preco_por_sessao numeric(10,2) not null check (preco_por_sessao > 0),
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid references auth.users(id),
  atualizado_por uuid references auth.users(id)
);
create index idx_pacotes_paciente on public.pacotes_sessao(paciente_id);
create index idx_pacotes_fisio on public.pacotes_sessao(fisioterapeuta_id);

-- =========================================================
-- Coluna: consultas.pacote_id
-- =========================================================
alter table public.consultas
  add column pacote_id uuid references public.pacotes_sessao(id) on delete restrict;
create index idx_consultas_pacote on public.consultas(pacote_id);

-- =========================================================
-- Trigger: validar capacidade do pacote
-- =========================================================
create or replace function public.trg_validar_capacidade_pacote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vinculadas int;
  v_total int;
begin
  if new.pacote_id is null then
    return new;
  end if;

  -- Status terminais liberam vaga
  if new.status in ('cancelada', 'falta') then
    return new;
  end if;

  select quantidade_total into v_total
  from public.pacotes_sessao where id = new.pacote_id;

  if v_total is null then
    raise exception 'pacote_nao_encontrado: pacote_id % não existe', new.pacote_id;
  end if;

  select count(*) into v_vinculadas
  from public.consultas
  where pacote_id = new.pacote_id
    and status not in ('cancelada', 'falta')
    and (tg_op = 'INSERT' or id <> new.id);

  if v_vinculadas + 1 > v_total then
    raise exception 'pacote_esgotado: pacote de % sessões já tem % vinculadas', v_total, v_vinculadas;
  end if;

  return new;
end;
$$;

create trigger validar_capacidade_pacote
before insert or update of pacote_id, status on public.consultas
for each row execute function public.trg_validar_capacidade_pacote();

revoke execute on function public.trg_validar_capacidade_pacote() from anon, authenticated, public;

-- =========================================================
-- Trigger: aplicar preco_por_sessao snapshot no insert
-- =========================================================
create or replace function public.trg_aplicar_preco_pacote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_preco numeric(10,2);
begin
  if new.pacote_id is null then
    return new;
  end if;

  select preco_por_sessao into v_preco
  from public.pacotes_sessao where id = new.pacote_id;

  if v_preco is null then
    raise exception 'pacote_nao_encontrado: pacote_id % não existe', new.pacote_id;
  end if;

  new.preco_cobrado := v_preco;
  return new;
end;
$$;

create trigger aplicar_preco_pacote
before insert on public.consultas
for each row execute function public.trg_aplicar_preco_pacote();

revoke execute on function public.trg_aplicar_preco_pacote() from anon, authenticated, public;

-- =========================================================
-- Trigger: bloquear edição de preco_cobrado em consulta vinculada
-- =========================================================
create or replace function public.trg_bloquear_edicao_preco_pacote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.pacote_id is not null
     and new.preco_cobrado is distinct from old.preco_cobrado then
    raise exception 'preco_pacote_imutavel: preço de consulta vinculada a pacote é imutável; vem do pacote';
  end if;
  return new;
end;
$$;

create trigger bloquear_edicao_preco_pacote
before update of preco_cobrado on public.consultas
for each row execute function public.trg_bloquear_edicao_preco_pacote();

revoke execute on function public.trg_bloquear_edicao_preco_pacote() from anon, authenticated, public;

-- =========================================================
-- RLS
-- =========================================================
alter table public.pacotes_sessao enable row level security;

-- Policy inicial substituída em 20261009100000_pacotes_fix_rls_e_rpc_transacional.sql
-- para restringir fisio a pacotes com consulta vinculada ao próprio fisioterapeuta.
create policy pacotes_select on public.pacotes_sessao for select
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('fisioterapeuta')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

create policy pacotes_insert on public.pacotes_sessao for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- UPDATE e DELETE negados por default (sem policy = negado)
