# Prontuário clínico — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o módulo `clinical` com prontuário por paciente e evolução por consulta concluída, texto livre Markdown, edição livre com histórico, soft-delete, auditoria LGPD de leitura; acesso por vínculo (fisio só vê pacientes dele; gestor/admin vêem todos; recepção não vê).

**Architecture:** Duas tabelas principais (`prontuarios` 1:1 paciente, `evolucoes` 1:1 consulta concluída), três trilhas append-only (`historico_mudancas_prontuario`, `historico_mudancas_evolucao`, `eventos_leitura_prontuario`), duas triggers de auto-criação (ao inserir paciente e ao concluir consulta). RLS baseado em vínculo via consultas; auditoria de leitura via server action.

**Tech Stack:** Next.js 16 (App Router) + React 19 + TypeScript strict + Supabase (Postgres + Auth + RLS) + Zod + react-hook-form + sonner + Tailwind v4 + shadcn/ui + vitest. Padrões já estabelecidos: ResultadoAcao<T>, concorrência otimista via `atualizado_em`, triggers de histórico `SECURITY DEFINER`, revoke execute em trigger functions.

**Spec:** `docs/superpowers/specs/2026-10-14-prontuario-clinico-design.md`

## Global Constraints

- Nomes físicos em PT-BR, snake_case, sem acentos.
- Prontuário imutável no sentido "ninguém deleta direto" (ON DELETE RESTRICT + RLS DELETE negado); correção = soft-delete + edição.
- Evoluções soft-delete via `removido_em` preenchido; nunca DELETE físico.
- Append-only em `historico_mudancas_prontuario`, `historico_mudancas_evolucao`, `eventos_leitura_prontuario` via `REVOKE UPDATE, DELETE`.
- Trigger `SECURITY DEFINER` com `set search_path = public` e `revoke execute from anon, authenticated, public`.
- Policies RLS usam `tem_papel` direto (padrão TASK 002+).
- `corpo` do prontuário max 50.000 chars; `corpo` da evolução max 10.000 chars (CHECK no banco + Zod no servidor).
- Markdown sanitizado no render (remove `<script>`, `<iframe>`, `javascript:` em href).
- Auditoria LGPD: toda server query de leitura do prontuário grava `eventos_leitura_prontuario`.
- Recepção não vê prontuário em lugar nenhum.
- Fisio não vê prontuário de paciente sem vínculo (nem aba, nem card de evolução, nem link).

## Review Focus

Pontos que a spec implica mas podem morder se não testados explicitamente — cada um já tem teste no task indicado:

1. **Trigger `criar_evolucao_na_conclusao_consulta` idempotente**: reverter status e reconcluir não duplica evolução. Coberto na Task 1 (SQL inline + smoke manual).
2. **Trigger não cria evolução pra `cancelada`/`falta`**: Task 1 (SQL inline + smoke manual).
3. **RLS fisio sem vínculo bloqueado**: policy em Task 1 + função pura testada em Task 3.
4. **RLS fisio tenta UPDATE evolução de outra consulta**: policy em Task 1.
5. **Auditoria LGPD: leitura via server action grava `eventos_leitura_prontuario`**: Task 4 insere row na query principal + smoke manual conta rows.

---

## Task 1: Migration — tabelas, triggers, RLS + ADR + regen types + capacidades

**Files:**
- Create: `supabase/migrations/20261014100000_prontuario_clinico.sql`
- Create: `docs/decisions/0011-prontuario-auto-criado-por-trigger.md`
- Modify: `src/lib/supabase/database.types.ts` (regenerar após aplicar)
- Modify: `src/modules/identity/domain/capacidades.ts` (+ 6 capacidades)
- Modify: `tests/unit/capacidades.test.ts`

**Interfaces:**
- Produces:
  - Tabela `public.prontuarios` (id, paciente_id UNIQUE, corpo, atualizado_por, criado_em, atualizado_em).
  - Tabela `public.evolucoes` (id, consulta_id UNIQUE, autor_id FK fisioterapeutas, corpo, removido_em, removido_por, motivo_remocao, criado_em, atualizado_em).
  - Tabela `public.historico_mudancas_prontuario` (append-only).
  - Tabela `public.historico_mudancas_evolucao` (append-only, com coluna `acao` CHECK IN ('editou','removeu','restaurou')).
  - Tabela `public.eventos_leitura_prontuario` (append-only).
  - Trigger `criar_prontuario_na_insercao_paciente` AFTER INSERT em pacientes.
  - Trigger `criar_evolucao_na_conclusao_consulta` AFTER UPDATE de status em consultas (idempotente via `on conflict do nothing`).
  - Trigger `historico_prontuario_antes_update` BEFORE UPDATE em prontuarios.
  - Trigger `historico_evolucao_antes_update` BEFORE UPDATE em evolucoes.
  - Policies RLS por tabela.
  - Capacidades: `prontuarios.ler.vinculados`, `prontuarios.ler.todos`, `prontuarios.editar.vinculados`, `prontuarios.editar.todos`, `evolucoes.gerenciar.proprias`, `evolucoes.gerenciar.todas`.

- [ ] **Step 1: Criar ADR-0011**

Em `docs/decisions/0011-prontuario-auto-criado-por-trigger.md`:

```markdown
# ADR-0011 — Prontuário e evolução auto-criados por trigger

## Status

Aceita em 2026-10-14.

## Contexto

TASK 006 introduz prontuário clínico. Decisão: o fisio deve apenas preencher, nunca clicar "criar prontuário" ou "criar evolução". Garantir que:
- Todo paciente tem exatamente 1 prontuário (mesmo que vazio).
- Toda consulta concluída tem exatamente 1 evolução (mesmo que vazia).

## Decisão

Dois triggers `SECURITY DEFINER` no banco:
- `criar_prontuario_na_insercao_paciente` AFTER INSERT em pacientes.
- `criar_evolucao_na_conclusao_consulta` AFTER UPDATE em consultas quando status transita para `concluida`. Idempotente via `on conflict (consulta_id) do nothing`.

Policies RLS impedem INSERT direto; só triggers criam.

## Alternativas descartadas

- Criar lazy no server action quando o fisio abre a tela: fisio precisa clicar; race condition se dois fisios abrirem ao mesmo tempo.
- Criar via lógica no action da consulta: duplicaria lógica em várias actions (mudarStatus, cancelarConsultaComPagamento etc).

## Consequências

- Fisio sempre encontra prontuário e evolução prontos pra preencher.
- Reversão de status (`concluida → confirmada → concluida`) não duplica evolução.
- Para consultas que nunca foram concluídas, nenhuma evolução existe.
- Soft-delete da evolução não afeta o trigger (idempotência olha `consulta_id`, não `removido_em`).
```

- [ ] **Step 2: Escrever a migration (parte 1 — tabelas)**

Em `supabase/migrations/20261014100000_prontuario_clinico.sql`:

```sql
-- Prontuários (1 por paciente)
create table public.prontuarios (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null unique references public.pacientes(id) on delete restrict,
  corpo text not null default '' check (char_length(corpo) <= 50000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users(id)
);
create index idx_prontuarios_paciente on public.prontuarios(paciente_id);

-- Evoluções (1 por consulta concluída)
create table public.evolucoes (
  id uuid primary key default gen_random_uuid(),
  consulta_id uuid not null unique references public.consultas(id) on delete restrict,
  autor_id uuid references public.fisioterapeutas(id) on delete restrict,
  corpo text not null default '' check (char_length(corpo) <= 10000),
  removido_em timestamptz,
  removido_por uuid references auth.users(id),
  motivo_remocao text check (char_length(motivo_remocao) <= 500),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index idx_evolucoes_consulta on public.evolucoes(consulta_id);
create index idx_evolucoes_autor on public.evolucoes(autor_id);

-- Histórico de edições do prontuário (append-only)
create table public.historico_mudancas_prontuario (
  id uuid primary key default gen_random_uuid(),
  prontuario_id uuid not null references public.prontuarios(id),
  autor_id uuid references auth.users(id),
  corpo_anterior text not null,
  alterado_em timestamptz not null default now()
);
create index idx_hist_pront_pront on public.historico_mudancas_prontuario(prontuario_id);

-- Histórico de edições de evolução (append-only, com acao)
create table public.historico_mudancas_evolucao (
  id uuid primary key default gen_random_uuid(),
  evolucao_id uuid not null references public.evolucoes(id),
  autor_id uuid references auth.users(id),
  corpo_anterior text,
  acao text not null check (acao in ('editou', 'removeu', 'restaurou')),
  alterado_em timestamptz not null default now()
);
create index idx_hist_evol_evol on public.historico_mudancas_evolucao(evolucao_id);

-- Auditoria LGPD de leitura de prontuário (append-only)
create table public.eventos_leitura_prontuario (
  id uuid primary key default gen_random_uuid(),
  prontuario_id uuid not null references public.prontuarios(id),
  leitor_id uuid references auth.users(id),
  lido_em timestamptz not null default now()
);
create index idx_eventos_leitura_pront on public.eventos_leitura_prontuario(prontuario_id);
create index idx_eventos_leitura_leitor on public.eventos_leitura_prontuario(leitor_id);
```

