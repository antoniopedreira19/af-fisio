-- Migration: otimizar RLS e indices da identidade
--
-- Mitiga advisors introduzidos pela migration anterior:
--   - auth_rls_initplan (WARN): usar (select auth.uid()) em vez de auth.uid()
--   - multiple_permissive_policies (WARN): consolidar policies SELECT
--   - unindexed_foreign_keys (INFO): indice sobre concedido_por
--
-- Nao mitigado nesta migration (por desenho):
--   - public.tem_papel SECURITY DEFINER executavel por authenticated
--     E necessario para o uso em USING de policies RLS; a funcao e segura
--     porque consulta apenas papeis do proprio auth.uid(). Documentado
--     em docs/decisions/0003-authorization-approach.md.

begin;

-- ============================================================================
-- Reescrever a funcao usando (select auth.uid()) para evitar reavaliacao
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
    where usuario_id = (select auth.uid())
      and papel      = verificar_papel
  );
$$;

-- ============================================================================
-- Consolidar SELECT em uma unica policy e otimizar INSERT
-- ============================================================================

drop policy "usuarios_papeis_select_proprio"        on public.usuarios_papeis;
drop policy "usuarios_papeis_select_admin_tecnico"  on public.usuarios_papeis;
drop policy "usuarios_papeis_insert_admin_tecnico"  on public.usuarios_papeis;

create policy "usuarios_papeis_select"
  on public.usuarios_papeis
  for select
  to authenticated
  using (
    usuario_id = (select auth.uid())
    or public.tem_papel('admin_tecnico')
  );

create policy "usuarios_papeis_insert_admin_tecnico"
  on public.usuarios_papeis
  for insert
  to authenticated
  with check (
    public.tem_papel('admin_tecnico')
    and concedido_por = (select auth.uid())
  );

-- ============================================================================
-- Indice coberto para a FK concedido_por
-- ============================================================================

create index idx_usuarios_papeis_concedido_por
  on public.usuarios_papeis (concedido_por)
  where concedido_por is not null;

commit;
