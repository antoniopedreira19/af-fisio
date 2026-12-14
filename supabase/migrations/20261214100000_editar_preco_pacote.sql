-- =========================================================
-- Permite editar o preço do pacote enquanto nenhuma cobrança
-- tiver pagamento alocado. A regra "sem alocação ativa" já é
-- aplicada pelo trigger trg_bloquear_edicao_preco_com_alocacao
-- em public.consultas; aqui só precisamos:
--   1) flexibilizar trg_bloquear_edicao_preco_pacote para
--      permitir updates que mantenham consulta.preco_cobrado
--      igual ao preco_por_sessao corrente do pacote;
--   2) expor RPC editar_preco_pacote que atualiza o pacote e
--      cascata para todas as consultas vinculadas numa única
--      transação.
-- =========================================================

-- =========================================================
-- Ajuste do trigger: consulta vinculada deve espelhar o preço
-- do pacote. Qualquer divergência continua bloqueada.
-- =========================================================
create or replace function public.trg_bloquear_edicao_preco_pacote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_preco_pacote numeric(10,2);
begin
  if new.pacote_id is null then
    return new;
  end if;

  select preco_por_sessao into v_preco_pacote
  from public.pacotes_sessao where id = new.pacote_id;

  if new.preco_cobrado is distinct from v_preco_pacote then
    raise exception 'preco_pacote_imutavel: preço de consulta vinculada a pacote precisa espelhar o preço do pacote';
  end if;

  return new;
end;
$$;

revoke execute on function public.trg_bloquear_edicao_preco_pacote() from anon, authenticated, public;

-- =========================================================
-- RPC: editar_preco_pacote
-- Atualiza preco_por_sessao no pacote e espelha nas consultas
-- vinculadas. Rollback se qualquer consulta falhar (ex.: já
-- tem pagamento alocado).
-- =========================================================
create or replace function public.editar_preco_pacote(
  p_pacote_id uuid,
  p_novo_preco numeric(10,2),
  p_atualizado_por uuid
)
returns public.pacotes_sessao
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pacote public.pacotes_sessao;
begin
  if not (
    public.tem_papel('recepcao')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  ) then
    raise exception 'sem_permissao: capacidade pacotes.gerenciar requerida';
  end if;

  if p_novo_preco is null or p_novo_preco <= 0 then
    raise exception 'preco_invalido: preço precisa ser maior que zero';
  end if;

  update public.pacotes_sessao
  set preco_por_sessao = p_novo_preco,
      atualizado_em = now(),
      atualizado_por = p_atualizado_por
  where id = p_pacote_id
  returning * into v_pacote;

  if v_pacote.id is null then
    raise exception 'pacote_nao_encontrado: pacote % não existe', p_pacote_id;
  end if;

  update public.consultas
  set preco_cobrado = p_novo_preco,
      atualizado_em = now(),
      atualizado_por = p_atualizado_por
  where pacote_id = p_pacote_id;

  return v_pacote;
end;
$$;

revoke execute on function public.editar_preco_pacote(uuid, numeric, uuid) from public, anon;
grant execute on function public.editar_preco_pacote(uuid, numeric, uuid) to authenticated;