- [ ] **Step 3: Escrever a migration (parte 2 — triggers de auto-criação)**

Append ao mesmo arquivo:

```sql
-- Trigger: criar prontuário automaticamente ao inserir paciente
create or replace function public.trg_criar_prontuario_na_insercao_paciente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.prontuarios (paciente_id, atualizado_por)
  values (new.id, auth.uid())
  on conflict (paciente_id) do nothing;
  return new;
end;
$$;

create trigger criar_prontuario_na_insercao_paciente
after insert on public.pacientes
for each row execute function public.trg_criar_prontuario_na_insercao_paciente();

revoke execute on function public.trg_criar_prontuario_na_insercao_paciente() from anon, authenticated, public;

-- Trigger: criar evolução automaticamente quando consulta vira concluida
create or replace function public.trg_criar_evolucao_na_conclusao_consulta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'concluida' and old.status is distinct from 'concluida' then
    insert into public.evolucoes (consulta_id, autor_id)
    values (new.id, new.fisioterapeuta_id)
    on conflict (consulta_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger criar_evolucao_na_conclusao_consulta
after update of status on public.consultas
for each row execute function public.trg_criar_evolucao_na_conclusao_consulta();

revoke execute on function public.trg_criar_evolucao_na_conclusao_consulta() from anon, authenticated, public;
```

- [ ] **Step 4: Escrever a migration (parte 3 — triggers de histórico)**

Append ao mesmo arquivo:

```sql
-- Histórico ANTES de UPDATE em prontuarios (captura corpo anterior)
create or replace function public.trg_historico_prontuario_antes_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.corpo is distinct from old.corpo then
    insert into public.historico_mudancas_prontuario (
      prontuario_id, autor_id, corpo_anterior
    ) values (
      old.id, auth.uid(), old.corpo
    );
    new.atualizado_em := now();
    new.atualizado_por := auth.uid();
  end if;
  return new;
end;
$$;

create trigger historico_prontuario_antes_update
before update on public.prontuarios
for each row execute function public.trg_historico_prontuario_antes_update();

revoke execute on function public.trg_historico_prontuario_antes_update() from anon, authenticated, public;

-- Histórico ANTES de UPDATE em evolucoes (captura acao + corpo anterior)
create or replace function public.trg_historico_evolucao_antes_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acao text;
begin
  if new.corpo is distinct from old.corpo then
    v_acao := 'editou';
  elsif new.removido_em is not null and old.removido_em is null then
    v_acao := 'removeu';
  elsif new.removido_em is null and old.removido_em is not null then
    v_acao := 'restaurou';
  else
    return new;
  end if;

  insert into public.historico_mudancas_evolucao (
    evolucao_id, autor_id, corpo_anterior, acao
  ) values (
    old.id, auth.uid(), old.corpo, v_acao
  );
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger historico_evolucao_antes_update
before update on public.evolucoes
for each row execute function public.trg_historico_evolucao_antes_update();

revoke execute on function public.trg_historico_evolucao_antes_update() from anon, authenticated, public;

-- Append-only em histórico e auditoria
revoke update, delete on public.historico_mudancas_prontuario from anon, authenticated, service_role;
revoke update, delete on public.historico_mudancas_evolucao from anon, authenticated, service_role;
revoke update, delete on public.eventos_leitura_prontuario from anon, authenticated, service_role;
```

- [ ] **Step 5: Escrever a migration (parte 4 — RLS)**

Append ao mesmo arquivo:

```sql
alter table public.prontuarios enable row level security;
alter table public.evolucoes enable row level security;
alter table public.historico_mudancas_prontuario enable row level security;
alter table public.historico_mudancas_evolucao enable row level security;
alter table public.eventos_leitura_prontuario enable row level security;

-- Prontuários: SELECT
create policy prontuarios_select on public.prontuarios for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.paciente_id = prontuarios.paciente_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Prontuários: UPDATE (mesma lógica de leitura)
create policy prontuarios_update on public.prontuarios for update
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.paciente_id = prontuarios.paciente_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  )
  with check (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.paciente_id = prontuarios.paciente_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );
-- INSERT e DELETE negados (sem policy = negado)

-- Evoluções: SELECT (mesma lógica do prontuário via consulta.paciente_id)
create policy evolucoes_select on public.evolucoes for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.consultas c
        where c.id = evolucoes.consulta_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Evoluções: UPDATE
--   gestor/admin: qualquer
--   fisio: só evoluções próprias (autor_id = fisio_do_user)
create policy evolucoes_update on public.evolucoes for update
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and autor_id = public.fisioterapeuta_do_usuario_atual()
    )
  )
  with check (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and autor_id = public.fisioterapeuta_do_usuario_atual()
    )
  );
-- INSERT e DELETE negados

-- Histórico de prontuário: SELECT (quem lê o prontuário lê o histórico)
create policy hist_prontuario_select on public.historico_mudancas_prontuario for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.prontuarios p
        join public.consultas c on c.paciente_id = p.paciente_id
        where p.id = historico_mudancas_prontuario.prontuario_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Histórico de evolução: SELECT (mesma lógica da evolução)
create policy hist_evolucao_select on public.historico_mudancas_evolucao for select
  using (
    public.tem_papel('gestor') or public.tem_papel('admin_tecnico')
    or (
      public.tem_papel('fisioterapeuta')
      and exists (
        select 1 from public.evolucoes e
        join public.consultas c on c.id = e.consulta_id
        where e.id = historico_mudancas_evolucao.evolucao_id
          and c.fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
      )
    )
  );

-- Eventos de leitura (LGPD): INSERT via server action; SELECT só gestor/admin
create policy eventos_leitura_insert on public.eventos_leitura_prontuario for insert
  with check (
    public.tem_papel('fisioterapeuta')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

create policy eventos_leitura_select on public.eventos_leitura_prontuario for select
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));
```

- [ ] **Step 6: Aplicar a migration**

Via MCP Supabase: `apply_migration` com o conteúdo do arquivo.

Expected: `{"success": true}`.

- [ ] **Step 7: Verificar advisors**

Rodar `get_advisors(type: security)`. Esperado: zero ERROR; zero WARN novo pras tabelas/funções do prontuário. WARNs pré-existentes (pre-existing SECURITY DEFINER funcs) toleráveis.

Se aparecer WARN novo "Public Can Execute SECURITY DEFINER Function" pras trigger functions do prontuário, aplicar correção:

```sql
revoke execute on function public.trg_criar_prontuario_na_insercao_paciente() from anon, authenticated, public;
revoke execute on function public.trg_criar_evolucao_na_conclusao_consulta() from anon, authenticated, public;
revoke execute on function public.trg_historico_prontuario_antes_update() from anon, authenticated, public;
revoke execute on function public.trg_historico_evolucao_antes_update() from anon, authenticated, public;
```

- [ ] **Step 8: Regenerar types**

