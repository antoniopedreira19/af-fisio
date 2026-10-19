-- Migration: RPCs calcular_fechamento_repasse + fechar_fechamento_repasse.
--
-- SECURITY DEFINER com guard explícita exigindo gestor/admin. Executar com
-- fisioterapeuta levanta 'permissao_negada'. Executar sobre fechamento
-- 'fechado' levanta 'fechamento_fechado'. Recalcular remove itens antigos
-- e repopula a partir das tabelas-fonte (turnos_escala, consultas +
-- configuracoes_repasse vigentes na data de conclusão de cada consulta).
--
-- Base dos repasses:
--   turno:      valor_bruto = valor_liquido = turnos_escala.valor_turno_snapshot
--   percentual: valor_liquido = preco_cobrado × (1 − imposto/100 − taxa/100) × percentual_master/100
--
-- Ver docs/superpowers/specs/2026-10-19-repasse-mensal-design.md e ADR-0012.

create or replace function public.calcular_fechamento_repasse(
  p_fisio uuid, p_mes smallint, p_ano smallint
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fechamento_id uuid;
  v_status public.status_fechamento;
  v_inicio timestamptz;
  v_fim    timestamptz;
begin
  if not (public.tem_papel('gestor') or public.tem_papel('admin_tecnico')) then
    raise exception 'permissao_negada';
  end if;

  v_inicio := make_timestamptz(p_ano, p_mes, 1, 0, 0, 0, 'America/Sao_Paulo');
  v_fim    := v_inicio + interval '1 month';

  select id, status into v_fechamento_id, v_status
    from public.fechamentos_repasse
    where fisioterapeuta_id = p_fisio and mes = p_mes and ano = p_ano
    for update;

  if v_fechamento_id is null then
    insert into public.fechamentos_repasse (fisioterapeuta_id, mes, ano, criado_por)
    values (p_fisio, p_mes, p_ano, auth.uid())
    returning id into v_fechamento_id;
  elsif v_status = 'fechado' then
    raise exception 'fechamento_fechado';
  else
    delete from public.itens_repasse where fechamento_id = v_fechamento_id;
  end if;

  insert into public.itens_repasse (fechamento_id, tipo, origem_turno_id, valor_bruto, valor_liquido)
  select v_fechamento_id, 'turno', t.id, t.valor_turno_snapshot, t.valor_turno_snapshot
    from public.turnos_escala t
    where t.fisioterapeuta_id = p_fisio
      and t.data >= v_inicio::date
      and t.data <  v_fim::date;

  insert into public.itens_repasse (
    fechamento_id, tipo, origem_consulta_id,
    valor_bruto, imposto_pct_snap, taxa_cartao_pct_snap, percentual_master_snap, valor_liquido
  )
  select
    v_fechamento_id, 'percentual', c.id,
    c.preco_cobrado,
    cfg.imposto_pct,
    cfg.taxa_cartao_pct,
    pac.percentual_master,
    round(
      c.preco_cobrado
        * (1 - cfg.imposto_pct/100 - cfg.taxa_cartao_pct/100)
        * (pac.percentual_master/100),
      2
    )
  from public.consultas c
    join public.pacientes pac on pac.id = c.paciente_id
    join lateral (
      select *
        from public.configuracoes_repasse
        where vigente_desde <= coalesce(c.concluida_em, c.atualizado_em)::date
        order by vigente_desde desc
        limit 1
    ) cfg on true
    where c.status = 'concluida'
      and coalesce(c.concluida_em, c.atualizado_em) >= v_inicio
      and coalesce(c.concluida_em, c.atualizado_em) <  v_fim
      and pac.fisioterapeuta_master_id = p_fisio
      and c.preco_cobrado is not null
      and c.preco_cobrado > 0;

  update public.fechamentos_repasse set
    total_bruto     = coalesce((select sum(valor_bruto)   from public.itens_repasse where fechamento_id = v_fechamento_id), 0),
    total_liquido   = coalesce((select sum(valor_liquido) from public.itens_repasse where fechamento_id = v_fechamento_id), 0),
    total_descontos = coalesce((select sum(valor_bruto - valor_liquido) from public.itens_repasse where fechamento_id = v_fechamento_id and tipo = 'percentual'), 0),
    atualizado_em   = now()
    where id = v_fechamento_id;

  return v_fechamento_id;
end;
$$;

grant execute on function public.calcular_fechamento_repasse(uuid, smallint, smallint) to authenticated;
revoke execute on function public.calcular_fechamento_repasse(uuid, smallint, smallint) from anon, public;

comment on function public.calcular_fechamento_repasse(uuid, smallint, smallint) is
  'Calcula/recalcula fechamento de repasse de um fisio em (mes,ano). Falha se fechado. Só gestor/admin.';

create or replace function public.fechar_fechamento_repasse(p_fechamento_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_status public.status_fechamento;
begin
  if not (public.tem_papel('gestor') or public.tem_papel('admin_tecnico')) then
    raise exception 'permissao_negada';
  end if;

  select status into v_status from public.fechamentos_repasse where id = p_fechamento_id for update;

  if v_status is null then raise exception 'fechamento_nao_encontrado'; end if;
  if v_status = 'fechado' then raise exception 'fechamento_ja_fechado'; end if;

  update public.fechamentos_repasse
     set status = 'fechado', fechado_em = now(), fechado_por = auth.uid(), atualizado_em = now()
     where id = p_fechamento_id;
end;
$$;

grant execute on function public.fechar_fechamento_repasse(uuid) to authenticated;
revoke execute on function public.fechar_fechamento_repasse(uuid) from anon, public;

comment on function public.fechar_fechamento_repasse(uuid) is
  'Marca fechamento como fechado (imutável). Falha se já fechado ou inexistente. Só gestor/admin.';
