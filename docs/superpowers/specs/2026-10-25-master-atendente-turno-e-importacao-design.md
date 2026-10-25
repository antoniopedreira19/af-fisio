# TASK 008 — Fechamento dinâmico, renomeação do dono e importação em lote

Data: 2026-10-25
Status: Aprovado — pronto para execução.

## Intenção

A reunião de 16/10/2026 e as discussões de 25/10/2026 estabeleceram que o sistema é simples: uma agenda com status operacional (agendada / feita / não feita) e financeiro (paga / não paga) por consulta. O "fechamento mensal" é só uma **visualização** do que foi feito e recebido em um mês — não um estado contábil que precisa travar.

Esta TASK:
1. Simplifica o modelo de repasse em cima do que a TASK 007 construiu — remove o conceito de "fechar mês" e o estado `aberto/fechado`.
2. Corrige a base de cálculo: o repasse do dono é sobre o **valor efetivamente recebido** da consulta (não sobre o `preco_cobrado` teórico).
3. Corrige o cálculo da taxa de cartão: proporcional ao que entrou em cartão (não flat 7,5% em tudo).
4. Renomeia `pacientes.fisioterapeuta_master_id` → `pacientes.fisioterapeuta_dono_id` (o campo aponta pro dono comercial, pode ser master ou normal).
5. Torna `fisioterapeuta_dono_id` **obrigatório** depois do backfill via planilha.
6. Entrega a **importação em lote** de pacientes a partir de planilha.

## Decisões consolidadas da reunião e das conversas

### Modelo de domínio

- **Tipos de fisioterapeuta** não existem como campo técnico. Master é um conceito operacional ("é sócio da clínica"), não uma coluna. O que importa pro cálculo é: cada paciente tem **um dono comercial** (um fisio) com **um percentual configurado por paciente**.
- **Dono do paciente** = `pacientes.fisioterapeuta_dono_id`. Pode apontar pra qualquer fisio (sócio ou não).
- **Percentual do dono** = `pacientes.percentual_master` (vou renomear pra `percentual_dono` junto com o dono_id). Configurável no cadastro do paciente. Default sugerido pela UI: 60% se o fisio escolhido é sócio, 50% se é normal — mas secretária pode digitar qualquer valor.
- **Três papéis distintos num ciclo**: `pacientes.fisioterapeuta_dono_id` (dono comercial) ≠ `consultas.fisioterapeuta_id` (atendente) ≠ `turnos_escala.fisioterapeuta_id` (presença).

### Fórmula do repasse

Pra cada consulta **feita** e **paga** no mês:
- Base = **valor efetivamente recebido** (soma das alocações ativas de pagamento à cobrança da consulta).
- Imposto: `14,33%` sobre o valor recebido total (hoje em `configuracoes_repasse.imposto_pct`).
- Taxa de cartão: `7,5%` **proporcional ao valor recebido em cartão** (não aplicado se foi PIX puro).
- Líquido da consulta = `recebido − recebido × imposto_pct − recebido_cartao × taxa_cartao_pct`.
- Repasse do dono = `liquido × percentual_dono_snapshot / 100`.
- Repasse do turno = `R$ 70 × turnos_escalados do fisio no mês` (independente de consulta).

### Fechamento é dinâmico

- **Nenhum estado**. Removo `fechamentos_repasse.status`, `.fechado_em`, `.fechado_por`.
- **Nenhum botão fechar**. Removo RPC `fechar_fechamento_repasse`, botão UI, dialog de confirmação.
- **Nenhum ajuste manual**. Removo tabela `ajustes_fechamento`, enum `status_fechamento`, UI de ajuste. Correções acontecem na origem (edita o pagamento, cobrança, consulta).
- **Nenhuma persistência** da `fechamentos_repasse` nem `itens_repasse`: a tela de fechamento vira uma consulta dinâmica. Converto a tabela em uma função SQL que retorna setof.
- **O que persiste**: `configuracoes_repasse` (alíquotas vigentes).

### Período (regime de competência por consulta)

- Consulta feita em **outubro**, paga em **qualquer mês**, aparece no fechamento de **outubro**.
- Consulta feita em outubro, nunca paga: aparece listada no fechamento de outubro mas **sem valor de repasse** (visualização, não cálculo).
- Alíquotas aplicadas = vigentes na data da **consulta** (`concluida_em`), não na do pagamento.
- Turnos: aparecem no mês do turno (`turnos_escala.data`).