Via MCP: `generate_typescript_types`. Salvar o resultado em `src/lib/supabase/database.types.ts` (sobrescrever).

Expected: `database.types.ts` passa a conter as 5 tabelas novas.

- [ ] **Step 9: Escrever teste de capacidades (RED)**

Em `tests/unit/capacidades.test.ts`, adicionar depois dos blocos existentes:

```ts
describe("capacidades do prontuário clínico (TASK 006)", () => {
  it.each([
    ["prontuarios.ler.vinculados", "fisioterapeuta", true],
    ["prontuarios.ler.vinculados", "recepcao", false],
    ["prontuarios.ler.vinculados", "gestor", false],
    ["prontuarios.ler.vinculados", "admin_tecnico", false],
    ["prontuarios.ler.todos", "gestor", true],
    ["prontuarios.ler.todos", "admin_tecnico", true],
    ["prontuarios.ler.todos", "fisioterapeuta", false],
    ["prontuarios.ler.todos", "recepcao", false],
    ["prontuarios.editar.vinculados", "fisioterapeuta", true],
    ["prontuarios.editar.vinculados", "recepcao", false],
    ["prontuarios.editar.todos", "gestor", true],
    ["prontuarios.editar.todos", "admin_tecnico", true],
    ["evolucoes.gerenciar.proprias", "fisioterapeuta", true],
    ["evolucoes.gerenciar.proprias", "recepcao", false],
    ["evolucoes.gerenciar.todas", "gestor", true],
    ["evolucoes.gerenciar.todas", "admin_tecnico", true],
    ["evolucoes.gerenciar.todas", "fisioterapeuta", false],
  ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
    expect(temCapacidade([papel], capacidade)).toBe(esperado);
  });
});
```

Run: `npm run test -- capacidades`
Expected: FAIL — 17 testes falhando (capacidades não existem no tipo).

- [ ] **Step 10: Adicionar capacidades no mapa (GREEN)**

Em `src/modules/identity/domain/capacidades.ts`, estender `CAPACIDADES`:

```ts
export const CAPACIDADES = [
  // ...existentes
  "pacotes.gerenciar",
  "prontuarios.ler.vinculados",
  "prontuarios.ler.todos",
  "prontuarios.editar.vinculados",
  "prontuarios.editar.todos",
  "evolucoes.gerenciar.proprias",
  "evolucoes.gerenciar.todas",
] as const;
```

E em `PAPEIS_POR_CAPACIDADE`:

```ts
"prontuarios.ler.vinculados": ["fisioterapeuta"],
"prontuarios.ler.todos": ["gestor", "admin_tecnico"],
"prontuarios.editar.vinculados": ["fisioterapeuta"],
"prontuarios.editar.todos": ["gestor", "admin_tecnico"],
"evolucoes.gerenciar.proprias": ["fisioterapeuta"],
"evolucoes.gerenciar.todas": ["gestor", "admin_tecnico"],
```

Run: `npm run test -- capacidades`
Expected: PASS (17 testes novos + os anteriores).

- [ ] **Step 11: Commit**

```bash
git add docs/decisions/0011-prontuario-auto-criado-por-trigger.md \
        supabase/migrations/20261014100000_prontuario_clinico.sql \
        src/lib/supabase/database.types.ts \
        src/modules/identity/domain/capacidades.ts \
        tests/unit/capacidades.test.ts
git commit -m "feat(db): prontuário clínico migration + ADR-0011 + 6 capacidades"
```

---

## Task 2: Domínio — tipos + Zod schemas

**Files:**
- Create: `src/modules/clinical/domain/prontuario-types.ts`
- Create: `src/modules/clinical/domain/evolucao-types.ts`
- Create: `src/modules/clinical/domain/prontuario-schema.ts`
- Create: `src/modules/clinical/domain/evolucao-schema.ts`

**Interfaces:**
- Produces:
  - `Prontuario`, `Evolucao`, `HistoricoProntuario`, `HistoricoEvolucao`, `EventoLeituraProntuario` (types do DB).
  - Zod: `prontuarioSchemaAtualizar`, `evolucaoSchemaAtualizar`, `evolucaoSchemaRemover`, `evolucaoSchemaRestaurar`.

- [ ] **Step 1: Criar `prontuario-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Prontuario = Database["public"]["Tables"]["prontuarios"]["Row"];
export type HistoricoProntuario =
  Database["public"]["Tables"]["historico_mudancas_prontuario"]["Row"];
export type EventoLeituraProntuario =
  Database["public"]["Tables"]["eventos_leitura_prontuario"]["Row"];
```

- [ ] **Step 2: Criar `evolucao-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Evolucao = Database["public"]["Tables"]["evolucoes"]["Row"];
export type HistoricoEvolucao =
  Database["public"]["Tables"]["historico_mudancas_evolucao"]["Row"];
export type AcaoHistoricoEvolucao = "editou" | "removeu" | "restaurou";
```

- [ ] **Step 3: Criar `prontuario-schema.ts`**

```ts
import { z } from "zod";

export const prontuarioSchemaAtualizar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  corpo: z.string().max(50000, "Prontuário excede o tamanho máximo de 50.000 caracteres."),
});

export type DadosProntuarioAtualizar = z.infer<typeof prontuarioSchemaAtualizar>;
```

- [ ] **Step 4: Criar `evolucao-schema.ts`**

```ts
import { z } from "zod";

export const evolucaoSchemaAtualizar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  corpo: z.string().max(10000, "Evolução excede o tamanho máximo de 10.000 caracteres."),
});

export const evolucaoSchemaRemover = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  motivo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const evolucaoSchemaRestaurar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
});

export type DadosEvolucaoAtualizar = z.infer<typeof evolucaoSchemaAtualizar>;
export type DadosEvolucaoRemover = z.infer<typeof evolucaoSchemaRemover>;
export type DadosEvolucaoRestaurar = z.infer<typeof evolucaoSchemaRestaurar>;
```

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/modules/clinical/domain/
git commit -m "feat(clinical): domain types and Zod schemas"
```

---

## Task 3: Domínio — funções puras (status, sanitização, acesso)

**Files:**
- Create: `src/modules/clinical/domain/status-evolucao.ts`
- Create: `src/modules/clinical/domain/sanitizar-markdown.ts`
- Create: `src/modules/clinical/domain/acesso-prontuario.ts`
- Create: `tests/unit/status-evolucao.test.ts`
- Create: `tests/unit/sanitizar-markdown.test.ts`
- Create: `tests/unit/acesso-prontuario.test.ts`

**Interfaces:**
- Produces:
  - `StatusEvolucao = "pendente" | "preenchida" | "removida"`.
  - `calcularStatusEvolucao({ corpo, removido_em }): StatusEvolucao`.
  - `sanitizarMarkdown(input: string): string` — remove `<script>`, `<iframe>`, `javascript:` em `href`/`src`.
  - `temAcessoAoProntuario({ papeis, fisioId, consultasDoPaciente }): boolean`.

- [ ] **Step 1: Teste da função pura de status (RED)**

Em `tests/unit/status-evolucao.test.ts`:

```ts
import { describe, it, expect } from "vitest";

import { calcularStatusEvolucao } from "../../src/modules/clinical/domain/status-evolucao";

describe("calcularStatusEvolucao", () => {
  it("retorna 'pendente' quando corpo vazio e não removida", () => {
    expect(calcularStatusEvolucao({ corpo: "", removido_em: null })).toBe("pendente");
  });

  it("retorna 'preenchida' quando corpo tem conteúdo e não removida", () => {
    expect(calcularStatusEvolucao({ corpo: "Mobilização grau 3.", removido_em: null })).toBe("preenchida");
  });

  it("retorna 'removida' quando removido_em preenchido (mesmo com corpo)", () => {
    expect(
      calcularStatusEvolucao({ corpo: "qualquer", removido_em: "2026-10-14T10:00:00Z" }),
    ).toBe("removida");
  });

  it("retorna 'removida' também quando removida e corpo vazio", () => {
    expect(
      calcularStatusEvolucao({ corpo: "", removido_em: "2026-10-14T10:00:00Z" }),
    ).toBe("removida");
  });
});
```

Run: `npm run test -- status-evolucao`
Expected: FAIL — módulo não existe.

- [ ] **Step 2: Implementar `status-evolucao.ts` (GREEN)**

```ts
export type StatusEvolucao = "pendente" | "preenchida" | "removida";

