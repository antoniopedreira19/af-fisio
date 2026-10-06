-- Migration: rpc_consultas
--
-- Introduz RPC Postgres para operacoes multi-passo transacionais em consultas.
-- Ver ADR-0006 (harness reforcado).

begin;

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
  if not public.tem_papel('recepcao') then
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

revoke execute on function public.criar_consulta_com_paciente_novo(jsonb, jsonb) from public, anon;
grant  execute on function public.criar_consulta_com_paciente_novo(jsonb, jsonb) to authenticated;

commit;
