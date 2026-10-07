-- Migration: escala + modalidade de repasse (parte 1 — schema e triggers)
--
-- Introduz turnos_escala, enums turno + modalidade_repasse, campos de referencia
-- em fisioterapeutas, campos de modalidade em consultas, triggers de snapshot
-- e validacao. Ver spec em docs/superpowers/specs/2026-10-07-escala-e-calendario-design.md.
--
-- A segunda parte (atualizacao do trigger registrar_mudanca_consulta para usar o
-- novo valor de enum tipo_mudanca_consulta = 'modalidade_repasse') precisa vir em
-- migration separada porque Postgres nao permite usar valor de enum na mesma
-- transacao em que o valor foi adicionado via ALTER TYPE ADD VALUE.

create type public.turno as enum ('manha', 'tarde', 'noite');

comment on type public.turno is
  'Turnos operacionais fixos da clinica: manha 05-12h, tarde 13-17h, noite 18-23h.';

create type public.modalidade_repasse as enum ('turno', 'percentual');

comment on type public.modalidade_repasse is
  'Como o fisio e remunerado por uma consulta: turno (coberto pelo turno escalado) ou percentual (% da consulta).';

alter table public.fisioterapeutas
  add column valor_turno numeric(10,2) not null default 70.00
    check (valor_turno >= 0),
  add column percentual_consulta numeric(5,2) not null default 0
    check (percentual_consulta >= 0 and percentual_consulta <= 100);

comment on column public.fisioterapeutas.valor_turno is
  'Valor de referencia pago por turno escalado. Snapshotado em turnos_escala no momento da criacao.';

comment on column public.fisioterapeutas.percentual_consulta is
  'Percentual (0-100) do valor pago da consulta destinado ao fisio quando modalidade=percentual. Snapshotado em consultas.';

alter table public.consultas
  add column modalidade_repasse public.modalidade_repasse,
  add column percentual_snapshot numeric(5,2)
    check (percentual_snapshot is null or (percentual_snapshot >= 0 and percentual_snapshot <= 100)),
  add constraint consultas_modalidade_requer_fisio check (
    modalidade_repasse is null or fisioterapeuta_id is not null
  ),
  add constraint consultas_percentual_requer_modalidade check (
    (modalidade_repasse = 'percentual' and percentual_snapshot is not null)
    or (modalidade_repasse is distinct from 'percentual' and percentual_snapshot is null)
  );

comment on column public.consultas.modalidade_repasse is
  'Como esta consulta especifica paga o fisio. NULL quando consulta nao tem fisio atribuido.';

comment on column public.consultas.percentual_snapshot is
  'Snapshot do percentual_consulta do fisio no momento da atribuicao. Preenchido apenas quando modalidade=percentual.';

create table public.turnos_escala (
  id                     uuid           primary key default gen_random_uuid(),
  fisioterapeuta_id      uuid           not null references public.fisioterapeutas(id) on delete restrict,
  data                   date           not null,
  turno                  public.turno   not null,
  valor_turno_snapshot   numeric(10,2)  not null check (valor_turno_snapshot >= 0),
  criado_em              timestamptz    not null default now(),
  criado_por             uuid           references auth.users(id) on delete set null,
  atualizado_em          timestamptz    not null default now(),
  atualizado_por         uuid           references auth.users(id) on delete set null,
  constraint turnos_escala_unico_por_dia_turno unique (fisioterapeuta_id, data, turno)
);

comment on table public.turnos_escala is
  'Escalacao de fisioterapeutas em turnos fixos. Turno escalado = turno pago, independente de consultas.';

create index idx_turnos_escala_data on public.turnos_escala (data, turno);
create index idx_turnos_escala_fisio on public.turnos_escala (fisioterapeuta_id, data);

alter table public.turnos_escala enable row level security;

create type public.tipo_mudanca_turno as enum ('criacao', 'exclusao');

create table public.historico_mudancas_turno (
  id              uuid                            primary key default gen_random_uuid(),
  turno_id        uuid                            not null,
  tipo_mudanca    public.tipo_mudanca_turno       not null,
  dados           jsonb                           not null,
  alterado_em     timestamptz                     not null default now(),
  alterado_por    uuid                            references auth.users(id) on delete set null
);

