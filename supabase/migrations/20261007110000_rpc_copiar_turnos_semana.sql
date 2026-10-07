-- Migration: RPC copiar_turnos_semana
--
-- Duplica turnos de uma semana para outra atomicamente. Usado pelo botao
-- "copiar semana anterior" na tela de escala.

create or replace function public.copiar_turnos_semana(
  p_semana_origem date,
  p_semana_destino date
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_delta_dias integer;
  v_copiados integer := 0;
begin
  if not (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico')) then
    raise exception 'sem_permissao';
  end if;

  v_delta_dias := p_semana_destino - p_semana_origem;

  insert into public.turnos_escala (fisioterapeuta_id, data, turno, valor_turno_snapshot, criado_por, atualizado_por)
  select
    t.fisioterapeuta_id,
    t.data + v_delta_dias,
    t.turno,
    0, -- overriden by trigger
    v_usuario,
    v_usuario
  from public.turnos_escala t
  where t.data >= p_semana_origem
    and t.data < p_semana_origem + 7
  on conflict (fisioterapeuta_id, data, turno) do nothing;

  get diagnostics v_copiados = ROW_COUNT;
  return v_copiados;
end;
$$;

revoke execute on function public.copiar_turnos_semana(date, date) from public, anon;
grant  execute on function public.copiar_turnos_semana(date, date) to authenticated;
