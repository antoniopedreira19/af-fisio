-- Migration: fundacao_agenda
--
-- Introduz as tabelas, enums, policies, triggers e funcao helper da TASK 002:
-- pacientes, servicos, fisioterapeutas, consultas, historico_mudancas_consulta,
-- idempotencia_mutacoes. Ver spec em docs/superpowers/specs/2026-10-06-agenda-minima-design.md.

begin;

-- ============================================================================
-- Extensoes
-- ============================================================================

create extension if not exists btree_gist;

-- ============================================================================
-- Enums
-- ============================================================================

create type public.status_consulta as enum (
  'agendada',
  'confirmada',
  'concluida',
  'cancelada',
  'falta'
);

comment on type public.status_consulta is
  'Status operacionais da consulta. Remarcar e mudanca de data, nao status.';

create type public.tipo_mudanca_consulta as enum (
  'criacao',
  'status',
  'remarcacao',
  'atribuicao_fisio'
);

comment on type public.tipo_mudanca_consulta is
  'Classifica o tipo de mudanca no historico de consulta.';

-- ============================================================================
-- Tabela: pacientes
-- ============================================================================

create table public.pacientes (
  id                     uuid         primary key default gen_random_uuid(),
  nome_completo          text         not null check (char_length(nome_completo) between 1 and 200),
  telefone               text         not null check (char_length(telefone) between 1 and 40),
  email                  text         check (email is null or char_length(email) between 3 and 254),
  cpf                    text         check (cpf is null or cpf ~ '^[0-9]{11}$'),
  data_nascimento        date,
  nome_responsavel       text         check (nome_responsavel is null or char_length(nome_responsavel) between 1 and 200),
  telefone_responsavel   text         check (telefone_responsavel is null or char_length(telefone_responsavel) between 1 and 40),
  endereco_logradouro    text,
  endereco_numero        text,
  endereco_complemento   text,
  endereco_bairro        text,
  endereco_cidade        text,
  endereco_uf            char(2),
  endereco_cep           text,
  observacoes            text,
  ativo                  boolean      not null default true,
  criado_em              timestamptz  not null default now(),
  criado_por             uuid         references auth.users(id) on delete set null,
  atualizado_em          timestamptz  not null default now(),
  atualizado_por         uuid         references auth.users(id) on delete set null
);

comment on table public.pacientes is 'Pacientes atendidos pela clinica.';

create unique index pacientes_cpf_unico on public.pacientes (cpf) where cpf is not null;
create index idx_pacientes_nome on public.pacientes using gin (to_tsvector('portuguese', nome_completo));
create index idx_pacientes_telefone on public.pacientes (telefone);
create index idx_pacientes_ativo on public.pacientes (ativo) where ativo = true;

alter table public.pacientes enable row level security;

-- ============================================================================
-- Tabela: servicos
-- ============================================================================

create table public.servicos (
  id                uuid           primary key default gen_random_uuid(),
  nome              text           not null unique check (char_length(nome) between 1 and 100),
  descricao         text,
  duracao_minutos   integer        not null check (duracao_minutos > 0 and duracao_minutos <= 480),
  preco             numeric(10,2)  not null check (preco >= 0),
  ativo             boolean        not null default true,
  criado_em         timestamptz    not null default now(),
  criado_por        uuid           references auth.users(id) on delete set null,
  atualizado_em     timestamptz    not null default now(),
  atualizado_por    uuid           references auth.users(id) on delete set null
);

comment on table public.servicos is 'Tipos de atendimento oferecidos.';

create index idx_servicos_ativo on public.servicos (ativo) where ativo = true;

alter table public.servicos enable row level security;

-- ============================================================================
-- Tabela: fisioterapeutas
-- ============================================================================

create table public.fisioterapeutas (
  id                      uuid         primary key default gen_random_uuid(),
  nome_completo           text         not null check (char_length(nome_completo) between 1 and 200),
  registro_profissional   text,
  email                   text,
  telefone                text,
  user_id                 uuid         references auth.users(id) on delete set null,
  ativo                   boolean      not null default true,
  criado_em               timestamptz  not null default now(),
  criado_por              uuid         references auth.users(id) on delete set null,
  atualizado_em           timestamptz  not null default now(),
  atualizado_por          uuid         references auth.users(id) on delete set null
);

comment on table public.fisioterapeutas is 'Profissionais que atendem na clinica.';

create unique index fisioterapeutas_user_id_unico on public.fisioterapeutas (user_id) where user_id is not null;
create index idx_fisioterapeutas_ativo on public.fisioterapeutas (ativo) where ativo = true;

alter table public.fisioterapeutas enable row level security;

-- ============================================================================
-- Funcao auxiliar: fisioterapeuta_do_usuario_atual
-- ============================================================================

create or replace function public.fisioterapeuta_do_usuario_atual()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.fisioterapeutas
  where user_id = (select auth.uid()) and ativo = true
  limit 1;
$$;

