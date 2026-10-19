-- Migration: tabelas de repasse + RLS + seed inicial de configuração.
--
-- Introduz 4 tabelas (configuracoes_repasse, fechamentos_repasse,
-- itens_repasse, ajustes_fechamento) e 2 enums (status_fechamento,
-- tipo_item_repasse) para o fechamento mensal de repasses.
-- Ver spec docs/superpowers/specs/2026-10-19-repasse-mensal-design.md e ADR-0012.
--
-- RLS: fisio só vê o próprio fechamento/itens/ajustes; gestor/admin vêem tudo.
-- INSERT/UPDATE/DELETE em fechamentos_repasse e itens_repasse revogado para
-- authenticated — mutação só via RPC SECURITY DEFINER (Task 4).
-- ajustes_fechamento permite INSERT via policy a gestor/admin; UPDATE/DELETE revogados.

create type public.status_fechamento as enum ('aberto', 'fechado');
comment on type public.status_fechamento is
  'Estados do fechamento mensal de repasse (one-way: aberto -> fechado).';

create type public.tipo_item_repasse as enum ('turno', 'percentual');
comment on type public.tipo_item_repasse is
  'Natureza do item de repasse: pagamento de turno escalado ou percentual do master sobre uma consulta.';

create table public.configuracoes_repasse (
  id                        uuid           primary key default gen_random_uuid(),
  vigente_desde             date           not null,
  valor_turno_default       numeric(10,2)  not null check (valor_turno_default >= 0),
  imposto_pct               numeric(5,2)   not null check (imposto_pct >= 0 and imposto_pct <= 100),
  taxa_cartao_pct           numeric(5,2)   not null check (taxa_cartao_pct >= 0 and taxa_cartao_pct <= 100),
  criado_em                 timestamptz    not null default now(),
  criado_por                uuid           references auth.users(id) on delete set null,
  constraint cfg_aliquotas_soma check (imposto_pct + taxa_cartao_pct <= 100)
);

create unique index configuracoes_repasse_vigencia on public.configuracoes_repasse (vigente_desde);

comment on table public.configuracoes_repasse is
  'Alíquotas e valor de turno vigentes a partir de uma data. Snapshot vai nos itens de repasse.';

insert into public.configuracoes_repasse (vigente_desde, valor_turno_default, imposto_pct, taxa_cartao_pct)
values (current_date, 70.00, 14.33, 7.50);

create table public.fechamentos_repasse (
  id                 uuid                        primary key default gen_random_uuid(),
  fisioterapeuta_id  uuid                        not null references public.fisioterapeutas(id) on delete restrict,
  mes                smallint                    not null check (mes between 1 and 12),
  ano                smallint                    not null check (ano between 2024 and 2100),
  status             public.status_fechamento    not null default 'aberto',
  total_bruto        numeric(12,2)               not null default 0,
  total_descontos    numeric(12,2)               not null default 0,
  total_liquido      numeric(12,2)               not null default 0,
  fechado_em         timestamptz,
  fechado_por        uuid                        references auth.users(id) on delete set null,
  criado_em          timestamptz                 not null default now(),
  criado_por         uuid                        references auth.users(id) on delete set null,
  atualizado_em      timestamptz                 not null default now(),
  constraint fechamento_unico_fisio_mes unique (fisioterapeuta_id, mes, ano)
);

create index idx_fechamentos_mes_ano on public.fechamentos_repasse (ano, mes);
create index idx_fechamentos_fisio   on public.fechamentos_repasse (fisioterapeuta_id);

comment on table public.fechamentos_repasse is
  'Fechamento mensal por fisio. Estado aberto permite recalcular; fechado é imutável.';

