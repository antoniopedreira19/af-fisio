-- Migration: renomeia fisioterapeuta_master_id -> fisioterapeuta_dono_id
-- e percentual_master -> percentual_dono em pacientes.
--
-- Motivação: o "dono" do paciente pode ser qualquer fisioterapeuta (sócio ou normal),
-- não necessariamente um "master". O nome anterior era enganoso.
--
-- Ver spec docs/superpowers/specs/2026-10-25-master-atendente-turno-e-importacao-design.md
-- e discussões de 25/10/2026 que simplificaram o modelo.

alter table public.pacientes
  rename column fisioterapeuta_master_id to fisioterapeuta_dono_id;

alter table public.pacientes
  rename column percentual_master to percentual_dono;

-- Renomear índice
alter index public.idx_pacientes_master rename to idx_pacientes_dono;

-- Renomear FK constraint (coesão)
alter table public.pacientes
  rename constraint pacientes_fisioterapeuta_master_id_fkey
  to pacientes_fisioterapeuta_dono_id_fkey;

comment on column public.pacientes.fisioterapeuta_dono_id is
  'Fisioterapeuta dono comercial do paciente — recebe o percentual das consultas desse paciente. Pode ser qualquer fisio (sócio ou não). NOT NULL após preenchimento completo via importação.';
comment on column public.pacientes.percentual_dono is
  'Percentual (0-100) do liquido da consulta destinado ao dono. Configurável no cadastro; default 60 na UI; snapshotado na leitura do fechamento.';