comment on function public.fisioterapeuta_do_usuario_atual() is
  'Retorna o id do fisioterapeuta vinculado ao usuario autenticado, ou null.';

revoke execute on function public.fisioterapeuta_do_usuario_atual() from public;
revoke execute on function public.fisioterapeuta_do_usuario_atual() from anon;
grant  execute on function public.fisioterapeuta_do_usuario_atual() to   authenticated;

-- ============================================================================
-- Tabela: consultas
-- ============================================================================

create table public.consultas (
  id                     uuid                      primary key default gen_random_uuid(),
  paciente_id            uuid                      not null references public.pacientes(id) on delete restrict,
  servico_id             uuid                      not null references public.servicos(id) on delete restrict,
  fisioterapeuta_id      uuid                      references public.fisioterapeutas(id) on delete restrict,
  inicio_em              timestamptz               not null,
  fim_em                 timestamptz               not null,
  status                 public.status_consulta    not null default 'agendada',
  observacoes            text,
  preco_cobrado          numeric(10,2)             not null check (preco_cobrado >= 0),
  concluida_em           timestamptz,
  cancelada_em           timestamptz,
  criado_em              timestamptz               not null default now(),
  criado_por             uuid                      references auth.users(id) on delete set null,
  atualizado_em          timestamptz               not null default now(),
  atualizado_por         uuid                      references auth.users(id) on delete set null,
  constraint consultas_horario_valido check (fim_em > inicio_em),
  constraint consultas_concluida_tem_fisio check (
    status <> 'concluida' or fisioterapeuta_id is not null
  ),
  constraint consultas_sem_sobreposicao exclude using gist (
    fisioterapeuta_id with =,
    tstzrange(inicio_em, fim_em) with &&
  ) where (fisioterapeuta_id is not null and status not in ('cancelada', 'falta'))
);

comment on table public.consultas is
  'Compromissos marcados. Status operacional, nao financeiro.';

create index idx_consultas_inicio on public.consultas (inicio_em);
create index idx_consultas_paciente on public.consultas (paciente_id);
create index idx_consultas_fisioterapeuta on public.consultas (fisioterapeuta_id) where fisioterapeuta_id is not null;
create index idx_consultas_status on public.consultas (status);

alter table public.consultas enable row level security;

-- ============================================================================
-- Tabela: historico_mudancas_consulta
-- ============================================================================

create table public.historico_mudancas_consulta (
  id                         uuid                          primary key default gen_random_uuid(),
  consulta_id                uuid                          not null references public.consultas(id) on delete cascade,
  tipo_mudanca               public.tipo_mudanca_consulta  not null,
  status_anterior            public.status_consulta,
  status_novo                public.status_consulta,
  inicio_anterior            timestamptz,
  inicio_novo                timestamptz,
  fim_anterior               timestamptz,
  fim_novo                   timestamptz,
  fisioterapeuta_anterior    uuid,
  fisioterapeuta_novo        uuid,
  motivo                     text,
  alterado_em                timestamptz                   not null default now(),
  alterado_por               uuid                          references auth.users(id) on delete set null
);

comment on table public.historico_mudancas_consulta is
  'Trilha append-only de mudancas em consultas. Escrita apenas via trigger.';

create index idx_historico_consulta on public.historico_mudancas_consulta (consulta_id, alterado_em desc);
create index idx_historico_tipo on public.historico_mudancas_consulta (tipo_mudanca, alterado_em desc);

alter table public.historico_mudancas_consulta enable row level security;

-- ============================================================================
-- Tabela: idempotencia_mutacoes
-- ============================================================================

create table public.idempotencia_mutacoes (
  chave        uuid         primary key,
  usuario_id   uuid         not null references auth.users(id) on delete cascade,
  resultado    jsonb        not null,
  criado_em    timestamptz  not null default now()
);

comment on table public.idempotencia_mutacoes is
  'Deduplicacao de mutacoes por chave. TTL 24h.';

create index idx_idempotencia_criado on public.idempotencia_mutacoes (criado_em);

alter table public.idempotencia_mutacoes enable row level security;

-- ============================================================================
-- Trigger: atualizar_atualizado_em
-- ============================================================================

create or replace function public.atualizar_atualizado_em()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

create trigger pacientes_atualizar_atualizado_em
  before update on public.pacientes
  for each row execute function public.atualizar_atualizado_em();

create trigger servicos_atualizar_atualizado_em
  before update on public.servicos
  for each row execute function public.atualizar_atualizado_em();

create trigger fisioterapeutas_atualizar_atualizado_em
  before update on public.fisioterapeutas
  for each row execute function public.atualizar_atualizado_em();

create trigger consultas_atualizar_atualizado_em
  before update on public.consultas
  for each row execute function public.atualizar_atualizado_em();

-- ============================================================================
-- Trigger: aplicar_timestamps_status_consulta
-- ============================================================================

