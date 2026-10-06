-- Migration: identidade — papéis de usuário e auditoria de acesso
--
-- Introduz a fundação de autorização do AF Fisio conforme:
--   - docs/security/permissions-matrix.md
--   - docs/features/auth-access-slice.md
--   - docs/decisions/0003-authorization-approach.md
--
-- Convenções:
--   - identificadores de domínio em PT-BR snake_case sem acentos
--   - RLS deny-by-default; política "authenticated" sozinha é proibida
--   - escrita de eventos de auditoria ocorre server-side (service role),
--     por isso não há políticas INSERT/UPDATE/DELETE para o role authenticated
--     em eventos_auditoria_acesso nesta migration

begin;

-- ============================================================================
-- Enums
-- ============================================================================

create type public.papel_usuario as enum (
  'recepcao',
  'fisioterapeuta',
  'gestor',
  'admin_tecnico'
);

comment on type public.papel_usuario is
  'Papeis canonicos do MVP. Fonte autoritativa para autorizacao.';

create type public.tipo_evento_auditoria_acesso as enum (
  'login.sucesso',
  'login.falha',
  'logout',
  'acesso.negado'
);

comment on type public.tipo_evento_auditoria_acesso is
  'Tipos de eventos registrados na trilha de auditoria de acesso.';

-- ============================================================================
-- Tabela: usuarios_papeis
-- ============================================================================

create table public.usuarios_papeis (
  usuario_id    uuid                   not null references auth.users(id) on delete cascade,
  papel         public.papel_usuario   not null,
  concedido_em  timestamptz            not null default now(),
  concedido_por uuid                   references auth.users(id) on delete set null,
  primary key (usuario_id, papel)
);

comment on table public.usuarios_papeis is
  'Papeis atribuidos a cada usuario. Nunca derive papel de user_metadata.';

create index idx_usuarios_papeis_papel on public.usuarios_papeis (papel);

alter table public.usuarios_papeis enable row level security;

-- ============================================================================
-- Funcao auxiliar: tem_papel
--
-- SECURITY DEFINER para evitar recursao de RLS quando politicas consultam
-- usuarios_papeis sobre si mesma. search_path travado em public.
--
-- EXECUTE somente para authenticated: anon e PUBLIC nao podem invocar.
-- ============================================================================

create or replace function public.tem_papel(verificar_papel public.papel_usuario)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.usuarios_papeis
    where usuario_id = auth.uid()
      and papel      = verificar_papel
  );
$$;

comment on function public.tem_papel(public.papel_usuario) is
  'Retorna true se o usuario autenticado possui o papel informado. SECURITY DEFINER por desenho.';

revoke execute on function public.tem_papel(public.papel_usuario) from public;
revoke execute on function public.tem_papel(public.papel_usuario) from anon;
grant  execute on function public.tem_papel(public.papel_usuario) to   authenticated;

-- ============================================================================
-- Politicas RLS: usuarios_papeis
-- ============================================================================

-- SELECT: usuario pode ler os proprios papeis
create policy "usuarios_papeis_select_proprio"
  on public.usuarios_papeis
  for select
  to authenticated
  using (usuario_id = auth.uid());

-- SELECT: admin_tecnico pode ler todos os papeis
create policy "usuarios_papeis_select_admin_tecnico"
  on public.usuarios_papeis
  for select
  to authenticated
  using (public.tem_papel('admin_tecnico'));

-- INSERT: somente admin_tecnico, e deve registrar quem concedeu
create policy "usuarios_papeis_insert_admin_tecnico"
  on public.usuarios_papeis
  for insert
  to authenticated
  with check (
    public.tem_papel('admin_tecnico')
    and concedido_por = auth.uid()
  );

-- UPDATE: somente admin_tecnico
create policy "usuarios_papeis_update_admin_tecnico"
  on public.usuarios_papeis
  for update
  to authenticated
  using      (public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('admin_tecnico'));

-- DELETE: somente admin_tecnico
create policy "usuarios_papeis_delete_admin_tecnico"
  on public.usuarios_papeis
  for delete
  to authenticated
  using (public.tem_papel('admin_tecnico'));

-- Nota de bootstrap:
--   O primeiro usuario admin_tecnico deve ser semeado via service_role
--   (que bypassa RLS). As politicas acima garantem que, dai em diante,
--   somente admin_tecnico pode conceder papeis.

-- ============================================================================
-- Tabela: eventos_auditoria_acesso
-- ============================================================================

create table public.eventos_auditoria_acesso (
  id          uuid                                  primary key default gen_random_uuid(),
  ocorrido_em timestamptz                           not null    default now(),
  tipo_evento public.tipo_evento_auditoria_acesso   not null,
  usuario_id  uuid                                  references auth.users(id) on delete set null,
  metadados   jsonb                                 not null    default '{}'::jsonb
);

comment on table public.eventos_auditoria_acesso is
  'Trilha de auditoria de autenticacao e autorizacao. Escrita exclusivamente server-side.';

create index idx_eventos_auditoria_acesso_usuario
  on public.eventos_auditoria_acesso (usuario_id, ocorrido_em desc);

create index idx_eventos_auditoria_acesso_tipo
  on public.eventos_auditoria_acesso (tipo_evento, ocorrido_em desc);

create index idx_eventos_auditoria_acesso_ocorrido
  on public.eventos_auditoria_acesso (ocorrido_em desc);

alter table public.eventos_auditoria_acesso enable row level security;

-- ============================================================================
-- Politicas RLS: eventos_auditoria_acesso
--
-- Apenas leitura, e apenas para gestor ou admin_tecnico.
-- INSERT/UPDATE/DELETE nao sao concedidos para nenhum role regular.
-- Escrita ocorre via service_role (server-side) ou funcao SECURITY DEFINER
-- a ser adicionada em migration posterior quando o fluxo de login existir.
-- ============================================================================

create policy "eventos_auditoria_acesso_select_gestor_ou_admin"
  on public.eventos_auditoria_acesso
  for select
  to authenticated
  using (
    public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

commit;