export function calcularStatusEvolucao(input: {
  corpo: string;
  removido_em: string | null;
}): StatusEvolucao {
  if (input.removido_em !== null) return "removida";
  if (input.corpo.trim() === "") return "pendente";
  return "preenchida";
}
```

Run: `npm run test -- status-evolucao`
Expected: PASS (4/4).

- [ ] **Step 3: Teste da sanitização (RED)**

Em `tests/unit/sanitizar-markdown.test.ts`:

```ts
import { describe, it, expect } from "vitest";

import { sanitizarMarkdown } from "../../src/modules/clinical/domain/sanitizar-markdown";

describe("sanitizarMarkdown", () => {
  it("remove tags <script>", () => {
    expect(sanitizarMarkdown("ok <script>alert(1)</script> ok")).toBe("ok  ok");
  });

  it("remove tags <iframe>", () => {
    expect(sanitizarMarkdown("<iframe src=x></iframe>texto")).toBe("texto");
  });

  it("remove javascript: em href", () => {
    expect(sanitizarMarkdown("[clique](javascript:alert(1))")).toBe("[clique]()");
  });

  it("remove javascript: em src", () => {
    expect(sanitizarMarkdown("<img src=\"javascript:evil\">")).toBe("<img src=\"\">");
  });

  it("preserva markdown normal", () => {
    expect(sanitizarMarkdown("# Título\n**negrito** e *itálico*")).toBe(
      "# Título\n**negrito** e *itálico*",
    );
  });
});
```

Run: `npm run test -- sanitizar-markdown`
Expected: FAIL — módulo não existe.

- [ ] **Step 4: Implementar `sanitizar-markdown.ts` (GREEN)**

```ts
export function sanitizarMarkdown(input: string): string {
  return input
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\bjavascript:[^)"'\s]*/gi, "");
}
```

Run: `npm run test -- sanitizar-markdown`
Expected: PASS (5/5).

- [ ] **Step 5: Teste da função pura de acesso (RED)**

Em `tests/unit/acesso-prontuario.test.ts`:

```ts
import { describe, it, expect } from "vitest";

import { temAcessoAoProntuario } from "../../src/modules/clinical/domain/acesso-prontuario";

const FISIO_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const FISIO_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

describe("temAcessoAoProntuario", () => {
  it("gestor acessa sem precisar de vínculo", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["gestor"],
        fisioId: null,
        consultasDoPaciente: [],
      }),
    ).toBe(true);
  });

  it("admin_tecnico acessa sem precisar de vínculo", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["admin_tecnico"],
        fisioId: null,
        consultasDoPaciente: [],
      }),
    ).toBe(true);
  });

  it("fisioterapeuta com vínculo (consulta própria) acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["fisioterapeuta"],
        fisioId: FISIO_A,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_A }],
      }),
    ).toBe(true);
  });

  it("fisioterapeuta sem vínculo não acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["fisioterapeuta"],
        fisioId: FISIO_A,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_B }],
      }),
    ).toBe(false);
  });

  it("fisioterapeuta sem registro em fisioterapeutas (fisioId null) não acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["fisioterapeuta"],
        fisioId: null,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_A }],
      }),
    ).toBe(false);
  });

  it("recepcao não acessa", () => {
    expect(
      temAcessoAoProntuario({
        papeis: ["recepcao"],
        fisioId: null,
        consultasDoPaciente: [{ fisioterapeuta_id: FISIO_A }],
      }),
    ).toBe(false);
  });
});
```

Run: `npm run test -- acesso-prontuario`
Expected: FAIL — módulo não existe.

- [ ] **Step 6: Implementar `acesso-prontuario.ts` (GREEN)**

```ts
export function temAcessoAoProntuario(input: {
  papeis: readonly string[];
  fisioId: string | null;
  consultasDoPaciente: ReadonlyArray<{ fisioterapeuta_id: string | null }>;
}): boolean {
  const { papeis, fisioId, consultasDoPaciente } = input;

  if (papeis.includes("gestor") || papeis.includes("admin_tecnico")) return true;

  if (!papeis.includes("fisioterapeuta") || fisioId === null) return false;

  return consultasDoPaciente.some((c) => c.fisioterapeuta_id === fisioId);
}
```

Run: `npm run test -- acesso-prontuario`
Expected: PASS (6/6).

- [ ] **Step 7: Validate**

Run: `npm run typecheck && npm run test`
Expected: tudo passa.

- [ ] **Step 8: Commit**

```bash
git add src/modules/clinical/domain/ tests/unit/status-evolucao.test.ts tests/unit/sanitizar-markdown.test.ts tests/unit/acesso-prontuario.test.ts
git commit -m "feat(clinical): pure functions for status, markdown sanitization and access"
```

---

## Task 4: Server queries (com auditoria LGPD)

**Files:**
- Create: `src/modules/clinical/server/prontuario-queries.ts`
- Create: `src/modules/clinical/server/evolucao-queries.ts`

**Interfaces:**
- Consumes: types/schemas da Task 2.
- Produces:
  - `buscarProntuarioDoPaciente(paciente_id): Promise<Prontuario | null>` — insere linha em `eventos_leitura_prontuario` ao retornar com sucesso.
  - `listarHistoricoProntuario(prontuario_id): Promise<HistoricoProntuario[]>`.
  - `listarEvolucoesDoPaciente(paciente_id): Promise<EvolucaoExpandida[]>`.
  - `buscarEvolucaoDaConsulta(consulta_id): Promise<EvolucaoExpandida | null>`.
  - `listarHistoricoEvolucao(evolucao_id): Promise<HistoricoEvolucao[]>`.
  - `type EvolucaoExpandida = Evolucao & { autor: { id, nome_completo } | null; consulta: { inicio_em } | null }`.

- [ ] **Step 1: Criar `prontuario-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  HistoricoProntuario,
  Prontuario,
} from "@/modules/clinical/domain/prontuario-types";

export async function buscarProntuarioDoPaciente(
  paciente_id: string,
): Promise<Prontuario | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("prontuarios")
    .select("*")
    .eq("paciente_id", paciente_id)
    .maybeSingle();

  if (error || !data) return null;

  // Auditoria LGPD: registra leitura
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await supabase.from("eventos_leitura_prontuario").insert({
      prontuario_id: data.id,
      leitor_id: user.id,
    });
  }

  return data;
}

export async function listarHistoricoProntuario(
  prontuario_id: string,
): Promise<HistoricoProntuario[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("historico_mudancas_prontuario")
    .select("*")
    .eq("prontuario_id", prontuario_id)
    .order("alterado_em", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
```

- [ ] **Step 2: Criar `evolucao-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Evolucao,
  HistoricoEvolucao,
} from "@/modules/clinical/domain/evolucao-types";

export type EvolucaoExpandida = Evolucao & {
  autor: { id: string; nome_completo: string } | null;
  consulta: { inicio_em: string } | null;
};

const SELECT_EXPANDED = `
  *,
  autor:fisioterapeutas!evolucoes_autor_id_fkey (id, nome_completo),
  consulta:consultas!evolucoes_consulta_id_fkey (inicio_em)
`;

export async function listarEvolucoesDoPaciente(
  paciente_id: string,
): Promise<EvolucaoExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { data: consultas } = await supabase
    .from("consultas")
    .select("id")
    .eq("paciente_id", paciente_id);
  const consultaIds = (consultas ?? []).map((c) => c.id);
  if (consultaIds.length === 0) return [];

  const { data, error } = await supabase
    .from("evolucoes")
    .select(SELECT_EXPANDED)
    .in("consulta_id", consultaIds)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as EvolucaoExpandida[];
}