comment on table public.historico_mudancas_turno is
  'Trilha append-only de criacao e exclusao de turnos. Escrita apenas via trigger.';

create index idx_historico_turno on public.historico_mudancas_turno (turno_id, alterado_em desc);

alter table public.historico_mudancas_turno enable row level security;

create or replace function public.turno_do_horario(h timestamptz)
returns public.turno
language sql
immutable
set search_path = public
as $$
  select case
    when extract(hour from h at time zone 'America/Sao_Paulo') between 5 and 11 then 'manha'::public.turno
    when extract(hour from h at time zone 'America/Sao_Paulo') between 13 and 16 then 'tarde'::public.turno
    when extract(hour from h at time zone 'America/Sao_Paulo') between 18 and 22 then 'noite'::public.turno
    else null::public.turno
  end;
$$;

comment on function public.turno_do_horario(timestamptz) is
  'Retorna qual turno (manha/tarde/noite) cobre o horario informado, ou NULL se fora de qualquer turno.';

revoke execute on function public.turno_do_horario(timestamptz) from public;
grant  execute on function public.turno_do_horario(timestamptz) to authenticated;

create or replace function public.aplicar_snapshot_valor_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_valor numeric(10,2);
begin
  select valor_turno into v_valor
    from public.fisioterapeutas
    where id = new.fisioterapeuta_id;

  if v_valor is null then
    raise exception 'fisioterapeuta_nao_encontrado';
  end if;

  new.valor_turno_snapshot = v_valor;
  return new;
end;
$$;

create trigger turnos_escala_snapshot_valor
  before insert on public.turnos_escala
  for each row execute function public.aplicar_snapshot_valor_turno();

revoke execute on function public.aplicar_snapshot_valor_turno() from public, anon, authenticated;

create or replace function public.validar_modalidade_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_turno public.turno;
  v_existe boolean;
begin
  if new.modalidade_repasse is distinct from 'turno' then
    return new;
  end if;

  if new.fisioterapeuta_id is null then
    raise exception 'modalidade_turno_sem_fisio';
  end if;

  v_turno := public.turno_do_horario(new.inicio_em);
  if v_turno is null then
    raise exception 'modalidade_turno_fora_de_horario';
  end if;

  select exists(
    select 1 from public.turnos_escala
    where fisioterapeuta_id = new.fisioterapeuta_id
      and data = (new.inicio_em at time zone 'America/Sao_Paulo')::date
      and turno = v_turno
  ) into v_existe;

  if not v_existe then
    raise exception 'modalidade_turno_sem_turno';
  end if;

  return new;
end;
$$;

create trigger consultas_valida_modalidade_turno
  before insert or update on public.consultas
  for each row execute function public.validar_modalidade_turno();

revoke execute on function public.validar_modalidade_turno() from public, anon, authenticated;

create or replace function public.registrar_mudanca_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  autor uuid := (select auth.uid());
begin
  if TG_OP = 'INSERT' then
    insert into public.historico_mudancas_turno (turno_id, tipo_mudanca, dados, alterado_por)
    values (new.id, 'criacao', to_jsonb(new), autor);
    return new;
  end if;

  if TG_OP = 'DELETE' then
    insert into public.historico_mudancas_turno (turno_id, tipo_mudanca, dados, alterado_por)
    values (old.id, 'exclusao', to_jsonb(old), autor);
    return old;
  end if;

  return null;
end;
$$;

create trigger turnos_escala_registrar_mudanca
  after insert or delete on public.turnos_escala
  for each row execute function public.registrar_mudanca_turno();

revoke execute on function public.registrar_mudanca_turno() from public, anon, authenticated;

alter type public.tipo_mudanca_consulta add value if not exists 'modalidade_repasse';

create policy "turnos_escala_select_amplo"
  on public.turnos_escala for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

create policy "turnos_escala_select_proprio"
  on public.turnos_escala for select to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  );

create policy "turnos_escala_insert"
  on public.turnos_escala for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "turnos_escala_update"
  on public.turnos_escala for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "turnos_escala_delete"
  on public.turnos_escala for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "historico_turno_select"
  on public.historico_mudancas_turno for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke update, delete on public.historico_mudancas_turno from anon, authenticated;