### Importação em lote

- Nova página `/app/pacientes/importar` só para gestor/admin.
- Upload CSV (UTF-8, delimitador `,` ou `;` autodetectado) → dry-run → preview com linhas válidas e inválidas → aplicar com confirmação explícita → relatório.
- Transacional: tudo-ou-nada por padrão, com opção explícita "ignorar inválidas".
- Idempotência: hash SHA-256 do arquivo. Reupload retorna rascunho existente.
- Append-only em `importacoes_pacientes` e `linhas_importacao`.
- Dedupe de CPF dentro do arquivo e contra o banco.

## Modelo de dados

### Alterações em tabelas existentes

```sql
-- Renomear coluna + preparar NOT NULL (segundo passo depois do backfill)
alter table public.pacientes
  rename column fisioterapeuta_master_id to fisioterapeuta_dono_id;
alter table public.pacientes
  rename column percentual_master to percentual_dono;

-- Em migration separada depois do backfill:
alter table public.pacientes
  alter column fisioterapeuta_dono_id set not null;
```

### Entidades removidas

- Tabela `fechamentos_repasse` — fica como artefato até migração; eventualmente DROP numa migration dedicada.
- Tabela `itens_repasse` — idem.
- Tabela `ajustes_fechamento` — DROP.
- Enum `status_fechamento` — DROP depois do DROP das tabelas.
- RPC `fechar_fechamento_repasse` — DROP.
- RPC `calcular_fechamento_repasse` — reescreve virando uma função pura de leitura.

**Compatibilidade**: como a TASK 007 nunca foi aprovada pra produção (smoke manual pendente), posso dropar sem preservar dados.

### Nova função SQL de leitura

```sql
create or replace function public.fechamento_do_mes(
  p_fisio uuid, p_mes smallint, p_ano smallint
) returns table (
  tipo text,                 -- 'turno' | 'consulta'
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
  -- turnos escalados no mês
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
    and extract(month from t.data) = p_mes
    and extract(year from t.data) = p_ano

  union all

  -- consultas do dono do paciente no mês da conclusão
  select
    'consulta'::text as tipo,
    c.id as origem_id,
    c.concluida_em::date as data_referencia,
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
    ) as valor_liquido,
    round(
      (coalesce(pag_recebido.total, 0)
        - coalesce(pag_recebido.total, 0) * cfg.imposto_pct / 100
        - coalesce(pag_recebido.cartao, 0) * cfg.taxa_cartao_pct / 100)
        * pac.percentual_dono / 100,
      2
    ) as repasse_dono,
    pac.nome_completo as paciente_nome,
    fisio_dono.nome_completo as dono_nome,
    coalesce(pag_recebido.total, 0) > 0 as pago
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
        where vigente_desde <= c.concluida_em::date
        order by vigente_desde desc
        limit 1
    ) cfg on true
  where c.status = 'concluida'
    and pac.fisioterapeuta_dono_id = p_fisio
    and extract(month from c.concluida_em) = p_mes
    and extract(year from c.concluida_em) = p_ano;
$$;

grant execute on function public.fechamento_do_mes(uuid, smallint, smallint) to authenticated;
revoke execute on function public.fechamento_do_mes(uuid, smallint, smallint) from anon, public;
```

- `security invoker` (não definer): respeita RLS do caller. Fisio só vê os próprios dados; gestor vê tudo. Simples.
- Função é `stable`: sem side effects. Pode ser chamada quantas vezes quiser.
- Preserva snapshot de alíquotas e percentual **na hora da leitura** — se o dono mudar ou alíquota variar, reflete o estado atual. Simples e consistente com "sempre reflete estado atual".

### Nova entidade — importação