export async function buscarEvolucaoDaConsulta(
  consulta_id: string,
): Promise<EvolucaoExpandida | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("evolucoes")
    .select(SELECT_EXPANDED)
    .eq("consulta_id", consulta_id)
    .maybeSingle();
  return (data ?? null) as unknown as EvolucaoExpandida | null;
}

export async function listarHistoricoEvolucao(
  evolucao_id: string,
): Promise<HistoricoEvolucao[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("historico_mudancas_evolucao")
    .select("*")
    .eq("evolucao_id", evolucao_id)
    .order("alterado_em", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
```

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/modules/clinical/server/
git commit -m "feat(clinical): server queries with LGPD read audit"
```

---

## Task 5: Server actions — atualizar prontuário

**Files:**
- Create: `src/modules/clinical/server/prontuario-actions.ts`

**Interfaces:**
- Produces: `atualizarProntuario(fd: FormData): Promise<ResultadoAcao<Prontuario>>` — valida Zod, sanitiza markdown, UPDATE com checagem de `atualizado_em`.

- [ ] **Step 1: Criar `prontuario-actions.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import { prontuarioSchemaAtualizar } from "../domain/prontuario-schema";
import { sanitizarMarkdown } from "../domain/sanitizar-markdown";
import type { Prontuario } from "../domain/prontuario-types";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao<T>(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<T> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<T>(
    "validacao",
    "Verifique os campos do prontuário.",
    requestId,
    detalhes,
  );
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) result[key] = value;
  return result;
}

export async function atualizarProntuario(
  fd: FormData,
): Promise<ResultadoAcao<Prontuario>> {
  const requestId = gerarRequestId();
  // Fisio ou gestor/admin podem; qualquer um basta (RLS filtra ao operar)
  const auth = await autorizar("prontuarios.editar.vinculados");
  const auth2 = !auth.ok ? await autorizar("prontuarios.editar.todos") : null;
  if (!auth.ok && (!auth2 || !auth2.ok)) {
    const motivo = auth2?.motivo ?? auth.motivo;
    return erro<Prontuario>(
      motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para editar prontuário.",
      requestId,
    );
  }
  const sessao = auth.ok ? auth.sessao : auth2!.ok ? auth2!.sessao : null;
  if (!sessao) {
    return erro<Prontuario>("sem_permissao", "Permissão insuficiente.", requestId);
  }

  const parsed = prontuarioSchemaAtualizar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Prontuario>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const corpoLimpo = sanitizarMarkdown(dados.corpo);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("prontuarios")
    .update({ corpo: corpoLimpo })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] atualizarProntuario`, error);
    return erro<Prontuario>(
      "erro_interno",
      `Erro ao salvar prontuário. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Prontuario>(
      "conflito_atualizacao",
      "Prontuário foi alterado por outra pessoa. Recarregue.",
      requestId,
    );
  }

  revalidatePath(`/app/pacientes/${data.paciente_id}/prontuario`);
  return { ok: true, dados: data };
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/modules/clinical/server/prontuario-actions.ts
git commit -m "feat(clinical): atualizarProntuario action"
```

---

## Task 6: Server actions — evolução (atualizar + remover + restaurar)

**Files:**
- Create: `src/modules/clinical/server/evolucao-actions.ts`

**Interfaces:**
- Produces:
  - `atualizarEvolucao(fd: FormData): Promise<ResultadoAcao<Evolucao>>`
  - `removerEvolucao(fd: FormData): Promise<ResultadoAcao<Evolucao>>`
  - `restaurarEvolucao(fd: FormData): Promise<ResultadoAcao<Evolucao>>`

- [ ] **Step 1: Criar `evolucao-actions.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";

import {
  evolucaoSchemaAtualizar,
  evolucaoSchemaRemover,
  evolucaoSchemaRestaurar,
} from "../domain/evolucao-schema";
import { sanitizarMarkdown } from "../domain/sanitizar-markdown";
import type { Evolucao } from "../domain/evolucao-types";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

function erroDeValidacao<T>(
  issues: readonly ZodIssueLike[],
  requestId: string,
): ResultadoAcao<T> {
  const detalhes: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".");
    if (!detalhes[path]) detalhes[path] = [];
    detalhes[path].push(issue.message);
  }
  return erro<T>(
    "validacao",
    "Verifique os campos da evolução.",
    requestId,
    detalhes,
  );
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) result[key] = value;
  return result;
}

async function autorizarEvolucao() {
  const auth1 = await autorizar("evolucoes.gerenciar.proprias");
  if (auth1.ok) return auth1;
  const auth2 = await autorizar("evolucoes.gerenciar.todas");
  if (auth2.ok) return auth2;
  return auth1; // retorna o primeiro erro
}

export async function atualizarEvolucao(
  fd: FormData,
): Promise<ResultadoAcao<Evolucao>> {
  const requestId = gerarRequestId();
  const auth = await autorizarEvolucao();
  if (!auth.ok) {
    return erro<Evolucao>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = evolucaoSchemaAtualizar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Evolucao>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const corpoLimpo = sanitizarMarkdown(dados.corpo);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("evolucoes")
    .update({ corpo: corpoLimpo })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .is("removido_em", null)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] atualizarEvolucao`, error);
    return erro<Evolucao>(
      "erro_interno",
      `Erro ao salvar evolução. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Evolucao>(
      "conflito_atualizacao",
      "Evolução foi alterada ou está removida. Recarregue.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda`);
  revalidatePath(`/app/pacientes`);
  return { ok: true, dados: data };
}

