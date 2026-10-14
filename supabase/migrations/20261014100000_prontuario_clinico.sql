-- TASK 006 — Prontuário clínico e evoluções

-- =========================================================
-- Prontuários (1 por paciente)
-- =========================================================
create table public.prontuarios (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null unique references public.pacientes(id) on delete restrict,
  corpo text not null default '' check (char_length(corpo) <= 50000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users(id)
);
create index idx_prontuarios_paciente on public.prontuarios(paciente_id);

-- =========================================================
-- Evoluções (1 por consulta concluída)
-- =========================================================
create table public.evolucoes (
  id uuid primary key default gen_random_uuid(),
  consulta_id uuid not null unique references public.consultas(id) on delete restrict,
  autor_id uuid references public.fisioterapeutas(id) on delete restrict,
  corpo text not null default '' check (char_length(corpo) <= 10000),
  removido_em timestamptz,
  removido_por uuid references auth.users(id),
  motivo_remocao text check (char_length(motivo_remocao) <= 500),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index idx_evolucoes_consulta on public.evolucoes(consulta_id);
create index idx_evolucoes_autor on public.evolucoes(autor_id);

-- =========================================================
-- Histórico de edições do prontuário (append-only)
-- =========================================================
create table public.historico_mudancas_prontuario (
  id uuid primary key default gen_random_uuid(),
  prontuario_id uuid not null references public.prontuarios(id),
  autor_id uuid references auth.users(id),
  corpo_anterior text not null,
  alterado_em timestamptz not null default now()
);
create index idx_hist_pront_pront on public.historico_mudancas_prontuario(prontuario_id);

-- =========================================================
-- Histórico de edições de evolução (append-only, com acao)
-- =========================================================
create table public.historico_mudancas_evolucao (
  id uuid primary key default gen_random_uuid(),
  evolucao_id uuid not null references public.evolucoes(id),
  autor_id uuid references auth.users(id),
  corpo_anterior text,
  acao text not null check (acao in ('editou', 'removeu', 'restaurou')),
  alterado_em timestamptz not null default now()
);
create index idx_hist_evol_evol on public.historico_mudancas_evolucao(evolucao_id);

-- =========================================================
-- Auditoria LGPD de leitura de prontuário (append-only)
-- =========================================================
create table public.eventos_leitura_prontuario (
  id uuid primary key default gen_random_uuid(),
  prontuario_id uuid not null references public.prontuarios(id),
  leitor_id uuid references auth.users(id),
  lido_em timestamptz not null default now()
);
create index idx_eventos_leitura_pront on public.eventos_leitura_prontuario(prontuario_id);
create index idx_eventos_leitura_leitor on public.eventos_leitura_prontuario(leitor_id);

-- =========================================================
-- Trigger: criar prontuário automaticamente ao inserir paciente
-- =========================================================
create or replace function public.trg_criar_prontuario_na_insercao_paciente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.prontuarios (paciente_id, atualizado_por)
  values (new.id, auth.uid())
  on conflict (paciente_id) do nothing;
  return new;
end;
$$;

create trigger criar_prontuario_na_insercao_paciente
after insert on public.pacientes
for each row execute function public.trg_criar_prontuario_na_insercao_paciente();

revoke execute on function public.trg_criar_prontuario_na_insercao_paciente() from anon, authenticated, public;

-- =========================================================
-- Trigger: criar evolução automaticamente quando consulta vira concluida
-- =========================================================
create or replace function public.trg_criar_evolucao_na_conclusao_consulta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'concluida' and old.status is distinct from 'concluida' then
    insert into public.evolucoes (consulta_id, autor_id)
    values (new.id, new.fisioterapeuta_id)
    on conflict (consulta_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger criar_evolucao_na_conclusao_consulta
after update of status on public.consultas
for each row execute function public.trg_criar_evolucao_na_conclusao_consulta();

revoke execute on function public.trg_criar_evolucao_na_conclusao_consulta() from anon, authenticated, public;

-- =========================================================
-- Trigger: histórico ANTES de UPDATE em prontuarios
-- =========================================================
create or replace function public.trg_historico_prontuario_antes_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.corpo is distinct from old.corpo then
    insert into public.historico_mudancas_prontuario (
      prontuario_id, autor_id, corpo_anterior
    ) values (
      old.id, auth.uid(), old.corpo
    );
    new.atualizado_em := now();
    new.atualizado_por := auth.uid();
  end if;
  return new;
end;
$$;

create trigger historico_prontuario_antes_update
before update on public.prontuarios
for each row execute function public.trg_historico_prontuario_antes_update();

revoke execute on function public.trg_historico_prontuario_antes_update() from anon, authenticated, public;

-- =========================================================
-- Trigger: histórico ANTES de UPDATE em evolucoes (acao derivada)
-- =========================================================
create or replace function public.trg_historico_evolucao_antes_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acao text;
begin
  if new.corpo is distinct from old.corpo then
    v_acao := 'editou';
  elsif new.removido_em is not null and old.removido_em is null then
    v_acao := 'removeu';
  elsif new.removido_em is null and old.removido_em is not null then
    v_acao := 'restaurou';
  else
    return new;
  end if;

  insert into public.historico_mudancas_evolucao (
    evolucao_id, autor_id, corpo_anterior, acao
  ) values (
    old.id, auth.uid(), old.corpo, v_acao
  );
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger historico_evolucao_antes_update
before update on public.evolucoes
for each row execute function public.trg_historico_evolucao_antes_update();

revoke execute on function public.trg_historico_evolucao_antes_update() from anon, authenticated, public;

-- =========================================================
-- Append-only em histórico e auditoria
-- =========================================================
revoke update, delete on public.historico_mudancas_prontuario from anon, authenticated, service_role;
revoke update, delete on public.historico_mudancas_evolucao from anon, authenticated, service_role;
revoke update, delete on public.eventos_leitura_prontuario from anon, authenticated, service_role;

-- =========================================================
-- RLS
-- =========================================================
alter table public.prontuarios enable row level security;
alter table public.evolucoes enable row level security;
alter table public.historico_mudancas_prontuario enable row level security;
alter table public.historico_mudancas_evolucao enable row level security;
alter table public.eventos_leitura_prontuario enable row level security;

-- Prontuários: SELECT
create policy prontuarios_select on public.prontuarios for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.paciente_id = prontuarios.paciente_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Prontuários: UPDATE
create policy prontuarios_update on public.prontuarios for update
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.paciente_id = prontuarios.paciente_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  )
  with check (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.paciente_id = prontuarios.paciente_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );
-- INSERT e DELETE negados (sem policy = negado)

-- Evoluções: SELECT (mesma lógica via consulta.paciente_id)
create policy evolucoes_select on public.evolucoes for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.id = evolucoes.consulta_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Evoluções: UPDATE (fisio só próprias; gestor/admin qualquer)
create policy evolucoes_update on public.evolucoes for update
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and autor_id = public.fisioterapeuta_do_usuario_atual()
    )
  )
  with check (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and autor_id = public.fisioterapeuta_do_usuario_atual()
    )
  );
-- INSERT e DELETE negados

-- Histórico de prontuário: SELECT
create policy hist_prontuario_select on public.historico_mudancas_prontuario for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.prontuarios p
        join public.consultas c on c.paciente_id = p.paciente_id
        where p.id = historico_mudancas_prontuario.prontuario_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Histórico de evolução: SELECT
create policy hist_evolucao_select on public.historico_mudancas_evolucao for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.evolucoes e
        join public.consultas c on c.id = e.consulta_id
        where e.id = historico_mudancas_evolucao.evolucao_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Eventos de leitura (LGPD): INSERT por quem lê; SELECT só gestor/admin
create policy eventos_leitura_insert on public.eventos_leitura_prontuario for insert
  with check (
    public.tem_papel('fisioterapeuta')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

create policy eventos_leitura_select on public.eventos_leitura_prontuario for select
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
