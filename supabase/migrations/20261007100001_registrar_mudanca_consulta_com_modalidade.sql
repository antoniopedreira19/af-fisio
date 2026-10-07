-- Migration: estender registrar_mudanca_consulta para capturar modalidade_repasse
--
-- Deve ser aplicada apos 20261007100000 porque usa o novo valor do enum
-- tipo_mudanca_consulta ('modalidade_repasse') que foi adicionado nela.

create or replace function public.registrar_mudanca_consulta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  autor uuid := (select auth.uid());
begin
  if TG_OP = 'INSERT' then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca, status_novo,
      fisioterapeuta_novo, inicio_novo, fim_novo,
      alterado_por
    ) values (
      new.id, 'criacao', new.status,
      new.fisioterapeuta_id, new.inicio_em, new.fim_em,
      autor
    );
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca, status_anterior, status_novo, alterado_por
    ) values (new.id, 'status', old.status, new.status, autor);
  end if;

  if (new.inicio_em is distinct from old.inicio_em)
     or (new.fim_em is distinct from old.fim_em) then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca,
      inicio_anterior, inicio_novo, fim_anterior, fim_novo,
      alterado_por
    ) values (
      new.id, 'remarcacao',
      old.inicio_em, new.inicio_em, old.fim_em, new.fim_em,
      autor
    );
  end if;

  if new.fisioterapeuta_id is distinct from old.fisioterapeuta_id then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca,
      fisioterapeuta_anterior, fisioterapeuta_novo,
      alterado_por
    ) values (
      new.id, 'atribuicao_fisio',
      old.fisioterapeuta_id, new.fisioterapeuta_id,
      autor
    );
  end if;

  if new.modalidade_repasse is distinct from old.modalidade_repasse then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca, motivo, alterado_por
    ) values (
      new.id, 'modalidade_repasse',
      'de ' || coalesce(old.modalidade_repasse::text, '-') || ' para ' || coalesce(new.modalidade_repasse::text, '-'),
      autor
    );
  end if;

  return new;
end;
$$;
