-- Migration: ajustar ranges de turno + colunas master em pacientes.
--
-- Parte 1: pacientes.fisioterapeuta_master_id + percentual_master.
-- Nullable inicialmente — preenchido pela equipe antes do primeiro fechamento.
-- Parte 2: reescreve turno_do_horario com ranges reais da clínica:
--   manha 07:00–13:00 (inclusivo), tarde 13:01–20:00 (inclusivo).
--   noite deixa de ser alcançado por esta função mas permanece no enum.
-- Ver spec docs/superpowers/specs/2026-10-19-repasse-mensal-design.md e ADR-0012.

alter table public.pacientes
  add column fisioterapeuta_master_id uuid references public.fisioterapeutas(id) on delete restrict,
  add column percentual_master numeric(5,2) not null default 60.00
    check (percentual_master >= 0 and percentual_master <= 100);

comment on column public.pacientes.fisioterapeuta_master_id is
  'Fisioterapeuta dono (master) do paciente — recebe o percentual das consultas desse paciente. NULL permitido só até preenchimento pré-primeiro-fechamento.';
comment on column public.pacientes.percentual_master is
  'Percentual (0-100) do liquido da consulta destinado ao master. Snapshotado em itens_repasse no fechamento. Default 60; 50 em caso de indicação.';

create index idx_pacientes_master on public.pacientes (fisioterapeuta_master_id);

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
    when (hr * 60 + mi) between (7 * 60) and (13 * 60)      then 'manha'::public.turno
    when (hr * 60 + mi) between (13 * 60 + 1) and (20 * 60) then 'tarde'::public.turno
    else null::public.turno
  end
  from t;
$$;

comment on function public.turno_do_horario(timestamptz) is
  'Retorna qual turno (manha 07:00-13:00 / tarde 13:01-20:00) cobre o horario informado, ou NULL.';