export async function removerEvolucao(
  fd: FormData,
): Promise<ResultadoAcao<Evolucao>> {
  const requestId = gerarRequestId();
  const auth = await autorizarEvolucao();
  if (!auth.ok) {
    return erro<Evolucao>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = evolucaoSchemaRemover.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Evolucao>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("evolucoes")
    .update({
      removido_em: new Date().toISOString(),
      removido_por: auth.sessao.usuarioId,
      motivo_remocao: dados.motivo ?? null,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .is("removido_em", null)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] removerEvolucao`, error);
    return erro<Evolucao>(
      "erro_interno",
      `Erro ao remover evolução. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Evolucao>(
      "conflito_atualizacao",
      "Evolução já foi alterada ou removida.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda`);
  revalidatePath(`/app/pacientes`);
  return { ok: true, dados: data };
}

export async function restaurarEvolucao(
  fd: FormData,
): Promise<ResultadoAcao<Evolucao>> {
  const requestId = gerarRequestId();
  const auth = await autorizarEvolucao();
  if (!auth.ok) {
    return erro<Evolucao>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = evolucaoSchemaRestaurar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Evolucao>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("evolucoes")
    .update({
      removido_em: null,
      removido_por: null,
      motivo_remocao: null,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .not("removido_em", "is", null)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] restaurarEvolucao`, error);
    return erro<Evolucao>(
      "erro_interno",
      `Erro ao restaurar. Código: ${requestId}.`,
      requestId,
    );
  }
  if (!data) {
    return erro<Evolucao>(
      "conflito_atualizacao",
      "Evolução já foi alterada.",
      requestId,
    );
  }

  revalidatePath(`/app/agenda`);
  revalidatePath(`/app/pacientes`);
  return { ok: true, dados: data };
}
```

- [ ] **Step 2: Validate**

Run: `npm run validate`
Expected: lint + typecheck + test + build PASS.

- [ ] **Step 3: Commit**

```bash
git add src/modules/clinical/server/evolucao-actions.ts
git commit -m "feat(clinical): atualizar/remover/restaurar evolucao actions"
```

---

## Task 7: UI — Página `/app/pacientes/[id]/prontuario` (editor + timeline)

**Files:**
- Create: `src/app/app/pacientes/[id]/prontuario/page.tsx`
- Create: `src/app/app/pacientes/[id]/prontuario/editor-prontuario.tsx`
- Create: `src/app/app/pacientes/[id]/prontuario/timeline-evolucoes.tsx`

**Interfaces:**
- Consumes: `buscarProntuarioDoPaciente`, `listarEvolucoesDoPaciente`, `atualizarProntuario`, `temAcessoAoProntuario`.
- Produces: página server component que renderiza editor (esquerda) + timeline (direita); redireciona a `/app/sem-permissao` se não tem acesso.

- [ ] **Step 1: Criar o editor (client)**

Em `src/app/app/pacientes/[id]/prontuario/editor-prontuario.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { atualizarProntuario } from "@/modules/clinical/server/prontuario-actions";

export function EditorProntuario({
  prontuarioId,
  pacienteId,
  corpoInicial,
  atualizadoEmInicial,
  podeEditar,
}: {
  prontuarioId: string;
  pacienteId: string;
  corpoInicial: string;
  atualizadoEmInicial: string;
  podeEditar: boolean;
}) {
  const [corpo, setCorpo] = useState(corpoInicial);
  const [atualizadoEm, setAtualizadoEm] = useState(atualizadoEmInicial);
  const [pending, startTransition] = useTransition();
  const dirty = corpo !== corpoInicial;

  function salvar() {
    const fd = new FormData();
    fd.set("id", prontuarioId);
    fd.set("atualizado_em", atualizadoEm);
    fd.set("corpo", corpo);
    startTransition(async () => {
      const r = await atualizarProntuario(fd);
      if (r.ok) {
        toast.success("Prontuário salvo.");
        setAtualizadoEm(r.dados.atualizado_em);
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  if (!podeEditar) {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Avaliação / plano
        </h3>
        <pre className="whitespace-pre-wrap text-sm">{corpo || "— vazio —"}</pre>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Avaliação / plano
      </h3>
      <textarea
        rows={20}
        value={corpo}
        onChange={(e) => setCorpo(e.target.value)}
        className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        placeholder="Avaliação inicial, histórico, plano de tratamento. Suporta Markdown."
        maxLength={50000}
      />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{corpo.length} / 50.000 caracteres</span>
        <Button onClick={salvar} disabled={!dirty || pending} size="sm">
          {pending ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Criar a timeline (server component presentacional)**

Em `src/app/app/pacientes/[id]/prontuario/timeline-evolucoes.tsx`:

```tsx
import { Badge } from "@/components/ui/badge";
import type { EvolucaoExpandida } from "@/modules/clinical/server/evolucao-queries";
import { calcularStatusEvolucao } from "@/modules/clinical/domain/status-evolucao";
import { formatarDataHora } from "@/lib/data-br";
import { cn } from "@/lib/utils";

export function TimelineEvolucoes({
  evolucoes,
}: {
  evolucoes: EvolucaoExpandida[];
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Evoluções ({evolucoes.length})
      </h3>
      {evolucoes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma evolução. Evoluções aparecem automaticamente quando consultas são
          concluídas.
        </p>
      ) : (
        <ul className="space-y-3">
          {evolucoes.map((e) => {
            const status = calcularStatusEvolucao({
              corpo: e.corpo,
              removido_em: e.removido_em,
            });
            return (
              <li
                key={e.id}
                className={cn(
                  "rounded-md border border-border p-3 text-sm",
                  status === "removida" && "opacity-60 line-through",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {e.consulta?.inicio_em ? formatarDataHora(e.consulta.inicio_em) : "—"}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "px-2 text-[11px]",
                      status === "pendente" && "border-amber-300 bg-amber-50 text-amber-800",
                      status === "preenchida" && "border-emerald-300 bg-emerald-50 text-emerald-800",
                      status === "removida" && "border-rose-300 bg-rose-50 text-rose-800",
                    )}
                  >
                    {status}
                  </Badge>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  por {e.autor?.nome_completo ?? "—"}
                </div>
                {e.corpo ? (
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm">
                    {e.corpo}
                  </p>
                ) : null}
                {status === "removida" && e.motivo_remocao ? (
                  <p className="mt-2 text-xs text-rose-700">
                    Motivo: {e.motivo_remocao}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Criar a página**

Em `src/app/app/pacientes/[id]/prontuario/page.tsx`:

```tsx
import { notFound, redirect } from "next/navigation";

import { BotaoVoltar } from "@/components/shell/botao-voltar";
import { Topbar } from "@/components/shell/topbar";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientePorId } from "@/modules/patients/server/paciente-queries";
import {
  buscarProntuarioDoPaciente,
} from "@/modules/clinical/server/prontuario-queries";
import { listarEvolucoesDoPaciente } from "@/modules/clinical/server/evolucao-queries";
import { listarConsultasDoPaciente } from "@/modules/scheduling/server/consulta-queries";
import { temAcessoAoProntuario } from "@/modules/clinical/domain/acesso-prontuario";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { EditorProntuario } from "./editor-prontuario";
import { TimelineEvolucoes } from "./timeline-evolucoes";

export const metadata = { title: "Prontuário — AF Fisio" };

export default async function ProntuarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  const { id } = await params;
  const paciente = await buscarPacientePorId(id);
  if (!paciente) notFound();

  // Função pura decide acesso baseado em vínculo
  const supabase = await createSupabaseServerClient();
  const { data: fisio } = await supabase
    .from("fisioterapeutas")
    .select("id")
    .eq("user_id", sessao.usuarioId)
    .maybeSingle();

  const consultasDoPaciente = await listarConsultasDoPaciente(id, 500);

  const temAcesso = temAcessoAoProntuario({
    papeis: [...sessao.papeis],
    fisioId: fisio?.id ?? null,
    consultasDoPaciente: consultasDoPaciente.map((c) => ({
      fisioterapeuta_id: c.fisioterapeuta_id,
    })),
  });

  if (!temAcesso) redirect("/app/sem-permissao");

  const prontuario = await buscarProntuarioDoPaciente(id);
  if (!prontuario) notFound();

  const evolucoes = await listarEvolucoesDoPaciente(id);

  const podeEditar =
    sessao.capacidades.has("prontuarios.editar.vinculados")
    || sessao.capacidades.has("prontuarios.editar.todos");

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href={`/app/pacientes/${id}`} rotulo="Voltar ao paciente" />}
        titulo={`Prontuário — ${paciente.nome_completo}`}
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 p-4 sm:p-6 lg:p-8">
        <div className="grid gap-4 lg:grid-cols-2">
          <EditorProntuario
            prontuarioId={prontuario.id}
            pacienteId={id}
            corpoInicial={prontuario.corpo}
            atualizadoEmInicial={prontuario.atualizado_em}
            podeEditar={podeEditar}
          />
          <TimelineEvolucoes evolucoes={evolucoes} />
        </div>
      </main>
    </>
  );
}
```

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/app/pacientes/[id]/prontuario/
git commit -m "feat(clinical): página de prontuário com editor e timeline de evoluções"
```

---

## Task 8: UI — Card "Evolução" no detalhe da consulta

**Files:**
- Create: `src/app/app/agenda/[id]/card-evolucao.tsx`
- Modify: `src/app/app/agenda/[id]/page.tsx`

**Interfaces:**
- Consumes: `buscarEvolucaoDaConsulta` (Task 4), `atualizarEvolucao`, `removerEvolucao`, `restaurarEvolucao` (Task 6).
- Produces: card lateral com editor da evolução (quando o fisio é autor ou gestor), ou visualização somente leitura; botões remover/restaurar.

- [ ] **Step 1: Criar `card-evolucao.tsx`**

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ClipboardList, Undo2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  atualizarEvolucao,
  removerEvolucao,
  restaurarEvolucao,
} from "@/modules/clinical/server/evolucao-actions";
import { calcularStatusEvolucao } from "@/modules/clinical/domain/status-evolucao";
import { cn } from "@/lib/utils";

type Evolucao = {
  id: string;
  corpo: string;
  atualizado_em: string;
  removido_em: string | null;
  motivo_remocao: string | null;
  autor_id: string | null;
};

export function CardEvolucao({
  evolucao,
  podeEditar,
}: {
  evolucao: Evolucao;
  podeEditar: boolean;
}) {
  const router = useRouter();
  const [corpo, setCorpo] = useState(evolucao.corpo);
  const [atualizadoEm, setAtualizadoEm] = useState(evolucao.atualizado_em);
  const [pending, startTransition] = useTransition();
  const status = calcularStatusEvolucao({
    corpo: evolucao.corpo,
    removido_em: evolucao.removido_em,
  });
  const dirty = corpo !== evolucao.corpo;

  function salvar() {
    const fd = new FormData();
    fd.set("id", evolucao.id);
    fd.set("atualizado_em", atualizadoEm);
    fd.set("corpo", corpo);
    startTransition(async () => {
      const r = await atualizarEvolucao(fd);
      if (r.ok) {
        toast.success("Evolução salva.");
        setAtualizadoEm(r.dados.atualizado_em);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  function remover() {
    const motivo = window.prompt("Motivo da remoção (opcional):") ?? "";
    const fd = new FormData();
    fd.set("id", evolucao.id);
    fd.set("atualizado_em", atualizadoEm);
    if (motivo.trim()) fd.set("motivo", motivo.trim());
    startTransition(async () => {
      const r = await removerEvolucao(fd);
      if (r.ok) {
        toast.success("Evolução removida.");
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  function restaurar() {
    const fd = new FormData();
    fd.set("id", evolucao.id);
    fd.set("atualizado_em", atualizadoEm);
    startTransition(async () => {
      const r = await restaurarEvolucao(fd);
      if (r.ok) {
        toast.success("Evolução restaurada.");
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardList className="size-4 text-muted-foreground" />
          Evolução
          <Badge
            variant="outline"
            className={cn(
              "ml-auto px-2 text-[11px]",
              status === "pendente" && "border-amber-300 bg-amber-50 text-amber-800",
              status === "preenchida" && "border-emerald-300 bg-emerald-50 text-emerald-800",
              status === "removida" && "border-rose-300 bg-rose-50 text-rose-800",
            )}
          >
            {status}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {status === "removida" ? (
          <>
            <p className="whitespace-pre-wrap text-muted-foreground line-through">
              {evolucao.corpo || "— vazio —"}
            </p>
            {evolucao.motivo_remocao ? (
              <p className="text-xs text-rose-700">
                Motivo: {evolucao.motivo_remocao}
              </p>
            ) : null}
            {podeEditar ? (
              <Button
                variant="outline"
                className="w-full"
                onClick={restaurar}
                disabled={pending}
              >
                <Undo2 className="size-4" /> Restaurar
              </Button>
            ) : null}
          </>
        ) : podeEditar ? (
          <>
            <textarea
              rows={10}
              value={corpo}
              onChange={(e) => setCorpo(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
              placeholder="Procedimentos, resposta do paciente, próximo passo."
              maxLength={10000}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {corpo.length} / 10.000
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={remover}
                  disabled={pending}
                >
                  Remover
                </Button>
                <Button
                  size="sm"
                  onClick={salvar}
                  disabled={!dirty || pending}
                >
                  {pending ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <p className="whitespace-pre-wrap">{corpo || "— vazio —"}</p>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Integrar na página de detalhe da consulta**

Em `src/app/app/agenda/[id]/page.tsx`, adicionar imports:

```tsx
import { buscarEvolucaoDaConsulta } from "@/modules/clinical/server/evolucao-queries";
import { CardEvolucao } from "./card-evolucao";
```

Depois do bloco onde `cobranca` e demais dados são carregados, adicionar:

```tsx
const evolucao = consulta.status === "concluida"
  ? await buscarEvolucaoDaConsulta(id)
  : null;

const minhaFisioId = await (async () => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("fisioterapeutas")
    .select("id")
    .eq("user_id", sessao.usuarioId)
    .maybeSingle();
  return data?.id ?? null;
})();

const podeEditarEvolucao =
  sessao.capacidades.has("evolucoes.gerenciar.todas")
  || (
    sessao.capacidades.has("evolucoes.gerenciar.proprias")
    && evolucao?.autor_id === minhaFisioId
  );
```

(Nota: `createSupabaseServerClient` já é importado na página; se não, adicionar.)

Na coluna direita (dentro do `space-y-4` que já envolve `AcoesConsulta` e `CardFinanceiro`), adicionar depois do `CardFinanceiro`:

```tsx
{evolucao ? (
  <CardEvolucao
    evolucao={{
      id: evolucao.id,
      corpo: evolucao.corpo,
      atualizado_em: evolucao.atualizado_em,
      removido_em: evolucao.removido_em,
      motivo_remocao: evolucao.motivo_remocao,
      autor_id: evolucao.autor_id,
    }}
    podeEditar={podeEditarEvolucao}
  />
) : null}
```

- [ ] **Step 3: Validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/app/app/agenda/[id]/
git commit -m "feat(agenda): card de evolução no detalhe da consulta"
```

---

## Task 9: UI — Botão "Prontuário" no detalhe do paciente + ajustes de nav

**Files:**
- Modify: `src/app/app/pacientes/[id]/page.tsx`

**Interfaces:**
- Produces: botão "Prontuário" no topbar do paciente, visível só pra quem tem acesso; redireciona a `/app/pacientes/[id]/prontuario`.

- [ ] **Step 1: Adicionar botão no topbar**

Em `src/app/app/pacientes/[id]/page.tsx`, dentro de `Topbar` → `acoes`, adicionar antes do botão "Editar":

```tsx
import { Stethoscope } from "lucide-react";
// ...dentro do componente, antes do return, calcular acesso:

const fisioId = await (async () => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("fisioterapeutas")
    .select("id")
    .eq("user_id", auth.sessao.usuarioId)
    .maybeSingle();
  return data?.id ?? null;
})();

const consultasPaciente = await listarConsultasDoPaciente(id, 500);
const podeVerProntuario = temAcessoAoProntuario({
  papeis: [...auth.sessao.papeis],
  fisioId,
  consultasDoPaciente: consultasPaciente.map((c) => ({
    fisioterapeuta_id: c.fisioterapeuta_id,
  })),
});
```

Imports necessários no topo:

```tsx
import { temAcessoAoProntuario } from "@/modules/clinical/domain/acesso-prontuario";
import { createSupabaseServerClient } from "@/lib/supabase/server";
```

(Reaproveitar `listarConsultasDoPaciente` que já é usado na página para o histórico.)

No topbar, adicionar nova ação condicional:

```tsx
acoes={
  <>
    {podeVerProntuario ? (
      <Button asChild variant="outline">
        <Link href={`/app/pacientes/${id}/prontuario`}>
          <Stethoscope className="size-4" /> Prontuário
        </Link>
      </Button>
    ) : null}
    {podeGerenciar ? (
      <>
        <Button asChild variant="outline">
          <Link href={`/app/pacientes/${paciente.id}/editar`}>
            <Pencil className="size-4" /> Editar
          </Link>
        </Button>
        <DialogArquivar paciente={paciente} />
      </>
    ) : null}
  </>
}
```

- [ ] **Step 2: Validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/app/app/pacientes/[id]/page.tsx
git commit -m "feat(pacientes): botão Prontuário no detalhe (condicional por vínculo)"
```

---

## Task 10: Documentação permanente + STATE + fecha TASK 006

**Files:**
- Modify: `docs/data-model.md`
- Modify: `docs/security/permissions-matrix.md`
- Modify: `docs/architecture/overview.md`
- Create: `docs/features/prontuario-clinico.md`
- Create: `tasks/active/006-prontuario-clinico.md`
- Move: `tasks/active/004-pacotes-de-sessao.md` → `tasks/done/` (se ainda não movido)

- [ ] **Step 1: Atualizar `data-model.md`**

Substituir a seção "Clínico e fiscal" por:

```markdown
## Clínico e fiscal

### MedicalRecord (`prontuarios`) — implementado (TASK 006)

Prontuário longitudinal do paciente. 1:1 paciente_id (UNIQUE). Corpo em Markdown texto livre (max 50.000 chars). Nasce automaticamente vazio ao inserir paciente (trigger `criar_prontuario_na_insercao_paciente`). Imutável no sentido "nunca deletado" (ON DELETE RESTRICT + RLS DELETE negada). Edição livre com histórico append-only em `historico_mudancas_prontuario`.

### ClinicalNote (`evolucoes`) — implementado (TASK 006)

Evolução por consulta concluída. 1:1 consulta_id (UNIQUE). Nasce automaticamente vazia quando consulta vira `concluida` (trigger idempotente). Soft-delete via `removido_em` + motivo. Edição livre pelo autor (ou gestor/admin) com histórico append-only (`historico_mudancas_evolucao` com `acao` = editou/removeu/restaurou).

### MedicalReadAudit (`eventos_leitura_prontuario`) — implementado (TASK 006)

Trilha LGPD de leitura. Toda server query de leitura do prontuário insere row (`prontuario_id`, `leitor_id`, `lido_em`). Append-only (REVOKE UPDATE, DELETE). Preparação pra TASK futura "relatório LGPD de acesso".
```

Em "Invariantes iniciais", adicionar:

```markdown
- Prontuário e evolução nunca são deletados; soft-delete e histórico garantem rastreabilidade clínica.
- Edição de prontuário/evolução sempre carimba corpo anterior em histórico append-only.
- Fisioterapeuta só acessa prontuário de paciente com quem tem/teve consulta.
```

- [ ] **Step 2: Atualizar `permissions-matrix.md`**

Adicionar à tabela "Capacidades técnicas implementadas":

```markdown
| `prontuarios.ler.vinculados` (TASK 006) | — | ✅ | — | — |
| `prontuarios.ler.todos` (TASK 006) | — | — | ✅ | ✅ |
| `prontuarios.editar.vinculados` (TASK 006) | — | ✅ | — | — |
| `prontuarios.editar.todos` (TASK 006) | — | — | ✅ | ✅ |
| `evolucoes.gerenciar.proprias` (TASK 006) | — | ✅ | — | — |
| `evolucoes.gerenciar.todas` (TASK 006) | — | — | ✅ | ✅ |
```

- [ ] **Step 3: Atualizar `architecture/overview.md`**

Trocar linha de clinical:

```markdown
- clinical: prontuário por paciente + evolução por consulta concluída — **implementado (TASK 006)**.
```

- [ ] **Step 4: Criar `docs/features/prontuario-clinico.md`**

```markdown
# Feature — Prontuário clínico

Entregue na TASK 006.

## O que esta feature permite

- Prontuário por paciente (1 por paciente) com texto livre em Markdown.
- Evolução por consulta concluída (1 por consulta), também em Markdown.
- Nasce automaticamente: prontuário na criação do paciente; evolução na conclusão da consulta.
- Edição livre pelo autor (ou gestor/admin), com histórico append-only de todas as versões.
- Soft-delete de evolução com motivo opcional; restauração também registrada.
- Página `/app/pacientes/[id]/prontuario` com editor + timeline.
- Card de evolução no detalhe da consulta concluída.
- Auditoria LGPD de leitura via `eventos_leitura_prontuario`.

## Garantias

- `UNIQUE(paciente_id)` em prontuarios e `UNIQUE(consulta_id)` em evolucoes.
- Trigger `criar_evolucao_na_conclusao_consulta` idempotente — reverter status não duplica evolução.
- RLS: fisio só vê prontuário dos pacientes com quem tem consulta (via `fisioterapeuta_do_usuario_atual()`).
- Histórico e auditoria append-only (REVOKE UPDATE, DELETE).
- Edição direta de prontuário/evolução via REST bypassa auditoria LGPD de leitura — limitação aceita no MVP; fechado em TASK pré-produção.

## Limitações herdadas para outras TASKs

- Anexos (fotos, PDF de laudo): não implementado; TASK futura.
- Relatório LGPD "quem acessou meu prontuário": tabela existe, UI não.
- Campos clínicos estruturados obrigatórios: não; texto livre.
- Templates de evolução: não; texto livre.
- Assinatura digital/CRF: não; TASK pré-produção.

## Arquivos principais

- **Banco:** `supabase/migrations/20261014100000_prontuario_clinico.sql`.
- **Domínio:** `src/modules/clinical/domain/` (types, Zod, funções puras).
- **Server:** `src/modules/clinical/server/` (queries com auditoria + actions).
- **UI:** `src/app/app/pacientes/[id]/prontuario/`, `src/app/app/agenda/[id]/card-evolucao.tsx`.
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-10-14-prontuario-clinico-design.md`.
- Plan: `docs/superpowers/plans/2026-10-14-prontuario-clinico.md`.
- ADR-0011: `docs/decisions/0011-prontuario-auto-criado-por-trigger.md`.
```

- [ ] **Step 5: Criar `tasks/active/006-prontuario-clinico.md`**

```markdown
# TASK 006 — Prontuário clínico

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- Migration `20261014100000_prontuario_clinico` aplicada: 5 tabelas (prontuarios, evolucoes, historico_mudancas_prontuario, historico_mudancas_evolucao, eventos_leitura_prontuario), 4 triggers (criar prontuário na inserção de paciente, criar evolução na conclusão de consulta idempotente, histórico de prontuário antes de UPDATE, histórico de evolução antes de UPDATE com ação derivada), RLS por vínculo + append-only em histórico e auditoria.
- ADR-0011 commitado (auto-criação por trigger).
- Capacidades novas (6): `prontuarios.ler.vinculados/todos`, `prontuarios.editar.vinculados/todos`, `evolucoes.gerenciar.proprias/todas` + 17 testes.
- Módulo `clinical`: domínio (types, Zod, status derivado puro com 4 testes, sanitização Markdown com 5 testes, acesso puro com 6 testes), server (queries com auditoria LGPD de leitura, actions atualizar/remover/restaurar).
- UI: página `/app/pacientes/[id]/prontuario` com editor (textarea Markdown) + timeline de evoluções; card de evolução no detalhe da consulta concluída com remove/restore; botão "Prontuário" no topbar do paciente condicional por acesso.
- Docs permanentes atualizadas: `data-model.md`, `security/permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/prontuario-clinico.md`.

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migration: zero ERROR novos.
- Smoke manual pendente (responsável valida):
  - Criar paciente → prontuário vazio nasce.
  - Concluir consulta → evolução vazia nasce; reverter + reconcluir não duplica.
  - Fisio A atende X e vê prontuário; Fisio B sem vínculo não vê (nem botão).
  - Edição salva histórico; mostra versões.
  - Soft-delete e restauração funcionam.
  - Gestor edita evolução de outro fisio.
  - Recepção não vê nada clínico.
  - Query de leitura grava linha em `eventos_leitura_prontuario`.

## Próxima ação

TASK 007 — Repasse mensal ou TASK 008 — Fiscal/reembolso.
```

- [ ] **Step 6: Mover STATE da TASK 004 se ainda em `active/`**

```bash
git mv tasks/active/004-pacotes-de-sessao.md tasks/done/ 2>/dev/null || true
```

- [ ] **Step 7: Validate + commit**

Run: `npm run validate`
Expected: PASS.

```bash
git add docs/ tasks/
git commit -m "docs: TASK 006 permanent docs, feature spec, STATE and close"
```

---

## Final checklist

Após todos os commits:

- [ ] `npm run validate` passa (lint, typecheck, testes, build).
- [ ] Advisors Supabase sem novos ERRORs.
- [ ] Spec e plan commitados em `docs/superpowers/`.
- [ ] ADR-0011 commitado.
- [ ] `tasks/active/006-prontuario-clinico.md` existe com STATE Done.
- [ ] Trigger de criação idempotente (reverter + reconcluir não duplica evolução).
- [ ] Trigger não cria evolução para cancelada/falta.
- [ ] RLS: fisio sem vínculo bloqueado em SELECT/UPDATE.
- [ ] RLS: fisio tenta UPDATE evolução de outro fisio é bloqueado.
- [ ] Server action de leitura grava `eventos_leitura_prontuario`.
- [ ] Soft-delete + restauração funcionam na UI.
- [ ] Botão "Prontuário" não aparece pra recepção.
- [ ] Botão "Prontuário" não aparece pra fisio sem vínculo.

TASK 006 encerrada.
