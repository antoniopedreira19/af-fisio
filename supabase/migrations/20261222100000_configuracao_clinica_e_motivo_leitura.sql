-- TASK — Export de prontuário em PDF (fundações: config clínica + motivo em auditoria + bucket branding)

-- =========================================================
-- Configuração da clínica (singleton)
-- =========================================================
create table public.configuracao_clinica (
  id uuid primary key check (id = '00000000-0000-0000-0000-000000000001'),
  nome_fantasia text,
  cnpj text,
  endereco_logradouro text,
  endereco_numero text,
  endereco_complemento text,
  endereco_bairro text,
  endereco_cidade text,
  endereco_uf text,
  endereco_cep text,
  telefone text,
  email text,
  responsavel_tecnico_nome text,
  responsavel_tecnico_crefito text,
  logo_storage_path text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users(id)
);

insert into public.configuracao_clinica (id) values ('00000000-0000-0000-0000-000000000001');

alter table public.configuracao_clinica enable row level security;

create policy config_select on public.configuracao_clinica for select
  using (auth.role() = 'authenticated');

create policy config_update on public.configuracao_clinica for update
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke insert, delete on public.configuracao_clinica from anon, authenticated;

-- =========================================================
-- Motivo em eventos de leitura de prontuário
-- =========================================================
alter table public.eventos_leitura_prontuario
  add column motivo text not null default 'leitura_tela'
  check (motivo in ('leitura_tela', 'export_pdf'));

-- =========================================================
-- Bucket Storage 'branding' (logo da clínica)
-- =========================================================
insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do nothing;

create policy "branding_select_public" on storage.objects for select
  using (bucket_id = 'branding');

create policy "branding_write_admin" on storage.objects for insert
  with check (
    bucket_id = 'branding'
    and (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  );

create policy "branding_update_admin" on storage.objects for update
  using (
    bucket_id = 'branding'
    and (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  );

create policy "branding_delete_admin" on storage.objects for delete
  using (
    bucket_id = 'branding'
    and (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  );
