-- Adiciona campo opcional de profissão ao cadastro do paciente.
-- Usado no formulário de criação/edição e no PDF do prontuário.

alter table public.pacientes
  add column profissao text check (char_length(profissao) <= 100);
