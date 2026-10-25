-- Migration: remove artefatos estáticos de fechamento da TASK 007.
--
-- Modelo da TASK 008: fechamento é dinâmico (função de leitura).
-- Removemos: RPCs calcular/fechar, tabelas de ajuste/fechamento/itens, enums.
-- Preservamos: configuracoes_repasse (alíquotas vigentes).
--
-- Ver spec docs/superpowers/specs/2026-10-25-master-atendente-turno-e-importacao-design.md.
-- Smoke manual da TASK 007 nunca foi validado em produção, portanto não há perda de dados.

drop function if exists public.calcular_fechamento_repasse(uuid, smallint, smallint);
drop function if exists public.fechar_fechamento_repasse(uuid);

drop table if exists public.ajustes_fechamento;
drop table if exists public.itens_repasse;
drop table if exists public.fechamentos_repasse;

drop type if exists public.status_fechamento;
drop type if exists public.tipo_item_repasse;
