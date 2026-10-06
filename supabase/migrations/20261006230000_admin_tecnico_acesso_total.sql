-- Migration: admin_tecnico_acesso_total
--
-- Dá ao papel admin_tecnico acesso a todas as policies de leitura e gerenciamento,
-- revertendo a restrição anterior de least-privilege para dados operacionais e
-- clinicos. Decisão de produto registrada no spec e docs/security/permissions-matrix.md.

begin;

-- =============================================================================
-- pacientes: adicionar admin_tecnico ao SELECT
-- =============================================================================

drop policy "pacientes_select" on public.pacientes;

create policy "pacientes_select" on public.pacientes
  for select to authenticated
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('fisioterapeuta')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

-- =============================================================================
-- consultas: admin_tecnico ganha SELECT amplo, INSERT, UPDATE e DELETE
-- =============================================================================

drop policy "consultas_select_amplo" on public.consultas;
create policy "consultas_select_amplo" on public.consultas
  for select to authenticated
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

drop policy "consultas_insert" on public.consultas;
create policy "consultas_insert" on public.consultas
  for insert to authenticated
  with check (
    public.tem_papel('recepcao')
    or public.tem_papel('admin_tecnico')
  );

drop policy "consultas_update_recepcao" on public.consultas;
create policy "consultas_update_recepcao" on public.consultas
  for update to authenticated
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('admin_tecnico')
  )
  with check (
    public.tem_papel('recepcao')
    or public.tem_papel('admin_tecnico')
  );

drop policy "consultas_delete" on public.consultas;
create policy "consultas_delete" on public.consultas
  for delete to authenticated
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('admin_tecnico')
  );

-- =============================================================================
-- historico_mudancas_consulta: admin_tecnico ganha SELECT
-- =============================================================================

drop policy "historico_consulta_select" on public.historico_mudancas_consulta;
create policy "historico_consulta_select" on public.historico_mudancas_consulta
  for select to authenticated
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

-- =============================================================================
-- RPC: criar_consulta_com_paciente_novo — admin_tecnico pode chamar
-- =============================================================================

create or replace function public.criar_consulta_com_paciente_novo(
  p_dados_paciente jsonb,
  p_dados_consulta jsonb
)
returns public.consultas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_paciente_id uuid;
  v_consulta public.consultas;
begin
  if not (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico')) then
    raise exception 'sem_permissao';
  end if;

  insert into public.pacientes (
    nome_completo, telefone, email, cpf,
    criado_por, atualizado_por
  ) values (
    p_dados_paciente->>'nome_completo',
    p_dados_paciente->>'telefone',
    nullif(p_dados_paciente->>'email', ''),
    nullif(p_dados_paciente->>'cpf', ''),
    v_usuario, v_usuario
  )
  returning id into v_paciente_id;

  insert into public.consultas (
    paciente_id, servico_id, fisioterapeuta_id,
    inicio_em, fim_em, preco_cobrado, observacoes,
    criado_por, atualizado_por
  ) values (
    v_paciente_id,
    (p_dados_consulta->>'servico_id')::uuid,
    nullif(p_dados_consulta->>'fisioterapeuta_id', '')::uuid,
    (p_dados_consulta->>'inicio_em')::timestamptz,
    (p_dados_consulta->>'fim_em')::timestamptz,
    (p_dados_consulta->>'preco_cobrado')::numeric,
    nullif(p_dados_consulta->>'observacoes', ''),
    v_usuario, v_usuario
  )
  returning * into v_consulta;

  return v_consulta;
end;
$$;

commit;