```sql
create type public.status_importacao as enum ('rascunho', 'aplicada', 'cancelada');

create table public.importacoes_pacientes (
  id                     uuid                          primary key default gen_random_uuid(),
  nome                   text                          not null,
  arquivo_hash           text                          not null unique,
  linhas_total           integer                       not null,
  linhas_validas         integer                       not null default 0,
  linhas_invalidas       integer                       not null default 0,
  status                 public.status_importacao      not null default 'rascunho',
  criado_em              timestamptz                   not null default now(),
  criado_por             uuid                          references auth.users(id) on delete set null,
  aplicada_em            timestamptz,
  aplicada_por           uuid                          references auth.users(id) on delete set null
);

create table public.linhas_importacao (
  id                     uuid                          primary key default gen_random_uuid(),
  importacao_id          uuid                          not null references public.importacoes_pacientes(id) on delete cascade,
  linha                  integer                       not null,
  dados_crus             jsonb                         not null,
  dados_normalizados     jsonb,
  erros                  jsonb,
  paciente_id_criado     uuid                          references public.pacientes(id) on delete set null,
  constraint linha_unica_na_importacao unique (importacao_id, linha)
);
```

RLS: só gestor/admin.
Append-only: REVOKE UPDATE/DELETE para authenticated.
RPC `aplicar_importacao_pacientes` com guard de capacidade.

## Capacidade nova

`pacientes.importar` — gestor + admin.

## Metas

- Modelo de domínio **simples**: agenda com status operacional e financeiro.
- Fechamento sempre reflete o estado atual.
- Dono do paciente obrigatório.
- Importação segura com dry-run, preview, rollback, auditoria.

## Não-metas

- Preservar o estado "fechado" da TASK 007.
- Ajustes manuais no fechamento.
- Importação de histórico de consultas/pagamentos (fora de escopo).

## Anti-metas

- Reintroduzir estado contábil que travar fechamentos.
- Permitir importação sem dry-run.
- Deixar `fisioterapeuta_dono_id` nullable depois do backfill.

## Review Focus

1. **Pagamento parcial** (consulta de R$ 200, pagamento de R$ 150 registrado): `valor_recebido = 150`, repasse calcula sobre 150. Teste: função `fechamento_do_mes` cobre.
2. **Pagamento em split PIX+cartão**: taxa só sobre o pedaço em cartão. Teste com uma consulta de R$ 200 paga R$ 100 PIX + R$ 100 cartão: taxa aplica só nos 100 do cartão.
3. **Pagamento estornado**: `pagamentos.status = 'estornado'` zera a contribuição. Teste.
4. **Consulta sem dono**: nunca deve existir após SET NOT NULL. Teste da migration guard.
5. **CSV com delimitador `;`**: parser detecta. Teste em Fase C.

## Impacto em código existente

### Precisa alterar
- `src/modules/patients/domain/paciente-schema.ts`: campos renomeados.
- `src/app/app/pacientes/formulario-paciente.tsx`: campo "dono" (não "master"); obrigatório pra novos.
- `src/modules/patients/server/paciente-actions.ts`: insert/update com nomes novos.
- `src/modules/payouts/domain/`: schemas Zod podem ir fora (não existe mais "calcular fechamento").
- `src/modules/payouts/server/`: queries e actions reescritas.
- `src/app/app/repasses/page.tsx`: usa `fechamento_do_mes` dinamicamente.
- `src/app/app/repasses/[id]/`: pode simplificar (uma rota só, sem detalhe estático) ou manter como `?fisio=...` dinâmico.
- `src/lib/supabase/database.types.ts`: regenerado após migrations.

### Fica inalterado
- Módulos de billing, packages, scheduling, clinical.
- Capacidades existentes.

## Dependências

- Independente da TASK 008 original (fiscal/reembolso) — essa continua pendente.
- Depende de TASK 002, 003, 005.
- Não quebra TASK 004 (pacotes), TASK 006 (prontuário).

## Riscos

### Segurança
- CSV externo: injection de conteúdo. Parser rejeita; nenhuma execução.
- `linhas_importacao.dados_crus`: CPF e endereço em JSONB. Retention de 90 dias (TASK futura).

### Migração
- SET NOT NULL em `fisioterapeuta_dono_id`: só depois do backfill. Guard explícito.
- Renomear coluna: afeta queries existentes. Faz tudo numa migration coordenada com atualização de código.
- DROP das tabelas da TASK 007 (`fechamentos_repasse`, `itens_repasse`, `ajustes_fechamento`): se já houver dados reais (não há — smoke manual pendente), perderemos. Assumo que não há.

## O que fica para o builder decidir

- Mensagens de erro específicas de validação de CSV.
- Formato do PDF de impressão de fechamento (se houver — opcional, não obrigatório).
- Paginação do preview da importação (50 linhas/página sugerido).