create table public.itens_repasse (
  id                           uuid                        primary key default gen_random_uuid(),
  fechamento_id                uuid                        not null references public.fechamentos_repasse(id) on delete restrict,
  tipo                         public.tipo_item_repasse    not null,
  origem_turno_id              uuid                        references public.turnos_escala(id) on delete restrict,
  origem_consulta_id           uuid                        references public.consultas(id) on delete restrict,
  valor_bruto                  numeric(12,2)               not null check (valor_bruto >= 0),
  imposto_pct_snap             numeric(5,2),
  taxa_cartao_pct_snap         numeric(5,2),
  percentual_master_snap       numeric(5,2),
  valor_liquido                numeric(12,2)               not null check (valor_liquido >= 0),
  criado_em                    timestamptz                 not null default now(),
  constraint item_turno_requer_origem check (
    (tipo = 'turno' and origem_turno_id is not null and origem_consulta_id is null)
    or (tipo = 'percentual' and origem_consulta_id is not null and origem_turno_id is null)
  ),
  constraint item_percentual_requer_snapshots check (
    tipo <> 'percentual'
    or (imposto_pct_snap is not null and taxa_cartao_pct_snap is not null and percentual_master_snap is not null)
  )
);

create index idx_itens_repasse_fechamento on public.itens_repasse (fechamento_id);
create index idx_itens_repasse_consulta   on public.itens_repasse (origem_consulta_id);
create index idx_itens_repasse_turno      on public.itens_repasse (origem_turno_id);

comment on table public.itens_repasse is
  'Linhas de cada fechamento. Append-only — mutação só via RPC. Carrega snapshot das alíquotas e percentual aplicados.';

create table public.ajustes_fechamento (
  id              uuid           primary key default gen_random_uuid(),
  fechamento_id   uuid           not null references public.fechamentos_repasse(id) on delete restrict,
  motivo          text           not null check (length(motivo) between 3 and 500),
  valor           numeric(12,2)  not null,
  criado_em       timestamptz    not null default now(),
  criado_por      uuid           references auth.users(id) on delete set null
);

create index idx_ajustes_fechamento on public.ajustes_fechamento (fechamento_id, criado_em desc);

comment on table public.ajustes_fechamento is
  'Correções pós-fechamento. Valor pode ser negativo (estorno) ou positivo. Append-only.';

-- RLS: configuracoes_repasse ----------------------------------------------
alter table public.configuracoes_repasse enable row level security;

create policy "cfg_select_todos"
  on public.configuracoes_repasse for select to authenticated
  using (true);

create policy "cfg_insert_gestor"
  on public.configuracoes_repasse for insert to authenticated
  with check (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke update, delete on public.configuracoes_repasse from anon, authenticated;

-- RLS: fechamentos_repasse ------------------------------------------------
alter table public.fechamentos_repasse enable row level security;

create policy "fech_select_proprio"
  on public.fechamentos_repasse for select to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  );

create policy "fech_select_gestor"
  on public.fechamentos_repasse for select to authenticated
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke insert, update, delete on public.fechamentos_repasse from anon, authenticated;

-- RLS: itens_repasse ------------------------------------------------------
alter table public.itens_repasse enable row level security;

create policy "iten_select_proprio"
  on public.itens_repasse for select to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and exists (
      select 1 from public.fechamentos_repasse f
      where f.id = fechamento_id
        and f.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
    )
  );

create policy "iten_select_gestor"
  on public.itens_repasse for select to authenticated
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke insert, update, delete on public.itens_repasse from anon, authenticated;

-- RLS: ajustes_fechamento -------------------------------------------------
alter table public.ajustes_fechamento enable row level security;

create policy "ajuste_select_proprio"
  on public.ajustes_fechamento for select to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and exists (
      select 1 from public.fechamentos_repasse f
      where f.id = fechamento_id
        and f.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
    )
  );

create policy "ajuste_select_gestor"
  on public.ajustes_fechamento for select to authenticated
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

create policy "ajuste_insert_gestor"
  on public.ajustes_fechamento for insert to authenticated
  with check (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke update, delete on public.ajustes_fechamento from anon, authenticated;
