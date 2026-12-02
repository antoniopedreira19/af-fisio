-- Migration: tabela usuarios_app para flags de aplicação por usuário.
--
-- Hoje nasce para controlar troca obrigatória de senha no primeiro login:
-- fisio criado pela equipe recebe senha provisória e precisa trocar antes
-- de usar o sistema. Usuários existentes são semeados com
-- precisa_trocar_senha = false para não receberem o modal.
--
-- Mantemos separado de usuarios_papeis (1 user → N papéis) para esta ser
-- 1 user → 1 linha de flags. RLS: cada usuário só vê e altera a sua.

create table public.usuarios_app (
  usuario_id              uuid        primary key references auth.users(id) on delete cascade,
  precisa_trocar_senha    boolean     not null default true,
  senha_definida_em       timestamptz,
  criado_em               timestamptz not null default now(),
  atualizado_em           timestamptz not null default now()
);

comment on table public.usuarios_app is
  'Flags de aplicação por usuário autenticado (ex.: primeiro login).';
comment on column public.usuarios_app.precisa_trocar_senha is
  'True quando o usuário recebeu senha provisória e ainda não trocou. Checado em todo acesso autenticado.';
comment on column public.usuarios_app.senha_definida_em is
  'Última vez que o usuário trocou a senha pelo próprio fluxo (não nulo após trocar).';

create index idx_usuarios_app_precisa_trocar
  on public.usuarios_app (precisa_trocar_senha)
  where precisa_trocar_senha;

alter table public.usuarios_app enable row level security;

-- Cada usuário lê a própria linha.
create policy usuarios_app_select_propria on public.usuarios_app
  for select to authenticated
  using (usuario_id = auth.uid());

-- Cada usuário atualiza a própria linha (fluxo de troca de senha chama update).
create policy usuarios_app_update_propria on public.usuarios_app
  for update to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());

-- Inserts só via service role (server action admin).
-- Delete só via cascade do auth.users.

create or replace function public.trg_atualizar_atualizado_em_usuarios_app()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger usuarios_app_atualizar_atualizado_em
  before update on public.usuarios_app
  for each row execute function public.trg_atualizar_atualizado_em_usuarios_app();

-- Seed: todos os usuários existentes já passaram do primeiro login.
insert into public.usuarios_app (usuario_id, precisa_trocar_senha, senha_definida_em)
select u.id, false, u.created_at from auth.users u
on conflict (usuario_id) do nothing;
