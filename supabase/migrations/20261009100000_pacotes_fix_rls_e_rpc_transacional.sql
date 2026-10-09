-- Fix 1: Restringir SELECT de pacotes a fisio só com vínculo (consulta atribuída)
drop policy if exists pacotes_select on public.pacotes_sessao;

create policy pacotes_select on public.pacotes_sessao for select
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1
        from public.consultas c
        where c.pacote_id = pacotes_sessao.id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Fix 2: RPC transacional substitui a sequência de dois INSERTs separados do action.
-- Pacote + N consultas numa única transação PG; falha em qualquer sessão → rollback de tudo.
create or replace function public.criar_pacote_com_sessoes(
  p_paciente_id uuid,
  p_servico_id uuid,
  p_fisioterapeuta_id uuid,
  p_quantidade_total int,
  p_preco_por_sessao numeric(10,2),
  p_observacao text,
  p_sessoes jsonb,
  p_criado_por uuid
)
returns public.pacotes_sessao
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pacote public.pacotes_sessao;
  v_sessao jsonb;
begin
  insert into public.pacotes_sessao (
    paciente_id, servico_id, fisioterapeuta_id,
    quantidade_total, preco_por_sessao, observacao,
    criado_por, atualizado_por
  ) values (
    p_paciente_id, p_servico_id, p_fisioterapeuta_id,
    p_quantidade_total, p_preco_por_sessao, p_observacao,
    p_criado_por, p_criado_por
  )
  returning * into v_pacote;

  for v_sessao in select * from jsonb_array_elements(p_sessoes)
  loop
    insert into public.consultas (
      paciente_id, servico_id, fisioterapeuta_id,
      inicio_em, fim_em,
      preco_cobrado, -- trigger força = pacote.preco_por_sessao
      pacote_id,
      criado_por, atualizado_por
    ) values (
      p_paciente_id, p_servico_id, p_fisioterapeuta_id,
      (v_sessao->>'inicio_em')::timestamptz,
      (v_sessao->>'fim_em')::timestamptz,
      p_preco_por_sessao,
      v_pacote.id,
      p_criado_por, p_criado_por
    );
  end loop;

  return v_pacote;
end;
$$;

revoke execute on function public.criar_pacote_com_sessoes(uuid, uuid, uuid, int, numeric, text, jsonb, uuid) from public, anon;
grant execute on function public.criar_pacote_com_sessoes(uuid, uuid, uuid, int, numeric, text, jsonb, uuid) to authenticated;
