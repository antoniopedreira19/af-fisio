-- Gestor = papel de sócio com acesso total.
-- Adiciona gestor em todas as policies de mutação (recepcao + admin_tecnico)
-- e em RPCs com check de papel. Ver ADR-0010.

-- =========================================================
-- pacientes / servicos / fisioterapeutas
-- =========================================================
drop policy "pacientes_insert" on public.pacientes;
create policy "pacientes_insert" on public.pacientes for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "pacientes_update" on public.pacientes;
create policy "pacientes_update" on public.pacientes for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "pacientes_delete" on public.pacientes;
create policy "pacientes_delete" on public.pacientes for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

drop policy "servicos_insert" on public.servicos;
create policy "servicos_insert" on public.servicos for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "servicos_update" on public.servicos;
create policy "servicos_update" on public.servicos for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "servicos_delete" on public.servicos;
create policy "servicos_delete" on public.servicos for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

drop policy "fisioterapeutas_insert" on public.fisioterapeutas;
create policy "fisioterapeutas_insert" on public.fisioterapeutas for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "fisioterapeutas_update" on public.fisioterapeutas;
create policy "fisioterapeutas_update" on public.fisioterapeutas for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "fisioterapeutas_delete" on public.fisioterapeutas;
create policy "fisioterapeutas_delete" on public.fisioterapeutas for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

-- =========================================================
-- consultas / turnos_escala
-- =========================================================
drop policy "consultas_insert" on public.consultas;
create policy "consultas_insert" on public.consultas for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "consultas_update_recepcao" on public.consultas;
create policy "consultas_update_recepcao" on public.consultas for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "consultas_delete" on public.consultas;
create policy "consultas_delete" on public.consultas for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

drop policy "turnos_escala_insert" on public.turnos_escala;
create policy "turnos_escala_insert" on public.turnos_escala for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "turnos_escala_update" on public.turnos_escala;
create policy "turnos_escala_update" on public.turnos_escala for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy "turnos_escala_delete" on public.turnos_escala;
create policy "turnos_escala_delete" on public.turnos_escala for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

-- =========================================================
-- billing: cobrancas / pagamentos / alocacoes / estornos
-- =========================================================
drop policy cobrancas_insert on public.cobrancas;
create policy cobrancas_insert on public.cobrancas for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy cobrancas_update on public.cobrancas;
create policy cobrancas_update on public.cobrancas for update
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

drop policy pagamentos_insert on public.pagamentos;
create policy pagamentos_insert on public.pagamentos for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy pagamentos_update on public.pagamentos;
create policy pagamentos_update on public.pagamentos for update
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

drop policy alocacoes_insert on public.alocacoes_pagamento;
create policy alocacoes_insert on public.alocacoes_pagamento for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
drop policy alocacoes_delete on public.alocacoes_pagamento;
create policy alocacoes_delete on public.alocacoes_pagamento for delete
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

drop policy estornos_insert on public.estornos_pagamento;
create policy estornos_insert on public.estornos_pagamento for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

-- =========================================================
-- pacotes_sessao
-- =========================================================
drop policy pacotes_insert on public.pacotes_sessao;
create policy pacotes_insert on public.pacotes_sessao for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

-- =========================================================
-- RPCs: criar_consulta_com_paciente_novo + copiar_turnos_semana
-- =========================================================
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
  if not (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico')) then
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

create or replace function public.copiar_turnos_semana(
  p_semana_origem date,
  p_semana_destino date
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_copiados int := 0;
begin
  if not (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico')) then
    raise exception 'sem_permissao';
  end if;

  insert into public.turnos_escala (
    fisioterapeuta_id, data, turno, valor_turno_snapshot,
    criado_por, atualizado_por
  )
  select
    t.fisioterapeuta_id,
    t.data + (p_semana_destino - p_semana_origem),
    t.turno,
    t.valor_turno_snapshot,
    v_usuario, v_usuario
  from public.turnos_escala t
  where t.data >= p_semana_origem
    and t.data < p_semana_origem + interval '7 days'
  on conflict (fisioterapeuta_id, data, turno) do nothing;

  get diagnostics v_copiados = row_count;
  return v_copiados;
end;
$$;