create or replace function public.aplicar_timestamps_status_consulta()
returns trigger
language plpgsql
as $$
begin
  if TG_OP = 'INSERT' then
    if new.status = 'concluida' then new.concluida_em = now(); end if;
    if new.status = 'cancelada' then new.cancelada_em = now(); end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'concluida' and old.status <> 'concluida' then
      new.concluida_em = now();
    elsif old.status = 'concluida' and new.status <> 'concluida' then
      new.concluida_em = null;
    end if;

    if new.status = 'cancelada' and old.status <> 'cancelada' then
      new.cancelada_em = now();
    elsif old.status = 'cancelada' and new.status <> 'cancelada' then
      new.cancelada_em = null;
    end if;
  end if;

  return new;
end;
$$;

create trigger consultas_timestamps_status
  before insert or update on public.consultas
  for each row execute function public.aplicar_timestamps_status_consulta();

-- ============================================================================
-- Trigger: registrar_mudanca_consulta (auditoria)
-- ============================================================================

create or replace function public.registrar_mudanca_consulta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  autor uuid := (select auth.uid());
begin
  if TG_OP = 'INSERT' then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca, status_novo,
      fisioterapeuta_novo, inicio_novo, fim_novo,
      alterado_por
    ) values (
      new.id, 'criacao', new.status,
      new.fisioterapeuta_id, new.inicio_em, new.fim_em,
      autor
    );
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca, status_anterior, status_novo, alterado_por
    ) values (
      new.id, 'status', old.status, new.status, autor
    );
  end if;

  if (new.inicio_em is distinct from old.inicio_em)
     or (new.fim_em is distinct from old.fim_em) then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca,
      inicio_anterior, inicio_novo, fim_anterior, fim_novo,
      alterado_por
    ) values (
      new.id, 'remarcacao',
      old.inicio_em, new.inicio_em, old.fim_em, new.fim_em,
      autor
    );
  end if;

  if new.fisioterapeuta_id is distinct from old.fisioterapeuta_id then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca,
      fisioterapeuta_anterior, fisioterapeuta_novo,
      alterado_por
    ) values (
      new.id, 'atribuicao_fisio',
      old.fisioterapeuta_id, new.fisioterapeuta_id,
      autor
    );
  end if;

  return new;
end;
$$;

revoke execute on function public.registrar_mudanca_consulta() from public, anon, authenticated;

create trigger consultas_registrar_mudanca
  after insert or update on public.consultas
  for each row execute function public.registrar_mudanca_consulta();

-- ============================================================================
-- Policies RLS
-- ============================================================================

-- pacientes
create policy "pacientes_select" on public.pacientes
  for select to authenticated
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('fisioterapeuta')
    or public.tem_papel('gestor')
  );

create policy "pacientes_insert" on public.pacientes
  for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "pacientes_update" on public.pacientes
  for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "pacientes_delete" on public.pacientes
  for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- servicos
create policy "servicos_select" on public.servicos
  for select to authenticated using (true);

create policy "servicos_insert" on public.servicos
  for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "servicos_update" on public.servicos
  for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "servicos_delete" on public.servicos
  for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- fisioterapeutas
create policy "fisioterapeutas_select" on public.fisioterapeutas
  for select to authenticated using (true);

create policy "fisioterapeutas_insert" on public.fisioterapeutas
  for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "fisioterapeutas_update" on public.fisioterapeutas
  for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "fisioterapeutas_delete" on public.fisioterapeutas
  for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- consultas
create policy "consultas_select_amplo" on public.consultas
  for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor'));

create policy "consultas_select_proprias" on public.consultas
  for select to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  );

create policy "consultas_insert" on public.consultas
  for insert to authenticated
  with check (public.tem_papel('recepcao'));

create policy "consultas_update_recepcao" on public.consultas
  for update to authenticated
  using (public.tem_papel('recepcao'))
  with check (public.tem_papel('recepcao'));

create policy "consultas_update_status_proprio_fisio" on public.consultas
  for update to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  )
  with check (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  );

create policy "consultas_delete" on public.consultas
  for delete to authenticated
  using (public.tem_papel('recepcao'));

-- historico_mudancas_consulta: somente leitura por recepcao/gestor; writes bloqueados
create policy "historico_consulta_select" on public.historico_mudancas_consulta
  for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor'));

-- idempotencia_mutacoes: cada usuario le/escreve as proprias
create policy "idempotencia_select_proprio" on public.idempotencia_mutacoes
  for select to authenticated
  using (usuario_id = (select auth.uid()));

create policy "idempotencia_insert_proprio" on public.idempotencia_mutacoes
  for insert to authenticated
  with check (usuario_id = (select auth.uid()));

-- ============================================================================
-- Append-only: revogar UPDATE/DELETE em tabelas de auditoria/historico
-- ============================================================================

revoke update, delete on public.historico_mudancas_consulta from anon, authenticated;
revoke update, delete on public.eventos_auditoria_acesso    from anon, authenticated;

commit;
