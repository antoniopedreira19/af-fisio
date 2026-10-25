-- Migration: função SQL fechamento_do_mes.
--
-- Retorna linhas do fechamento de um fisioterapeuta num mês/ano:
--   - 1 linha por turno escalado do fisio no mês.
--   - 1 linha por consulta cujo dono é o fisio, concluída no mês.
--
-- Base de cálculo da consulta = valor efetivamente recebido (alocações ativas).
-- Imposto incide no total recebido; taxa cartão só na parte paga em cartão.
--
-- security invoker: respeita RLS do caller (fisio vê o próprio; gestor vê tudo).
-- stable: sem side effects, pode ser chamada quantas vezes quiser.

create or replace function public.fechamento_do_mes(
  p_fisio uuid, p_mes smallint, p_ano smallint
) returns table (
  tipo text,
  origem_id uuid,
  data_referencia date,
  valor_cobrado numeric(12,2),
  valor_recebido numeric(12,2),
  recebido_cartao numeric(12,2),
  imposto_pct_snap numeric(5,2),
  taxa_cartao_pct_snap numeric(5,2),
  percentual_dono_snap numeric(5,2),
  valor_liquido numeric(12,2),
  repasse_dono numeric(12,2),
  paciente_nome text,
  dono_nome text,
  pago boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  -- Turnos escalados do fisio no mês
  select
    'turno'::text as tipo,
    t.id as origem_id,
    t.data as data_referencia,
    t.valor_turno_snapshot as valor_cobrado,
    t.valor_turno_snapshot as valor_recebido,
    0::numeric(12,2) as recebido_cartao,
    null::numeric(5,2) as imposto_pct_snap,
    null::numeric(5,2) as taxa_cartao_pct_snap,
    null::numeric(5,2) as percentual_dono_snap,
    t.valor_turno_snapshot as valor_liquido,
    t.valor_turno_snapshot as repasse_dono,
    null::text as paciente_nome,
    null::text as dono_nome,
    true as pago
  from public.turnos_escala t
  where t.fisioterapeuta_id = p_fisio
    and extract(month from t.data)::int = p_mes::int
    and extract(year from t.data)::int = p_ano::int

  union all

  -- Consultas do dono (fisio = dono do paciente) concluídas no mês
  select
    'consulta'::text as tipo,
    c.id as origem_id,
    coalesce(c.concluida_em, c.atualizado_em)::date as data_referencia,
    c.preco_cobrado as valor_cobrado,
    coalesce(pag_recebido.total, 0)::numeric(12,2) as valor_recebido,
    coalesce(pag_recebido.cartao, 0)::numeric(12,2) as recebido_cartao,
    cfg.imposto_pct as imposto_pct_snap,
    cfg.taxa_cartao_pct as taxa_cartao_pct_snap,
    pac.percentual_dono as percentual_dono_snap,
    round(
      coalesce(pag_recebido.total, 0)
        - coalesce(pag_recebido.total, 0) * cfg.imposto_pct / 100
        - coalesce(pag_recebido.cartao, 0) * cfg.taxa_cartao_pct / 100,
      2
    )::numeric(12,2) as valor_liquido,
    round(
      (coalesce(pag_recebido.total, 0)
        - coalesce(pag_recebido.total, 0) * cfg.imposto_pct / 100
        - coalesce(pag_recebido.cartao, 0) * cfg.taxa_cartao_pct / 100)
        * pac.percentual_dono / 100,
      2
    )::numeric(12,2) as repasse_dono,
    pac.nome_completo as paciente_nome,
    fisio_dono.nome_completo as dono_nome,
    (coalesce(pag_recebido.total, 0) > 0) as pago
  from public.consultas c
    join public.pacientes pac on pac.id = c.paciente_id
    left join public.fisioterapeutas fisio_dono on fisio_dono.id = pac.fisioterapeuta_dono_id
    left join public.cobrancas cob on cob.consulta_id = c.id and cob.cancelada_em is null
    left join lateral (
      select
        sum(a.valor_alocado) as total,
        sum(case when p.meio = 'cartao' then a.valor_alocado else 0 end) as cartao
      from public.alocacoes_pagamento a
        join public.pagamentos p on p.id = a.pagamento_id
      where a.cobranca_id = cob.id and p.status = 'ativo'
    ) pag_recebido on true
    join lateral (
      select *
        from public.configuracoes_repasse
        where vigente_desde <= coalesce(c.concluida_em, c.atualizado_em)::date
        order by vigente_desde desc
        limit 1
    ) cfg on true
  where c.status = 'concluida'
    and pac.fisioterapeuta_dono_id = p_fisio
    and extract(month from coalesce(c.concluida_em, c.atualizado_em))::int = p_mes::int
    and extract(year from coalesce(c.concluida_em, c.atualizado_em))::int = p_ano::int;
$$;

grant execute on function public.fechamento_do_mes(uuid, smallint, smallint) to authenticated;
revoke execute on function public.fechamento_do_mes(uuid, smallint, smallint) from anon, public;

comment on function public.fechamento_do_mes(uuid, smallint, smallint) is
  'Fechamento mensal dinâmico de um fisio. Retorna turnos + consultas (quando o fisio é dono do paciente). Base = valor recebido. Taxa cartão proporcional. security invoker: respeita RLS do caller.';
