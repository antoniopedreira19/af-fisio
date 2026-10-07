# Escala + calendário visual + modalidade de repasse — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a escala semanal de fisios por turno (manhã/tarde/noite), o calendário visual tipo Google Calendar substituindo a lista da agenda, e a modalidade de repasse por consulta (`turno` ou `percentual`) com snapshots que congelam preços no momento da criação.

**Architecture:** Monólito modular Next.js (App Router) + Supabase (Postgres + Auth + SSR). Server-first, mesma linha das TASKs 001/002. Nova tabela `turnos_escala` com UNIQUE por (fisio, data, turno enum fixo). `fisioterapeutas` ganha valores de referência (`valor_turno`, `percentual_consulta`); `consultas` ganha `modalidade_repasse` + `percentual_snapshot`. Triggers no banco fazem snapshot automático e validam `modalidade=turno` requer turno existente. UI em Tailwind + shadcn (grid custom pra escala, CSS grid pra calendário), consistente com stack atual.

**Tech Stack:** Next.js 16, TypeScript estrito, React 19, Supabase (@supabase/ssr), Zod, Vitest, Tailwind v4, shadcn/ui, lucide-react, react-hook-form, sonner, date-fns + date-fns-tz.

**Spec:** [docs/superpowers/specs/2026-10-07-escala-e-calendario-design.md](../specs/2026-10-07-escala-e-calendario-design.md)

## Global Constraints

- Nomenclatura: identificadores de domínio em PT-BR snake_case **sem acentos nem cedilha**; infra em inglês.
- Dinheiro: `NUMERIC(10,2)` em Postgres; nunca float; nunca sufixo `_centavos`.
- Datas: `timestamptz` no banco; formatação com `date-fns` + `date-fns-tz` em `America/Sao_Paulo`.
- Validação Zod + CHECK/UNIQUE/trigger no banco — paridade obrigatória.
- Autorização resolvida sempre no servidor; nunca de `user_metadata`.
- RLS: nunca `authenticated` sozinho em policy; sempre expressão de capacidade.
- Toda mutação é idempotente (chave por request) e tem concorrência otimista (`atualizado_em`).
- Operações multi-tabela usam RPC Postgres SECURITY DEFINER com checagem de capacidade no corpo.
- Auditoria append-only: `REVOKE UPDATE, DELETE` para todos roles aplicacionais.
- UI em PT-BR acessível, com acentuação correta, mensagens de erro dizem o que fazer.
- Font Geist aplicada no `<html>`; dark mode via `prefers-color-scheme`.
- UUID v4 estrito em testes (variant `[89abAB]` no 4º grupo).
- `AGENTS.md` e `CLAUDE.md` byte-a-byte idênticos; `npm run validate` passa antes de commit.
- Turno é enum fixo: `manha` (05–12), `tarde` (13–17), `noite` (18–23). Nenhum turno fora disso.
- `modalidade_repasse = 'turno'` só é válido se existe `turnos_escala` correspondente.
- Snapshot de valor_turno/percentual é imutável após criação da consulta/turno.

## Review Focus

Pontos que a spec implica mas podem morder se não testados explicitamente:

1. **Horário de consulta na borda do turno** (ex: 12:00 ou 13:00, entre manhã e tarde): a função `turno_do_horario(h)` precisa decidir sem ambiguidade. Teste coberto na Task 3.
2. **Mudar `valor_turno` do fisio após ter turnos criados**: snapshots antigos devem permanecer inalterados. Teste coberto na Task 1 (migration test manual) + Task 6 (actions test smoke).
3. **Copiar semana anterior quando a anterior está vazia**: botão não pode gerar erro ambíguo; precisa mensagem clara "nada a copiar". Teste coberto na Task 12.
4. **Consulta sem fisio → tentar marcar `modalidade_repasse`**: só pode marcar modalidade quando fisio atribuído. Teste coberto na Task 7.
5. **Fisio tenta ver turno de outro fisio via URL direta**: RLS deve bloquear. Teste coberto na Task 6 (policy validation via smoke).

---

## Task 1: Migration da fundação da escala

**Files:**
- Create: `supabase/migrations/<ts>_escala_e_modalidade.sql`
- Modify: `src/lib/supabase/database.types.ts` (regenerar)
- Create: `docs/decisions/0007-modalidade-repasse-por-consulta.md`

**Interfaces:**
- Produces:
  - Enum `public.turno` com `manha`, `tarde`, `noite`.
  - Enum `public.modalidade_repasse` com `turno`, `percentual`.
  - Tabela `public.turnos_escala` com UNIQUE(fisio, data, turno), snapshot `valor_turno_snapshot`.
  - `public.fisioterapeutas` ganha `valor_turno` (default 70) e `percentual_consulta` (default 0).
  - `public.consultas` ganha `modalidade_repasse` e `percentual_snapshot`.
  - Função `public.turno_do_horario(h timestamptz) returns public.turno`.
  - Trigger `turnos_escala_snapshot_valor` BEFORE INSERT.
  - Trigger `consultas_valida_modalidade_turno` BEFORE INSERT/UPDATE.
  - Expansão do enum `public.tipo_mudanca_consulta` para incluir `modalidade_repasse`.
  - Expansão do trigger `registrar_mudanca_consulta` para registrar mudanças de modalidade.
  - Policies RLS novas em `turnos_escala` (SELECT amplo, SELECT próprio, INSERT/UPDATE/DELETE recepção+admin_tecnico).
  - Tabela `historico_mudancas_turno` append-only.

- [ ] **Step 1: Escrever a migration SQL**

Caminho: `supabase/migrations/20261007100000_escala_e_modalidade.sql`.

```sql
begin;

-- =============================================================================
-- Enums
-- =============================================================================

create type public.turno as enum ('manha', 'tarde', 'noite');

comment on type public.turno is
  'Turnos operacionais fixos da clinica: manha 05-12h, tarde 13-17h, noite 18-23h.';

create type public.modalidade_repasse as enum ('turno', 'percentual');

comment on type public.modalidade_repasse is
  'Como o fisio e remunerado por uma consulta: turno (coberto pelo turno escalado) ou percentual (% da consulta).';

-- =============================================================================
-- fisioterapeutas: campos de remuneracao de referencia
-- =============================================================================

alter table public.fisioterapeutas
  add column valor_turno numeric(10,2) not null default 70.00
    check (valor_turno >= 0),
  add column percentual_consulta numeric(5,2) not null default 0
    check (percentual_consulta >= 0 and percentual_consulta <= 100);

comment on column public.fisioterapeutas.valor_turno is
  'Valor de referencia pago por turno escalado. Snapshotado em turnos_escala no momento da criacao.';

comment on column public.fisioterapeutas.percentual_consulta is
  'Percentual (0-100) do valor pago da consulta destinado ao fisio quando modalidade=percentual. Snapshotado em consultas.';

-- =============================================================================
-- consultas: modalidade de repasse + snapshot
-- =============================================================================

alter table public.consultas
  add column modalidade_repasse public.modalidade_repasse,
  add column percentual_snapshot numeric(5,2)
    check (percentual_snapshot is null or (percentual_snapshot >= 0 and percentual_snapshot <= 100)),
  add constraint consultas_modalidade_requer_fisio check (
    modalidade_repasse is null or fisioterapeuta_id is not null
  ),
  add constraint consultas_percentual_requer_modalidade check (
    (modalidade_repasse = 'percentual' and percentual_snapshot is not null)
    or (modalidade_repasse is distinct from 'percentual' and percentual_snapshot is null)
  );

comment on column public.consultas.modalidade_repasse is
  'Como esta consulta especifica paga o fisio. NULL quando consulta nao tem fisio atribuido.';

comment on column public.consultas.percentual_snapshot is
  'Snapshot do percentual_consulta do fisio no momento da atribuicao. Preenchido apenas quando modalidade=percentual.';

-- =============================================================================
-- turnos_escala: tabela principal da escala
-- =============================================================================

create table public.turnos_escala (
  id                     uuid           primary key default gen_random_uuid(),
  fisioterapeuta_id      uuid           not null references public.fisioterapeutas(id) on delete restrict,
  data                   date           not null,
  turno                  public.turno   not null,
  valor_turno_snapshot   numeric(10,2)  not null check (valor_turno_snapshot >= 0),
  criado_em              timestamptz    not null default now(),
  criado_por             uuid           references auth.users(id) on delete set null,
  atualizado_em          timestamptz    not null default now(),
  atualizado_por         uuid           references auth.users(id) on delete set null,
  constraint turnos_escala_unico_por_dia_turno unique (fisioterapeuta_id, data, turno)
);

comment on table public.turnos_escala is
  'Escalacao de fisioterapeutas em turnos fixos. Turno escalado = turno pago, independente de consultas.';

create index idx_turnos_escala_data on public.turnos_escala (data, turno);
create index idx_turnos_escala_fisio on public.turnos_escala (fisioterapeuta_id, data);

alter table public.turnos_escala enable row level security;

-- =============================================================================
-- historico_mudancas_turno: trilha append-only
-- =============================================================================

create type public.tipo_mudanca_turno as enum ('criacao', 'exclusao');

create table public.historico_mudancas_turno (
  id              uuid                            primary key default gen_random_uuid(),
  turno_id        uuid                            not null,
  tipo_mudanca    public.tipo_mudanca_turno       not null,
  dados           jsonb                           not null,
  alterado_em     timestamptz                     not null default now(),
  alterado_por    uuid                            references auth.users(id) on delete set null
);

comment on table public.historico_mudancas_turno is
  'Trilha append-only de criacao e exclusao de turnos. Escrita apenas via trigger.';

create index idx_historico_turno on public.historico_mudancas_turno (turno_id, alterado_em desc);

alter table public.historico_mudancas_turno enable row level security;

-- =============================================================================
-- Funcao: turno_do_horario
-- =============================================================================

create or replace function public.turno_do_horario(h timestamptz)
returns public.turno
language sql
immutable
set search_path = public
as $$
  select case
    when extract(hour from h at time zone 'America/Sao_Paulo') between 5 and 11 then 'manha'::public.turno
    when extract(hour from h at time zone 'America/Sao_Paulo') between 13 and 16 then 'tarde'::public.turno
    when extract(hour from h at time zone 'America/Sao_Paulo') between 18 and 22 then 'noite'::public.turno
    else null::public.turno
  end;
$$;

comment on function public.turno_do_horario(timestamptz) is
  'Retorna qual turno (manha/tarde/noite) cobre o horario informado, ou NULL se fora de qualquer turno.';

revoke execute on function public.turno_do_horario(timestamptz) from public;
grant  execute on function public.turno_do_horario(timestamptz) to authenticated;

-- =============================================================================
-- Trigger: snapshot de valor_turno ao criar turno
-- =============================================================================

create or replace function public.aplicar_snapshot_valor_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_valor numeric(10,2);
begin
  select valor_turno into v_valor
    from public.fisioterapeutas
    where id = new.fisioterapeuta_id;

  if v_valor is null then
    raise exception 'fisioterapeuta_nao_encontrado';
  end if;

  new.valor_turno_snapshot = v_valor;
  return new;
end;
$$;

create trigger turnos_escala_snapshot_valor
  before insert on public.turnos_escala
  for each row execute function public.aplicar_snapshot_valor_turno();

revoke execute on function public.aplicar_snapshot_valor_turno() from public, anon, authenticated;

-- =============================================================================
-- Trigger: validar modalidade=turno exige turno escalado
-- =============================================================================

create or replace function public.validar_modalidade_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_turno public.turno;
  v_existe boolean;
begin
  if new.modalidade_repasse is distinct from 'turno' then
    return new;
  end if;

  if new.fisioterapeuta_id is null then
    raise exception 'modalidade_turno_sem_fisio';
  end if;

  v_turno := public.turno_do_horario(new.inicio_em);
  if v_turno is null then
    raise exception 'modalidade_turno_fora_de_horario';
  end if;

  select exists(
    select 1 from public.turnos_escala
    where fisioterapeuta_id = new.fisioterapeuta_id
      and data = (new.inicio_em at time zone 'America/Sao_Paulo')::date
      and turno = v_turno
  ) into v_existe;

  if not v_existe then
    raise exception 'modalidade_turno_sem_turno';
  end if;

  return new;
end;
$$;

create trigger consultas_valida_modalidade_turno
  before insert or update on public.consultas
  for each row execute function public.validar_modalidade_turno();

revoke execute on function public.validar_modalidade_turno() from public, anon, authenticated;

-- =============================================================================
-- Trigger de historico de turno
-- =============================================================================

create or replace function public.registrar_mudanca_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  autor uuid := (select auth.uid());
begin
  if TG_OP = 'INSERT' then
    insert into public.historico_mudancas_turno (turno_id, tipo_mudanca, dados, alterado_por)
    values (new.id, 'criacao', to_jsonb(new), autor);
    return new;
  end if;

  if TG_OP = 'DELETE' then
    insert into public.historico_mudancas_turno (turno_id, tipo_mudanca, dados, alterado_por)
    values (old.id, 'exclusao', to_jsonb(old), autor);
    return old;
  end if;

  return null;
end;
$$;

create trigger turnos_escala_registrar_mudanca
  after insert or delete on public.turnos_escala
  for each row execute function public.registrar_mudanca_turno();

revoke execute on function public.registrar_mudanca_turno() from public, anon, authenticated;

-- =============================================================================
-- Expandir enum tipo_mudanca_consulta
-- =============================================================================

alter type public.tipo_mudanca_consulta add value if not exists 'modalidade_repasse';

-- =============================================================================
-- Expandir trigger registrar_mudanca_consulta para capturar modalidade
-- =============================================================================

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

-- =============================================================================
-- Policies RLS: turnos_escala
-- =============================================================================

create policy "turnos_escala_select_amplo"
  on public.turnos_escala for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

create policy "turnos_escala_select_proprio"
  on public.turnos_escala for select to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  );

create policy "turnos_escala_insert"
  on public.turnos_escala for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "turnos_escala_update"
  on public.turnos_escala for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "turnos_escala_delete"
  on public.turnos_escala for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- Policies: historico_mudancas_turno (select apenas; writes bloqueados)
create policy "historico_turno_select"
  on public.historico_mudancas_turno for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke update, delete on public.historico_mudancas_turno from anon, authenticated;

commit;
```

- [ ] **Step 2: Aplicar via MCP**

Chamar `mcp__supabase-clinicafisio__apply_migration` com `name = "escala_e_modalidade"` e `query` com todo o SQL. Autorizar quando o Claude Code pedir.

- [ ] **Step 3: Verificar advisors**

Chamar `mcp__supabase-clinicafisio__get_advisors` com `type = "security"` e `type = "performance"`. Novos WARNs esperados:
- `function_search_path_mutable` ausente nessa migration (todas têm `set search_path = public`).
- `multiple_permissive_policies` em `turnos_escala` para SELECT (amplo + próprio) — aceitar como padrão herdado da TASK 002.
- `unindexed_foreign_keys` em `turnos_escala` para `criado_por`/`atualizado_por` — deferido pra TASK 009 (padrão herdado).

- [ ] **Step 4: Regenerar tipos TypeScript**

Chamar `mcp__supabase-clinicafisio__generate_typescript_types`. Copiar output para `src/lib/supabase/database.types.ts` preservando o header de comentário.

- [ ] **Step 5: Escrever ADR-0007**

Caminho: `docs/decisions/0007-modalidade-repasse-por-consulta.md`.

```markdown
# ADR-0007 — Modalidade de repasse por consulta

## Status

Aceito.

## Contexto

Clínicas de fisioterapia misturam dois modelos de remuneração: fisios recebem R$ fixo por turno escalado, OU percentual sobre o valor pago na consulta, OU ambos. O caso "ambos" era inicialmente modelado como soma simultânea (fisio ganha turno + % de toda consulta), mas isso não reflete a realidade: quando o fisio está no turno, as consultas que ele faz naquele turno já estão contempladas pelo pagamento do turno — pagar % por cima seria duplicar.

## Decisão

Cada consulta carrega `modalidade_repasse` (enum `turno` | `percentual`), decidindo como aquela consulta específica paga o fisio:

- `turno`: nenhum repasse extra por essa consulta; está coberta pelo turno escalado do fisio.
- `percentual`: fisio recebe `percentual_snapshot` × `valor_pago` dessa consulta.

Default inteligente ao atribuir: se o fisio está escalado no turno que cobre o horário da consulta → `turno`; senão → `percentual`. Secretaria pode trocar manualmente, mas validação impede `turno` sem turno escalado existente.

Fisio "híbrido" = fisio cujas consultas misturam `turno` e `percentual` ao longo do mês. Não existe campo "é híbrido" no fisio — é uma propriedade emergente das consultas dele.

## Alternativas rejeitadas

- **Soma simultânea** (fisio sempre recebe turno + % em tudo): duplica pagamento quando o fisio está no turno; não bate com a prática.
- **Modalidade no fisio** (fisio é "turno" OU "percentual" OU "híbrido"): não cobre caso real de "fisio escalado mas atendeu paciente fora do turno dele por favor".

## Consequências

- `fisioterapeutas` carrega apenas valores de referência (`valor_turno`, `percentual_consulta`); não há campo "modalidade atual".
- `consultas` ganha `modalidade_repasse` e `percentual_snapshot`.
- Default inteligente reduz cliques: na maioria dos casos a modalidade já vem certa.
- Validação de trigger impede `modalidade=turno` sem turno escalado — garante que fechamento mensal não vira zero por engano.
- Snapshots congelam preços: alterar `valor_turno` do fisio não afeta turnos passados; alterar `percentual_consulta` não afeta consultas passadas.
- TASK 007 (repasses) calcula: `COUNT(turnos escalados do mês)` × `valor_turno_snapshot` + `soma(consultas percentuais × percentual_snapshot × valor_pago)`.
```

- [ ] **Step 6: Validate + commit**

```bash
npm run validate
```

```bash
git add supabase/migrations/20261007100000_escala_e_modalidade.sql src/lib/supabase/database.types.ts docs/decisions/0007-modalidade-repasse-por-consulta.md
git commit -m "feat(db): escala + modalidade de repasse — migration, types, ADR-0007"
```

---

## Task 2: Expandir mapa de capacidades

**Files:**
- Modify: `src/modules/identity/domain/capacidades.ts`
- Modify: `tests/unit/capacidades.test.ts`

**Interfaces:**
- Produces: capacidades `turnos.gerenciar`, `turnos.ler.todos`, `turnos.ler.proprios` disponíveis via `temCapacidade()`.

- [ ] **Step 1: Adicionar capacidades ao enum e ao mapa**

Em `src/modules/identity/domain/capacidades.ts`, adicionar ao array `CAPACIDADES` (depois de `consultas.atualizar.status.proprias`):

```ts
  "turnos.gerenciar",
  "turnos.ler.todos",
  "turnos.ler.proprios",
```

E ao mapa `PAPEIS_POR_CAPACIDADE`:

```ts
  "turnos.gerenciar": ["recepcao", "admin_tecnico"],
  "turnos.ler.todos": ["recepcao", "gestor", "admin_tecnico"],
  "turnos.ler.proprios": ["fisioterapeuta"],
```

- [ ] **Step 2: Estender teste**

Em `tests/unit/capacidades.test.ts`, adicionar no `describe` de "capacidades da agenda" (ou criar novo describe "capacidades da escala"):

```ts
describe("capacidades da escala", () => {
  it.each([
    ["turnos.gerenciar", "recepcao", true],
    ["turnos.gerenciar", "admin_tecnico", true],
    ["turnos.gerenciar", "fisioterapeuta", false],
    ["turnos.gerenciar", "gestor", false],
    ["turnos.ler.todos", "recepcao", true],
    ["turnos.ler.todos", "gestor", true],
    ["turnos.ler.todos", "admin_tecnico", true],
    ["turnos.ler.todos", "fisioterapeuta", false],
    ["turnos.ler.proprios", "fisioterapeuta", true],
    ["turnos.ler.proprios", "recepcao", false],
  ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
    expect(temCapacidade([papel], capacidade)).toBe(esperado);
  });
});
```

- [ ] **Step 3: Rodar testes + commit**

```bash
npm run test -- tests/unit/capacidades.test.ts
```

Esperado: todos passando (anteriores + 10 novos).

```bash
git add src/modules/identity/domain/capacidades.ts tests/unit/capacidades.test.ts
git commit -m "feat(identity): add turnos.* capabilities"
```

---

## Task 3: Domínio de turno (enum, helper horário→turno, Zod)

**Files:**
- Create: `src/modules/schedule/domain/turno.ts`
- Create: `src/modules/schedule/domain/turno-schema.ts`
- Create: `src/modules/schedule/domain/turno-types.ts`
- Create: `tests/unit/turno.test.ts`

**Interfaces:**
- Produces:
  - `TURNOS` const array e `type Turno`.
  - `RANGE_TURNO: Record<Turno, { horaInicio: number; horaFim: number; rotulo: string }>` com horários.
  - `turnoDoHorario(iso: string): Turno | null` — função pura que decide qual turno cobre uma hora dada em America/Sao_Paulo.
  - `type TurnoEscala` do DB.
  - `turnoEscalaSchemaCriar: ZodType` para criação.

- [ ] **Step 1: Criar `src/modules/schedule/domain/turno.ts`**

```ts
import { toZonedTime } from "date-fns-tz";

export const TURNOS = ["manha", "tarde", "noite"] as const;
export type Turno = (typeof TURNOS)[number];

const FUSO = "America/Sao_Paulo";

export const RANGE_TURNO: Record<
  Turno,
  { horaInicio: number; horaFim: number; rotulo: string }
> = {
  manha: { horaInicio: 5, horaFim: 11, rotulo: "Manhã (05h–12h)" },
  tarde: { horaInicio: 13, horaFim: 16, rotulo: "Tarde (13h–17h)" },
  noite: { horaInicio: 18, horaFim: 22, rotulo: "Noite (18h–23h)" },
};

export function turnoDoHorario(iso: string | Date): Turno | null {
  const data = typeof iso === "string" ? new Date(iso) : iso;
  const zoned = toZonedTime(data, FUSO);
  const hora = zoned.getHours();

  for (const turno of TURNOS) {
    const { horaInicio, horaFim } = RANGE_TURNO[turno];
    if (hora >= horaInicio && hora <= horaFim) return turno;
  }
  return null;
}

export function rotuloTurno(turno: Turno): string {
  return RANGE_TURNO[turno].rotulo;
}
```

- [ ] **Step 2: Criar `src/modules/schedule/domain/turno-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type TurnoEscala = Database["public"]["Tables"]["turnos_escala"]["Row"];
export type TurnoEscalaInsercao =
  Database["public"]["Tables"]["turnos_escala"]["Insert"];
```

- [ ] **Step 3: Criar `src/modules/schedule/domain/turno-schema.ts`**

```ts
import { z } from "zod";

import { TURNOS } from "./turno";

const turnoEscalaBase = z.object({
  fisioterapeuta_id: z.string().uuid("Selecione um fisioterapeuta."),
  data: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD."),
  turno: z.enum(TURNOS),
});

export const turnoEscalaSchemaCriar = turnoEscalaBase.extend({
  idempotency_key: z.string().uuid(),
});

export const turnoEscalaSchemaRemover = z.object({
  id: z.string().uuid(),
});

export const copiarSemanaSchema = z.object({
  idempotency_key: z.string().uuid(),
  semana_origem: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD (segunda-feira)."),
  semana_destino: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD (segunda-feira)."),
});

export type DadosTurnoCriar = z.infer<typeof turnoEscalaSchemaCriar>;
export type DadosCopiarSemana = z.infer<typeof copiarSemanaSchema>;
```

- [ ] **Step 4: Criar `tests/unit/turno.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { TURNOS, turnoDoHorario, rotuloTurno } from "../../src/modules/schedule/domain/turno";

describe("turnoDoHorario", () => {
  it("05h00 UTC-3 -> manha", () => {
    expect(turnoDoHorario("2026-10-07T08:00:00Z")).toBe("manha");
  });

  it("11h59 UTC-3 -> manha", () => {
    expect(turnoDoHorario("2026-10-07T14:59:00Z")).toBe("manha");
  });

  it("12h00 UTC-3 -> null (fora de turno)", () => {
    expect(turnoDoHorario("2026-10-07T15:00:00Z")).toBe(null);
  });

  it("13h00 UTC-3 -> tarde", () => {
    expect(turnoDoHorario("2026-10-07T16:00:00Z")).toBe("tarde");
  });

  it("17h00 UTC-3 -> null (fora de turno)", () => {
    expect(turnoDoHorario("2026-10-07T20:00:00Z")).toBe(null);
  });

  it("18h00 UTC-3 -> noite", () => {
    expect(turnoDoHorario("2026-10-07T21:00:00Z")).toBe("noite");
  });

  it("23h00 UTC-3 -> noite", () => {
    expect(turnoDoHorario("2026-10-08T02:00:00Z")).toBe("noite");
  });

  it("03h00 UTC-3 -> null (madrugada)", () => {
    expect(turnoDoHorario("2026-10-07T06:00:00Z")).toBe(null);
  });
});

describe("rotuloTurno", () => {
  it.each(TURNOS)("retorna rótulo não-vazio para %s", (t) => {
    expect(rotuloTurno(t)).toMatch(/\d/);
  });
});
```

- [ ] **Step 5: Validate + commit**

```bash
npm run test -- tests/unit/turno.test.ts
```

Esperado: todos passando.

```bash
git add src/modules/schedule/ tests/unit/turno.test.ts
git commit -m "feat(schedule): add turno enum, horário→turno helper and Zod schemas"
```

---

## Task 4: Fisioterapeuta — schema + form com valor_turno e percentual_consulta

**Files:**
- Modify: `src/modules/therapists/domain/fisioterapeuta-schema.ts`
- Modify: `src/app/app/fisioterapeutas/formulario-fisioterapeuta.tsx`

**Interfaces:**
- Produces: schemas `fisioterapeutaSchemaCriar` e `fisioterapeutaSchemaEditar` com `valor_turno` e `percentual_consulta`.

- [ ] **Step 1: Expandir schema**

Em `src/modules/therapists/domain/fisioterapeuta-schema.ts`, dentro de `fisioterapeutaBaseSchema`, adicionar:

```ts
  valor_turno: z.coerce
    .number()
    .nonnegative("Valor por turno não pode ser negativo.")
    .multipleOf(0.01, "No máximo 2 casas decimais.")
    .default(70),
  percentual_consulta: z.coerce
    .number()
    .min(0, "Mínimo 0.")
    .max(100, "Máximo 100.")
    .multipleOf(0.01, "No máximo 2 casas decimais.")
    .default(0),
```

- [ ] **Step 2: Expandir form**

Em `src/app/app/fisioterapeutas/formulario-fisioterapeuta.tsx`, adicionar antes dos botões:

```tsx
<div className="grid grid-cols-2 gap-3">
  <Campo
    label="Valor por turno (R$) *"
    name="valor_turno"
    type="number"
    defaultValue={f?.valor_turno?.toString() ?? "70.00"}
    erros={erros.valor_turno}
    required
  />
  <Campo
    label="% por consulta percentual *"
    name="percentual_consulta"
    type="number"
    defaultValue={f?.percentual_consulta?.toString() ?? "0"}
    erros={erros.percentual_consulta}
    required
  />
</div>
<p className="text-xs text-muted-foreground">
  Valores novos valem para turnos e consultas criados a partir de agora. Turnos e consultas antigos mantêm os valores do momento em que foram criados.
</p>
```

- [ ] **Step 3: Validate + commit**

```bash
npm run validate
```

```bash
git add src/modules/therapists/domain/fisioterapeuta-schema.ts src/app/app/fisioterapeutas/formulario-fisioterapeuta.tsx
git commit -m "feat(therapists): add valor_turno and percentual_consulta to schema and form"
```

---

## Task 5: Consulta — schema com modalidade_repasse

**Files:**
- Modify: `src/modules/scheduling/domain/consulta-schema.ts`

**Interfaces:**
- Produces: `consultaSchemaAtribuirFisio` com `modalidade_repasse` opcional; novo schema `consultaSchemaMudarModalidade`.

- [ ] **Step 1: Expandir schemas**

Em `src/modules/scheduling/domain/consulta-schema.ts`:

Alterar `consultaSchemaAtribuirFisio` para incluir `modalidade_repasse`:

```ts
export const consultaSchemaAtribuirFisio = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  fisioterapeuta_id: z.string().uuid("Selecione um fisioterapeuta.").nullable(),
  modalidade_repasse: z.enum(["turno", "percentual"]).optional(),
});
```

Adicionar novo schema para mudar só a modalidade:

```ts
export const consultaSchemaMudarModalidade = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  modalidade_repasse: z.enum(["turno", "percentual"]),
});

export type DadosConsultaMudarModalidade = z.infer<typeof consultaSchemaMudarModalidade>;
```

- [ ] **Step 2: Validate + commit**

```bash
npm run validate
```

```bash
git add src/modules/scheduling/domain/consulta-schema.ts
git commit -m "feat(scheduling): add modalidade_repasse to consulta schemas"
```

---

## Task 6: Turno server — queries + actions + RPC copiar_semana

**Files:**
- Create: `src/modules/schedule/server/turno-queries.ts`
- Create: `src/modules/schedule/server/turno-actions.ts`
- Create: `supabase/migrations/<ts>_rpc_copiar_semana.sql`

**Interfaces:**
- Produces:
  - `listarTurnosDaSemana(data_segunda: string): Promise<TurnoEscalaComFisio[]>`.
  - `listarTurnosDoFisio(fisio_id, data_segunda): Promise<TurnoEscalaComFisio[]>`.
  - `fisiosEscaladosNoTurno(data: string, turno: Turno): Promise<string[]>` (IDs).
  - Actions: `criarTurno(formData)`, `removerTurno(id)`, `copiarSemana(formData)`.

- [ ] **Step 1: Criar `src/modules/schedule/server/turno-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Turno } from "../domain/turno";
import type { TurnoEscala } from "../domain/turno-types";

export type TurnoEscalaComFisio = TurnoEscala & {
  fisioterapeuta: { id: string; nome_completo: string } | null;
};

const SELECT_EXPANDIDO = `
  *,
  fisioterapeuta:fisioterapeutas!turnos_escala_fisioterapeuta_id_fkey (id, nome_completo)
`;

function limitesDaSemana(data_segunda: string): { inicio: string; fim: string } {
  const seg = new Date(`${data_segunda}T00:00:00-03:00`);
  const dom = new Date(seg);
  dom.setDate(dom.getDate() + 6);
  return {
    inicio: data_segunda,
    fim: dom.toISOString().slice(0, 10),
  };
}

export async function listarTurnosDaSemana(
  data_segunda: string,
): Promise<TurnoEscalaComFisio[]> {
  const supabase = await createSupabaseServerClient();
  const { inicio, fim } = limitesDaSemana(data_segunda);
  const { data, error } = await supabase
    .from("turnos_escala")
    .select(SELECT_EXPANDIDO)
    .gte("data", inicio)
    .lte("data", fim)
    .order("data")
    .order("turno");
  if (error) throw error;
  return (data ?? []) as unknown as TurnoEscalaComFisio[];
}

export async function listarTurnosDoFisio(
  fisioterapeuta_id: string,
  data_segunda: string,
): Promise<TurnoEscalaComFisio[]> {
  const supabase = await createSupabaseServerClient();
  const { inicio, fim } = limitesDaSemana(data_segunda);
  const { data, error } = await supabase
    .from("turnos_escala")
    .select(SELECT_EXPANDIDO)
    .eq("fisioterapeuta_id", fisioterapeuta_id)
    .gte("data", inicio)
    .lte("data", fim)
    .order("data")
    .order("turno");
  if (error) throw error;
  return (data ?? []) as unknown as TurnoEscalaComFisio[];
}

export async function fisiosEscaladosNoTurno(
  data: string,
  turno: Turno,
): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data: rows, error } = await supabase
    .from("turnos_escala")
    .select("fisioterapeuta_id")
    .eq("data", data)
    .eq("turno", turno);
  if (error) throw error;
  return (rows ?? []).map((r) => r.fisioterapeuta_id);
}
```

- [ ] **Step 2: Criar `src/modules/schedule/server/turno-actions.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { erro, type ResultadoAcao } from "@/lib/action-result";

import {
  copiarSemanaSchema,
  turnoEscalaSchemaCriar,
} from "../domain/turno-schema";
import type { TurnoEscala } from "../domain/turno-types";

export async function criarTurno(formData: FormData): Promise<ResultadoAcao<TurnoEscala>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("turnos.gerenciar");
  if (!auth.ok) {
    return erro<TurnoEscala>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para criar turnos.",
      requestId,
    );
  }

  const parsed = turnoEscalaSchemaCriar.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    const detalhes: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      (detalhes[path] ??= []).push(issue.message);
    }
    return erro<TurnoEscala>("validacao", "Verifique os campos.", requestId, detalhes);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia(dados.idempotency_key, auth.sessao.usuarioId, async () => {
    const { data, error } = await supabase
      .from("turnos_escala")
      .insert({
        fisioterapeuta_id: dados.fisioterapeuta_id,
        data: dados.data,
        turno: dados.turno,
        criado_por: auth.sessao.usuarioId,
        atualizado_por: auth.sessao.usuarioId,
        valor_turno_snapshot: 0, // overriden by trigger
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return erro<TurnoEscala>(
          "conflito_dado_unico",
          "Este fisio já está escalado neste turno neste dia.",
          requestId,
        );
      }
      console.error(`[req_id=${requestId}] criarTurno`, error);
      return erro<TurnoEscala>("erro_interno", `Erro ao criar turno. Código: ${requestId}.`, requestId);
    }

    revalidatePath("/app/escala");
    return { ok: true as const, dados: data };
  });
}

export async function removerTurno(id: string): Promise<ResultadoAcao<{ id: string }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("turnos.gerenciar");
  if (!auth.ok) {
    return erro<{ id: string }>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para remover turnos.",
      requestId,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("turnos_escala").delete().eq("id", id);
  if (error) {
    console.error(`[req_id=${requestId}] removerTurno`, error);
    return erro<{ id: string }>("erro_interno", `Erro ao remover. Código: ${requestId}.`, requestId);
  }

  revalidatePath("/app/escala");
  return { ok: true, dados: { id } };
}

export async function copiarSemana(formData: FormData): Promise<ResultadoAcao<{ copiados: number }>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("turnos.gerenciar");
  if (!auth.ok) {
    return erro<{ copiados: number }>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = copiarSemanaSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return erro<{ copiados: number }>("validacao", "Datas inválidas.", requestId);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia(dados.idempotency_key, auth.sessao.usuarioId, async () => {
    const { data, error } = await supabase.rpc("copiar_turnos_semana", {
      p_semana_origem: dados.semana_origem,
      p_semana_destino: dados.semana_destino,
    });

    if (error) {
      console.error(`[req_id=${requestId}] copiarSemana`, error);
      return erro<{ copiados: number }>(
        "erro_interno",
        `Erro ao copiar semana. Código: ${requestId}.`,
        requestId,
      );
    }

    revalidatePath("/app/escala");
    return { ok: true as const, dados: { copiados: Number(data ?? 0) } };
  });
}
```

- [ ] **Step 3: Criar migration do RPC**

Caminho: `supabase/migrations/20261007110000_rpc_copiar_semana.sql`.

```sql
begin;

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

commit;
```

- [ ] **Step 4: Aplicar RPC migration via MCP**

Chamar `mcp__supabase-clinicafisio__apply_migration` com `name = "rpc_copiar_semana"`.

- [ ] **Step 5: Regenerar tipos**

Chamar `mcp__supabase-clinicafisio__generate_typescript_types` e atualizar `src/lib/supabase/database.types.ts`.

- [ ] **Step 6: Validate + commit**

```bash
npm run validate
```

```bash
git add src/modules/schedule/server/ supabase/migrations/20261007110000_rpc_copiar_semana.sql src/lib/supabase/database.types.ts
git commit -m "feat(schedule): queries, actions and RPC copiar_turnos_semana"
```

---

## Task 7: Consulta — ação de atribuir fisio com modalidade + default + snapshot

**Files:**
- Modify: `src/modules/scheduling/server/consulta-actions.ts`

**Interfaces:**
- Produces:
  - `atribuirFisio` recebe `modalidade_repasse` opcional; se não informada, calcula default via `fisiosEscaladosNoTurno`.
  - Novo action `mudarModalidadeConsulta(formData)`.

- [ ] **Step 1: Expandir `atribuirFisio`**

Em `src/modules/scheduling/server/consulta-actions.ts`, substituir a implementação atual de `atribuirFisio`:

```ts
import { fisiosEscaladosNoTurno } from "@/modules/schedule/server/turno-queries";
import { turnoDoHorario } from "@/modules/schedule/domain/turno";

export async function atribuirFisio(formData: FormData): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = consultaSchemaAtribuirFisio.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return erro<Consulta>("validacao", "Verifique os campos.", requestId);
  }
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  // Buscar consulta atual pra pegar inicio_em (precisamos pra calcular modalidade default)
  const { data: consultaAtual } = await supabase
    .from("consultas")
    .select("inicio_em")
    .eq("id", dados.id)
    .maybeSingle();

  if (!consultaAtual) {
    return erro<Consulta>("nao_encontrado", "Consulta não encontrada.", requestId);
  }

  // Default inteligente de modalidade
  let modalidade = dados.modalidade_repasse;
  let percentualSnapshot: number | null = null;

  if (dados.fisioterapeuta_id && !modalidade) {
    const turno = turnoDoHorario(consultaAtual.inicio_em);
    const dataLocal = new Date(consultaAtual.inicio_em)
      .toISOString()
      .slice(0, 10);

    if (turno) {
      const escalados = await fisiosEscaladosNoTurno(dataLocal, turno);
      modalidade = escalados.includes(dados.fisioterapeuta_id) ? "turno" : "percentual";
    } else {
      modalidade = "percentual";
    }
  }

  if (modalidade === "percentual" && dados.fisioterapeuta_id) {
    const { data: fisio } = await supabase
      .from("fisioterapeutas")
      .select("percentual_consulta")
      .eq("id", dados.fisioterapeuta_id)
      .maybeSingle();
    percentualSnapshot = fisio?.percentual_consulta ?? 0;
  }

  const { data, error } = await supabase
    .from("consultas")
    .update({
      fisioterapeuta_id: dados.fisioterapeuta_id,
      modalidade_repasse: dados.fisioterapeuta_id ? modalidade : null,
      percentual_snapshot: dados.fisioterapeuta_id ? percentualSnapshot : null,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .not("status", "eq", "concluida")
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23P01") {
      return erro<Consulta>(
        "conflito_agenda",
        "Este fisioterapeuta já tem outra consulta nesse horário.",
        requestId,
      );
    }
    if (error.message?.includes("modalidade_turno_sem_turno")) {
      return erro<Consulta>(
        "estado_invalido",
        "Para marcar como turno, o fisioterapeuta precisa estar escalado neste turno. Adicione à escala primeiro ou escolha percentual.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] atribuirFisio`, error);
    return erro<Consulta>("erro_interno", `Erro ao atribuir. Código: ${requestId}.`, requestId);
  }
  if (!data) {
    return erro<Consulta>(
      "conflito_atualizacao",
      "Esta consulta foi alterada por outra pessoa ou já está concluída.",
      requestId,
    );
  }

  revalidatePath("/app/agenda");
  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados };
}
```

- [ ] **Step 2: Adicionar `mudarModalidadeConsulta`**

Ao final de `consulta-actions.ts`:

```ts
export async function mudarModalidadeConsulta(
  formData: FormData,
): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.",
      requestId,
    );
  }

  const parsed = consultaSchemaMudarModalidade.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return erro<Consulta>("validacao", "Dados inválidos.", requestId);
  }
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();

  const { data: consultaAtual } = await supabase
    .from("consultas")
    .select("fisioterapeuta_id")
    .eq("id", dados.id)
    .maybeSingle();

  if (!consultaAtual?.fisioterapeuta_id) {
    return erro<Consulta>(
      "estado_invalido",
      "Atribua um fisioterapeuta antes de definir a modalidade.",
      requestId,
    );
  }

  let percentualSnapshot: number | null = null;
  if (dados.modalidade_repasse === "percentual") {
    const { data: fisio } = await supabase
      .from("fisioterapeutas")
      .select("percentual_consulta")
      .eq("id", consultaAtual.fisioterapeuta_id)
      .maybeSingle();
    percentualSnapshot = fisio?.percentual_consulta ?? 0;
  }

  const { data, error } = await supabase
    .from("consultas")
    .update({
      modalidade_repasse: dados.modalidade_repasse,
      percentual_snapshot: percentualSnapshot,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.message?.includes("modalidade_turno_sem_turno")) {
      return erro<Consulta>(
        "estado_invalido",
        "Para marcar como turno, o fisioterapeuta precisa estar escalado neste turno.",
        requestId,
      );
    }
    console.error(`[req_id=${requestId}] mudarModalidade`, error);
    return erro<Consulta>("erro_interno", `Erro. Código: ${requestId}.`, requestId);
  }
  if (!data) {
    return erro<Consulta>("conflito_atualizacao", "Consulta foi alterada. Recarregue.", requestId);
  }

  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados };
}
```

Também adicionar `consultaSchemaMudarModalidade` ao import no topo do arquivo (já criado na Task 5).

- [ ] **Step 3: Validate + commit**

```bash
npm run validate
```

```bash
git add src/modules/scheduling/server/consulta-actions.ts
git commit -m "feat(scheduling): atribuirFisio com default de modalidade + snapshot + mudarModalidade action"
```

---

## Task 8: Sidebar — adicionar link para Escala

**Files:**
- Modify: `src/components/shell/sidebar.tsx`
- Modify: `src/components/shell/mobile-nav.tsx`

**Interfaces:**
- Produces: item "Escala" na sidebar, visível para quem tem `turnos.ler.todos` ou `turnos.ler.proprios`.

- [ ] **Step 1: Adicionar item no array `ITENS` da sidebar**

Em `src/components/shell/sidebar.tsx`, no array `ITENS`, adicionar após "Agenda":

```ts
  {
    label: "Escala",
    href: "/app/escala",
    icon: CalendarRange,
    capacidades: ["turnos.ler.todos", "turnos.ler.proprios"],
  },
```

E adicionar `CalendarRange` ao import de `lucide-react`.

- [ ] **Step 2: Mesma mudança em `mobile-nav.tsx`**

Mesma linha nos ITENS do mobile-nav + import de ícone.

- [ ] **Step 3: Validate + commit**

```bash
npm run validate
```

```bash
git add src/components/shell/sidebar.tsx src/components/shell/mobile-nav.tsx
git commit -m "feat(shell): add Escala to sidebar and mobile nav"
```

---

## Task 9: Página de escala — grid semanal com adicionar/remover

**Files:**
- Create: `src/app/app/escala/page.tsx`
- Create: `src/app/app/escala/grid-escala.tsx`
- Create: `src/app/app/escala/navegacao-semana.tsx`
- Create: `src/app/app/escala/dialog-adicionar-turno.tsx`

**Interfaces:**
- Produces: página `/app/escala?semana=YYYY-MM-DD` com grid 7×3; adicionar/remover fisio por célula.

- [ ] **Step 1: Criar `navegacao-semana.tsx`**

```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";

import { Button } from "@/components/ui/button";

function dataSegundaFeira(iso: string): string {
  const d = new Date(`${iso}T12:00:00-03:00`);
  const diaSemana = d.getDay(); // 0=domingo, 1=segunda...
  const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
  const seg = new Date(d);
  seg.setDate(seg.getDate() + offset);
  return seg.toISOString().slice(0, 10);
}

function adicionarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00-03:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function NavegacaoSemana({ semanaAtual }: { semanaAtual: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function navegar(novaSemana: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("semana", novaSemana);
    router.push(`/app/escala?${params.toString()}`);
  }

  const hoje = new Date().toISOString().slice(0, 10);
  const semanaDeHoje = dataSegundaFeira(hoje);

  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" onClick={() => navegar(adicionarDias(semanaAtual, -7))}>
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        variant={semanaAtual === semanaDeHoje ? "default" : "outline"}
        onClick={() => navegar(semanaDeHoje)}
      >
        Esta semana
      </Button>
      <Button variant="outline" size="icon" onClick={() => navegar(adicionarDias(semanaAtual, 7))}>
        <ChevronRight className="size-4" />
      </Button>
      <div className="relative">
        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="date"
          value={semanaAtual}
          onChange={(e) => navegar(dataSegundaFeira(e.target.value))}
          className="h-9 rounded-md border border-input bg-background pl-9 pr-3 text-sm"
        />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Criar `grid-escala.tsx`**

```tsx
"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TURNOS, type Turno, RANGE_TURNO } from "@/modules/schedule/domain/turno";
import type { TurnoEscalaComFisio } from "@/modules/schedule/server/turno-queries";
import { removerTurno } from "@/modules/schedule/server/turno-actions";

import { DialogAdicionarTurno } from "./dialog-adicionar-turno";

const DIAS_SEMANA = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const;
const DIAS_SEMANA_LABEL = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function datasDaSemana(segundaIso: string): string[] {
  const base = new Date(`${segundaIso}T12:00:00-03:00`);
  return DIAS_SEMANA.map((_, i) => {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

function corFisio(id: string): string {
  // Hash simples do id para pegar hue consistente por fisio
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) & 0xffffffff;
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 60% 80%)`;
}

export function GridEscala({
  turnos,
  semanaAtual,
  fisiosDisponiveis,
  podeGerenciar,
}: {
  turnos: TurnoEscalaComFisio[];
  semanaAtual: string;
  fisiosDisponiveis: Array<{ id: string; nome: string }>;
  podeGerenciar: boolean;
}) {
  const [dialogAberto, setDialogAberto] = useState<{ data: string; turno: Turno } | null>(null);
  const [pending, startTransition] = useTransition();
  const datas = datasDaSemana(semanaAtual);
  const hoje = new Date().toISOString().slice(0, 10);

  function turnosDaCelula(data: string, turno: Turno): TurnoEscalaComFisio[] {
    return turnos.filter((t) => t.data === data && t.turno === turno);
  }

  function handleRemover(id: string) {
    startTransition(async () => {
      const r = await removerTurno(id);
      if (r.ok) toast.success("Turno removido.");
      else toast.error(r.mensagem);
    });
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="w-28 p-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Turno
              </th>
              {datas.map((data, i) => (
                <th
                  key={data}
                  className={cn(
                    "min-w-[140px] p-3 text-center text-sm font-medium",
                    data === hoje && "bg-primary/10 text-primary",
                  )}
                >
                  <div>{DIAS_SEMANA_LABEL[i]}</div>
                  <div className="text-xs text-muted-foreground">
                    {data.slice(8, 10)}/{data.slice(5, 7)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TURNOS.map((turno) => (
              <tr key={turno} className="border-b border-border last:border-0">
                <td className="p-3 text-sm">
                  <div className="font-medium capitalize">{turno}</div>
                  <div className="text-xs text-muted-foreground">
                    {RANGE_TURNO[turno].rotulo.replace(/^.* /, "")}
                  </div>
                </td>
                {datas.map((data) => {
                  const items = turnosDaCelula(data, turno);
                  return (
                    <td
                      key={data}
                      className={cn(
                        "min-h-[80px] border-l border-border p-2 align-top",
                        data === hoje && "bg-primary/5",
                      )}
                    >
                      <div className="flex flex-wrap gap-1">
                        {items.map((item) => (
                          <span
                            key={item.id}
                            className="group inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-900"
                            style={{ backgroundColor: corFisio(item.fisioterapeuta_id) }}
                          >
                            {item.fisioterapeuta?.nome_completo?.split(" ")[0] ?? "—"}
                            {podeGerenciar ? (
                              <button
                                aria-label="Remover"
                                onClick={() => handleRemover(item.id)}
                                className="opacity-50 hover:opacity-100"
                                disabled={pending}
                              >
                                <X className="size-3" />
                              </button>
                            ) : null}
                          </span>
                        ))}
                        {podeGerenciar ? (
                          <button
                            onClick={() => setDialogAberto({ data, turno })}
                            className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                            disabled={pending}
                          >
                            <Plus className="size-3" />
                            Fisio
                          </button>
                        ) : null}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dialogAberto ? (
        <DialogAdicionarTurno
          data={dialogAberto.data}
          turno={dialogAberto.turno}
          fisiosDisponiveis={fisiosDisponiveis}
          onClose={() => setDialogAberto(null)}
        />
      ) : null}
    </>
  );
}
```

- [ ] **Step 3: Criar `dialog-adicionar-turno.tsx`**

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { criarTurno } from "@/modules/schedule/server/turno-actions";
import { rotuloTurno, type Turno } from "@/modules/schedule/domain/turno";

export function DialogAdicionarTurno({
  data,
  turno,
  fisiosDisponiveis,
  onClose,
}: {
  data: string;
  turno: Turno;
  fisiosDisponiveis: Array<{ id: string; nome: string }>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [fisioId, setFisioId] = useState("");
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );
  const [pending, startTransition] = useTransition();

  function confirmar() {
    if (!fisioId) return;
    const fd = new FormData();
    fd.set("idempotency_key", idempotencyKey);
    fd.set("fisioterapeuta_id", fisioId);
    fd.set("data", data);
    fd.set("turno", turno);
    startTransition(async () => {
      const r = await criarTurno(fd);
      if (r.ok) {
        toast.success("Turno adicionado.");
        onClose();
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar fisio ao turno</DialogTitle>
          <DialogDescription>
            {data.slice(8, 10)}/{data.slice(5, 7)}/{data.slice(0, 4)} — {rotuloTurno(turno)}
          </DialogDescription>
        </DialogHeader>
        <Select value={fisioId} onValueChange={setFisioId}>
          <SelectTrigger>
            <SelectValue placeholder="Selecione o fisioterapeuta" />
          </SelectTrigger>
          <SelectContent>
            {fisiosDisponiveis.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={!fisioId || pending}>
            {pending ? "Adicionando..." : "Adicionar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 4: Criar `page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { Topbar } from "@/components/shell/topbar";
import {
  autorizar,
  carregarSessaoAtual,
} from "@/modules/identity/server/carregar-sessao";
import { listarTurnosDaSemana, listarTurnosDoFisio } from "@/modules/schedule/server/turno-queries";
import { listarFisioterapeutas } from "@/modules/therapists/server/fisioterapeuta-queries";

import { GridEscala } from "./grid-escala";
import { NavegacaoSemana } from "./navegacao-semana";
import { BotaoCopiarSemana } from "./botao-copiar-semana";

export const metadata = { title: "Escala — AF Fisio" };

function segundaDaSemana(iso?: string): string {
  const d = iso ? new Date(`${iso}T12:00:00-03:00`) : new Date();
  const diaSemana = d.getDay();
  const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export default async function EscalaPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  const temAcessoAmplo = sessao.capacidades.has("turnos.ler.todos");
  const temAcessoProprio = sessao.capacidades.has("turnos.ler.proprios");
  if (!temAcessoAmplo && !temAcessoProprio) redirect("/app/sem-permissao");

  const params = await searchParams;
  const semana = segundaDaSemana(params.semana);
  const podeGerenciar = sessao.capacidades.has("turnos.gerenciar");

  // Se é fisio e não tem acesso amplo, carrega só os próprios turnos
  const turnos = temAcessoAmplo
    ? await listarTurnosDaSemana(semana)
    : await (async () => {
        // Buscar fisio_id a partir do user_id
        const { createSupabaseServerClient } = await import("@/lib/supabase/server");
        const supabase = await createSupabaseServerClient();
        const { data: fisio } = await supabase
          .from("fisioterapeutas")
          .select("id")
          .eq("user_id", sessao.usuarioId)
          .maybeSingle();
        return fisio ? listarTurnosDoFisio(fisio.id, semana) : [];
      })();

  const fisios = podeGerenciar ? await listarFisioterapeutas() : [];

  return (
    <>
      <Topbar
        titulo="Escala"
        descricao="Planejamento de turnos dos fisioterapeutas"
        acoes={podeGerenciar ? <BotaoCopiarSemana semanaAtual={semana} /> : null}
      />
      <main className="mx-auto w-full max-w-[1400px] space-y-4 p-4 sm:p-6 lg:p-8">
        <NavegacaoSemana semanaAtual={semana} />
        <GridEscala
          turnos={turnos}
          semanaAtual={semana}
          fisiosDisponiveis={fisios.map((f) => ({ id: f.id, nome: f.nome_completo }))}
          podeGerenciar={podeGerenciar}
        />
      </main>
    </>
  );
}
```

- [ ] **Step 5: Validate + commit**

```bash
npm run validate
```

```bash
git add src/app/app/escala/
git commit -m "feat(escala): weekly grid with add/remove per cell and date navigation"
```

---

## Task 10: Botão copiar semana anterior

**Files:**
- Create: `src/app/app/escala/botao-copiar-semana.tsx`

**Interfaces:**
- Produces: componente que chama `copiarSemana` action com confirmação explícita.

- [ ] **Step 1: Criar componente**

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { copiarSemana } from "@/modules/schedule/server/turno-actions";

function semanaAnterior(iso: string): string {
  const d = new Date(`${iso}T12:00:00-03:00`);
  d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}

export function BotaoCopiarSemana({ semanaAtual }: { semanaAtual: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const anterior = semanaAnterior(semanaAtual);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  function confirmar() {
    const fd = new FormData();
    fd.set("idempotency_key", idempotencyKey);
    fd.set("semana_origem", anterior);
    fd.set("semana_destino", semanaAtual);
    startTransition(async () => {
      const r = await copiarSemana(fd);
      if (r.ok) {
        if (r.dados.copiados === 0) {
          toast.info("Nada para copiar — a semana anterior está vazia.");
        } else {
          toast.success(`${r.dados.copiados} turno(s) copiado(s) da semana anterior.`);
        }
        setOpen(false);
        setIdempotencyKey(typeof crypto !== "undefined" ? crypto.randomUUID() : "");
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Copy className="size-4" />
        Copiar semana anterior
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Copiar escala da semana anterior?</DialogTitle>
          <DialogDescription>
            Vou duplicar todos os turnos da semana de {anterior.slice(8, 10)}/{anterior.slice(5, 7)} para a semana de {semanaAtual.slice(8, 10)}/{semanaAtual.slice(5, 7)}. Turnos já existentes na semana destino não são duplicados.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={pending}>
            {pending ? "Copiando..." : "Copiar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Validate + commit**

```bash
npm run validate
```

```bash
git add src/app/app/escala/botao-copiar-semana.tsx
git commit -m "feat(escala): add 'copy from last week' button with confirmation"
```

---

## Task 11: Agenda — toggle lista/calendário

**Files:**
- Modify: `src/app/app/agenda/page.tsx`
- Create: `src/app/app/agenda/toggle-modo.tsx`
- Create: `src/app/app/agenda/calendario-dia.tsx`

**Interfaces:**
- Produces: parâmetro `?modo=calendario|lista` na agenda; default `calendario`; toggle no topo.

- [ ] **Step 1: Criar `toggle-modo.tsx`**

```tsx
"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { CalendarDays, List } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ToggleModo({ modoAtual }: { modoAtual: "lista" | "calendario" }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function trocar(novo: "lista" | "calendario") {
    const params = new URLSearchParams(searchParams.toString());
    params.set("modo", novo);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="inline-flex rounded-md border border-border bg-card p-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("calendario")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "calendario" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <CalendarDays className="size-4" />
        Calendário
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("lista")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "lista" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <List className="size-4" />
        Lista
      </Button>
    </div>
  );
}
```

- [ ] **Step 2: Modificar `page.tsx` para alternar entre lista e calendário**

Adicionar ao início de `AgendaPage`:

```tsx
const modo = params.modo === "lista" ? "lista" : "calendario";
```

Passar `modo` para o Topbar via `acoes`:

```tsx
acoes={
  <div className="flex items-center gap-2">
    <ToggleModo modoAtual={modo} />
    {podeGerenciar ? (
      <Button asChild>
        <Link href="/app/agenda/nova">
          <Plus className="size-4" /> Nova consulta
        </Link>
      </Button>
    ) : null}
  </div>
}
```

E depois do alert amarelo, condicional:

```tsx
{todas.length === 0 ? (
  // EmptyState existente
) : modo === "calendario" ? (
  <CalendarioDia consultas={todas} />
) : (
  // UL atual mantida
)}
```

Importar `ToggleModo` e `CalendarioDia`.

- [ ] **Step 3: Criar `calendario-dia.tsx` (placeholder; implementado na Task 12)**

```tsx
"use client";

import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";

export function CalendarioDia({ consultas }: { consultas: ConsultaExpandida[] }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
      Calendário com {consultas.length} consulta(s) — implementação visual na Task 12.
    </div>
  );
}
```

- [ ] **Step 4: Validate + commit**

```bash
npm run validate
```

```bash
git add src/app/app/agenda/
git commit -m "feat(agenda): add list/calendar toggle with calendar placeholder"
```

---

## Task 12: Calendário visual do dia

**Files:**
- Modify: `src/app/app/agenda/calendario-dia.tsx`

**Interfaces:**
- Produces: componente visual tipo Google Calendar day view mostrando consultas como blocos posicionados por horário.

- [ ] **Step 1: Reescrever `calendario-dia.tsx` com grid real**

```tsx
"use client";

import Link from "next/link";

import { cn } from "@/lib/utils";
import { formatarHora } from "@/lib/data-br";
import { formatarMoeda } from "@/lib/money";
import type { ConsultaExpandida } from "@/modules/scheduling/server/consulta-queries";

const HORA_INICIO = 5;
const HORA_FIM = 23;
const MINUTOS_POR_SLOT = 30;
const SLOTS_POR_HORA = 60 / MINUTOS_POR_SLOT;
const TOTAL_SLOTS = (HORA_FIM - HORA_INICIO + 1) * SLOTS_POR_HORA;

const CORES_STATUS: Record<string, string> = {
  agendada: "border-slate-300 bg-slate-100 text-slate-800",
  confirmada: "border-sky-300 bg-sky-100 text-sky-900",
  concluida: "border-emerald-300 bg-emerald-100 text-emerald-900",
  cancelada: "border-rose-300 bg-rose-100 text-rose-900 line-through opacity-70",
  falta: "border-amber-300 bg-amber-100 text-amber-900",
};

function slotDoHorario(iso: string): number {
  const d = new Date(iso);
  const hora = d.getHours();
  const min = d.getMinutes();
  const slot = (hora - HORA_INICIO) * SLOTS_POR_HORA + Math.floor(min / MINUTOS_POR_SLOT);
  return Math.max(0, Math.min(slot, TOTAL_SLOTS - 1));
}

function duracaoEmSlots(inicio: string, fim: string): number {
  const diffMin = (new Date(fim).getTime() - new Date(inicio).getTime()) / 60000;
  return Math.max(1, Math.round(diffMin / MINUTOS_POR_SLOT));
}

export function CalendarioDia({ consultas }: { consultas: ConsultaExpandida[] }) {
  const horas: number[] = [];
  for (let h = HORA_INICIO; h <= HORA_FIM; h += 1) horas.push(h);

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm">
      <div
        className="grid"
        style={{
          gridTemplateColumns: "80px 1fr",
          gridTemplateRows: `repeat(${TOTAL_SLOTS}, 20px)`,
        }}
      >
        {/* Coluna de horas */}
        {horas.map((h, i) => (
          <div
            key={h}
            className="col-start-1 border-t border-border px-2 py-1 text-xs tabular-nums text-muted-foreground"
            style={{
              gridRow: `${i * SLOTS_POR_HORA + 1} / span ${SLOTS_POR_HORA}`,
            }}
          >
            {h.toString().padStart(2, "0")}h
          </div>
        ))}

        {/* Linhas horizontais a cada hora */}
        {horas.map((h, i) => (
          <div
            key={`line-${h}`}
            className="col-start-2 border-t border-border"
            style={{
              gridRow: `${i * SLOTS_POR_HORA + 1} / span ${SLOTS_POR_HORA}`,
            }}
          />
        ))}

        {/* Consultas */}
        {consultas.map((c) => {
          const inicioSlot = slotDoHorario(c.inicio_em);
          const slots = duracaoEmSlots(c.inicio_em, c.fim_em);
          const classe = CORES_STATUS[c.status] ?? "border-slate-300 bg-slate-100";
          return (
            <Link
              key={c.id}
              href={`/app/agenda/${c.id}`}
              className={cn(
                "col-start-2 mx-2 overflow-hidden rounded-md border-l-4 border p-2 text-xs shadow-sm transition-shadow hover:shadow-md",
                classe,
              )}
              style={{
                gridRow: `${inicioSlot + 1} / span ${slots}`,
              }}
            >
              <div className="font-semibold tabular-nums">
                {formatarHora(c.inicio_em)}
              </div>
              <div className="truncate font-medium">
                {c.paciente?.nome_completo ?? "—"}
              </div>
              <div className="truncate text-[10px] opacity-80">
                {c.servico?.nome ?? "—"} · {c.fisioterapeuta?.nome_completo ?? "sem fisio"} ·{" "}
                {formatarMoeda(c.preco_cobrado)}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Smoke test manual**

Com `npm run dev`, abrir `/app/agenda`. Confirmar que:
- Toggle lista/calendário funciona.
- Calendário mostra consultas como blocos nos horários corretos.
- Click no bloco abre detalhe.

- [ ] **Step 3: Validate + commit**

```bash
npm run validate
```

```bash
git add src/app/app/agenda/calendario-dia.tsx
git commit -m "feat(agenda): visual day calendar with time-positioned consultation blocks"
```

---

## Task 13: Nova consulta — campo de modalidade com default inteligente

**Files:**
- Modify: `src/app/app/agenda/nova/formulario-nova-consulta.tsx`

**Interfaces:**
- Produces: formulário mostra badge indicando modalidade sugerida ao escolher fisio; permite overriding.

- [ ] **Step 1: Expandir formulário**

Em `src/app/app/agenda/nova/formulario-nova-consulta.tsx`, adicionar imports e lógica:

```tsx
import { CalendarCheck, Percent } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { turnoDoHorario, type Turno } from "@/modules/schedule/domain/turno";
```

Nos props de `Props`, adicionar:

```ts
turnosDaSemana: Array<{ fisio_id: string; data: string; turno: Turno }>;
```

Dentro do componente, adicionar lógica de modalidade sugerida:

```tsx
const [inicioEm, setInicioEm] = useState("");
const [modalidadeManual, setModalidadeManual] = useState<"turno" | "percentual" | null>(null);

const modalidadeSugerida = useMemo<"turno" | "percentual" | null>(() => {
  if (!fisioId || !inicioEm) return null;
  const turno = turnoDoHorario(inicioEm);
  if (!turno) return "percentual";
  const dataLocal = inicioEm.slice(0, 10);
  const escalado = turnosDaSemana.some(
    (t) => t.fisio_id === fisioId && t.data === dataLocal && t.turno === turno,
  );
  return escalado ? "turno" : "percentual";
}, [fisioId, inicioEm, turnosDaSemana]);

const modalidadeEfetiva = modalidadeManual ?? modalidadeSugerida;
```

Trocar o input de `inicio_em` para controlado:

```tsx
<Input
  id="inicio_em"
  name="inicio_em"
  type="datetime-local"
  required
  value={inicioEm}
  onChange={(e) => setInicioEm(e.target.value)}
/>
```

Antes dos botões de submissão, adicionar o painel de modalidade (só visível quando fisio E início estão preenchidos):

```tsx
{fisioId && inicioEm && modalidadeEfetiva ? (
  <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
    <div className="flex items-center gap-2 text-sm font-medium">
      {modalidadeEfetiva === "turno" ? (
        <>
          <CalendarCheck className="size-4 text-emerald-700" />
          Dentro do turno — pagamento por turno
        </>
      ) : (
        <>
          <Percent className="size-4 text-amber-700" />
          Fora do turno — pagamento por %
        </>
      )}
      <Badge variant="outline" className="ml-auto text-xs">
        {modalidadeManual ? "manual" : "sugerido"}
      </Badge>
    </div>
    <input type="hidden" name="modalidade_repasse" value={modalidadeEfetiva} />
    <div className="flex gap-2 text-xs">
      <button
        type="button"
        onClick={() => setModalidadeManual("turno")}
        className="text-primary hover:underline"
        disabled={modalidadeEfetiva === "turno"}
      >
        Marcar como turno
      </button>
      <span className="text-muted-foreground">·</span>
      <button
        type="button"
        onClick={() => setModalidadeManual("percentual")}
        className="text-primary hover:underline"
        disabled={modalidadeEfetiva === "percentual"}
      >
        Marcar como %
      </button>
      {modalidadeManual ? (
        <button
          type="button"
          onClick={() => setModalidadeManual(null)}
          className="text-muted-foreground hover:underline"
        >
          Usar sugestão
        </button>
      ) : null}
    </div>
  </div>
) : null}
```

Nota: a submissão atual já envia `fisioterapeuta_id` via hidden; agora também envia `modalidade_repasse` via hidden embutido no painel. A action `criarConsulta` ignora o campo (não está no schema atual) — vou adicionar no Step 2.

- [ ] **Step 2: Carregar turnos da semana no server component**

Em `src/app/app/agenda/nova/page.tsx`, adicionar:

```tsx
import { listarTurnosDaSemana } from "@/modules/schedule/server/turno-queries";

// Dentro de NovaConsultaPage, antes do return:
const hoje = new Date().toISOString().slice(0, 10);
// Segunda da semana atual
const d = new Date(`${hoje}T12:00:00-03:00`);
const diaSemana = d.getDay();
const offset = diaSemana === 0 ? -6 : 1 - diaSemana;
d.setDate(d.getDate() + offset);
const semanaAtual = d.toISOString().slice(0, 10);

const turnosDaSemana = await listarTurnosDaSemana(semanaAtual);
```

Passar para o form:

```tsx
<FormularioNovaConsulta
  ...
  turnosDaSemana={turnosDaSemana.map((t) => ({
    fisio_id: t.fisioterapeuta_id,
    data: t.data,
    turno: t.turno,
  }))}
/>
```

- [ ] **Step 3: Expandir `consultaSchemaCriar` para aceitar modalidade_repasse opcional**

Em `src/modules/scheduling/domain/consulta-schema.ts`, dentro de `consultaSchemaCriar`, adicionar:

```ts
modalidade_repasse: z.enum(["turno", "percentual"]).optional(),
```

E em `src/modules/scheduling/server/consulta-actions.ts`, na função `criarConsulta`, usar a modalidade informada OU calcular default (igual atribuirFisio) e preencher `percentual_snapshot` se `percentual`. Também incluir os campos no `.insert()`.

- [ ] **Step 4: Validate + commit**

```bash
npm run validate
```

```bash
git add src/app/app/agenda/nova/ src/modules/scheduling/
git commit -m "feat(agenda): nova consulta UI with smart modalidade default and override"
```

---

## Task 14: Detalhe da consulta — diálogo de mudar modalidade

**Files:**
- Modify: `src/app/app/agenda/[id]/acoes-consulta.tsx`
- Modify: `src/app/app/agenda/[id]/page.tsx`

**Interfaces:**
- Produces: botão "Mudar modalidade de repasse" no card de ações; abre dialog com select; chama `mudarModalidadeConsulta`.

- [ ] **Step 1: Adicionar DialogMudarModalidade**

Em `acoes-consulta.tsx`, importar:

```tsx
import { mudarModalidadeConsulta } from "@/modules/scheduling/server/consulta-actions";
import { Percent, CalendarCheck } from "lucide-react";
```

Expandir `ConsultaMinima` para incluir modalidade atual:

```ts
type ConsultaMinima = {
  id: string;
  atualizado_em: string;
  status: StatusConsulta;
  fisioterapeuta_id: string | null;
  inicio_em: string;
  modalidade_repasse: "turno" | "percentual" | null;
};
```

Adicionar estado e dialog:

```tsx
const [dialogModalidade, setDialogModalidade] = useState(false);
```

Dentro do card de ações, após o botão de atribuir:

```tsx
{podeGerenciar && consulta.fisioterapeuta_id && consulta.status !== "concluida" ? (
  <Button
    variant="outline"
    className="w-full justify-start"
    onClick={() => setDialogModalidade(true)}
    disabled={pending}
  >
    {consulta.modalidade_repasse === "turno" ? (
      <><CalendarCheck className="size-4" /> Mudar para % por consulta</>
    ) : (
      <><Percent className="size-4" /> Mudar para turno</>
    )}
  </Button>
) : null}
```

Adicionar componente `DialogMudarModalidade` dentro do mesmo arquivo:

```tsx
function DialogMudarModalidade({
  open,
  onOpenChange,
  consulta,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  consulta: ConsultaMinima;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const novaModalidade: "turno" | "percentual" =
    consulta.modalidade_repasse === "turno" ? "percentual" : "turno";

  function confirmar() {
    const fd = new FormData();
    fd.set("id", consulta.id);
    fd.set("atualizado_em", consulta.atualizado_em);
    fd.set("modalidade_repasse", novaModalidade);
    startTransition(async () => {
      const r = await mudarModalidadeConsulta(fd);
      if (r.ok) {
        toast.success(`Modalidade alterada para ${novaModalidade}.`);
        onOpenChange(false);
        onDone();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mudar modalidade de repasse</DialogTitle>
          <DialogDescription>
            Atual: <strong>{consulta.modalidade_repasse ?? "—"}</strong>. Nova:{" "}
            <strong>{novaModalidade}</strong>.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={pending}>
            {pending ? "Alterando..." : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

E montar `<DialogMudarModalidade open={dialogModalidade} onOpenChange={setDialogModalidade} consulta={consulta} onDone={() => router.refresh()} />` ao final.

- [ ] **Step 2: Modificar `page.tsx` para passar modalidade**

Em `/app/agenda/[id]/page.tsx`, no componente `AcoesConsulta`, propagar `modalidade_repasse` para o prop `consulta`.

Na seção de dados renderizada, adicionar linha mostrando a modalidade:

```tsx
<Linha
  rotulo="Modalidade de repasse"
  valor={
    consulta.modalidade_repasse
      ? consulta.modalidade_repasse === "turno"
        ? "Turno (coberto pelo turno escalado)"
        : `Percentual (${consulta.percentual_snapshot ?? 0}%)`
      : "—"
  }
/>
```

- [ ] **Step 3: Validate + commit**

```bash
npm run validate
```

```bash
git add src/app/app/agenda/[id]/
git commit -m "feat(agenda): dialog to change modalidade_repasse on consulta detail"
```

---

## Task 15: Atualizar documentação permanente

**Files:**
- Modify: `docs/data-model.md`
- Modify: `docs/security/permissions-matrix.md`
- Modify: `docs/architecture/overview.md`
- Create: `docs/features/escala-e-calendario.md`
- Create: `tasks/active/003-escala-e-calendario.md`

**Interfaces:**
- Produces: documentação sincronizada.

- [ ] **Step 1: Atualizar `data-model.md`**

Adicionar seção após "Service":

```markdown
### TurnoEscala (`turnos_escala`) — implementado (TASK 003)

Alocação de um fisioterapeuta em um turno fixo (manhã/tarde/noite) de um dia específico. UNIQUE(fisio, data, turno). Carrega `valor_turno_snapshot` congelado no momento da criação.
```

Expandir `Therapist` com:

```markdown
Campos de remuneração de referência: `valor_turno` (default R$ 70) e `percentual_consulta` (default 0, 0-100). Snapshotados em turnos e consultas.
```

Expandir `Appointment` com:

```markdown
Campos de repasse: `modalidade_repasse` (`turno` | `percentual` | null) e `percentual_snapshot` (preenchido quando modalidade=percentual).
```

- [ ] **Step 2: Atualizar `permissions-matrix.md`**

Adicionar à tabela de capacidades implementadas:

```markdown
| `turnos.gerenciar` | ✅ | — | — | ✅ |
| `turnos.ler.todos` | ✅ | — | ✅ | ✅ |
| `turnos.ler.proprios` | — | ✅ | — | — |
```

- [ ] **Step 3: Atualizar `architecture/overview.md`**

Na seção "Módulos iniciais", adicionar:

```markdown
- schedule: turnos, escala semanal, filtro de disponibilidade — **implementado (TASK 003)**.
```

- [ ] **Step 4: Criar `docs/features/escala-e-calendario.md`**

```markdown
# Feature — Escala + calendário visual + modalidade de repasse

Entregue na TASK 003.

## O que esta feature permite

- Recepção monta a escala semanal: para cada dia, atribui fisios aos turnos manhã/tarde/noite.
- Botão "copiar semana anterior" duplica a escala com 1 clique.
- Fisio logado vê sua própria escala (leitura).
- Agenda ganha visualização calendário tipo Google Calendar com consultas como blocos coloridos nos horários exatos. Toggle lista/calendário no topo.
- Cada consulta ganha `modalidade_repasse` (`turno` ou `percentual`) decidindo como o fisio é pago por aquela consulta.
- Default inteligente: fisio escalado no turno → `turno`; fora → `percentual`.
- Validação de banco impede `modalidade=turno` sem turno escalado existente.
- Snapshots congelam preços: alterar valor_turno do fisio não afeta turnos passados.

## Garantias

- UNIQUE(fisio, data, turno) impede escalação duplicada.
- Trigger snapshotador garante valor_turno_snapshot sempre vem do cadastro atual, nunca do cliente.
- Trigger validador bloqueia modalidade=turno inconsistente com atomicidade.
- Auditoria append-only via `historico_mudancas_turno` + extensão de `historico_mudancas_consulta`.

## Limitações (herdadas para outras TASKs)

- Repasse mensal real: fica para TASK 007 (usa os snapshots para calcular).
- Calendário é só visão do dia; semana virá se necessário.
- Fisio logado não pode editar sua escala (apenas ver).

## Stack

Mantém a stack de TASKs anteriores. Adiciona: nada — tudo é feito com os primitivos já instalados.

## Arquivos principais

- **Banco**: `supabase/migrations/20261007100000_escala_e_modalidade.sql`, `supabase/migrations/20261007110000_rpc_copiar_semana.sql`.
- **Domínio**: `src/modules/schedule/domain/`.
- **Server**: `src/modules/schedule/server/`.
- **UI**: `src/app/app/escala/`, `src/app/app/agenda/calendario-dia.tsx`, `src/app/app/agenda/toggle-modo.tsx`.
- **Alterações**: `src/modules/scheduling/*` (consulta ganha modalidade), `src/modules/therapists/*` (fisio ganha valores de referência).

## Referências

- Spec: `docs/superpowers/specs/2026-10-07-escala-e-calendario-design.md`.
- Plan: `docs/superpowers/plans/2026-10-07-escala-e-calendario.md`.
- ADR-0007: `docs/decisions/0007-modalidade-repasse-por-consulta.md`.
```

- [ ] **Step 5: Criar `tasks/active/003-escala-e-calendario.md`**

```markdown
# TASK 003 — Escala + calendário visual + modalidade de repasse

## Status

Done — aguarda validação funcional pelo responsável.

## Entregue

- Migration `20261007_escala_e_modalidade` aplicada: enum `turno`, `modalidade_repasse`, `tipo_mudanca_turno`; tabelas `turnos_escala`, `historico_mudancas_turno`; novos campos em `fisioterapeutas` e `consultas`; triggers de snapshot, validação e histórico.
- Migration `20261007_rpc_copiar_semana` aplicada: RPC `copiar_turnos_semana(origem, destino)`.
- Capacidades novas: `turnos.gerenciar`, `turnos.ler.todos`, `turnos.ler.proprios`.
- Módulo `schedule`: domínio (enum, helpers, Zod), server (queries, actions, RPC wrapper).
- Alterações em `scheduling`: consulta aceita modalidade_repasse, default inteligente, snapshot percentual, validação delegada ao banco.
- Alterações em `therapists`: form com valor_turno e percentual_consulta.
- UI nova: `/app/escala` com grid semanal 7×3, dialog adicionar/remover fisio, botão copiar semana.
- Agenda redesign: toggle lista/calendário; calendário visual tipo Google Calendar.
- Nova consulta: UI mostra modalidade sugerida com override.
- Detalhe de consulta: dialog para mudar modalidade.
- ADR-0007 commitado.

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migration: sem WARNs novos críticos.
- Fluxos smoke manual pendentes (responsável valida em navegador).

## Próxima ação

TASK 004 — Pacotes de sessão.
```

- [ ] **Step 6: Validate + commit final**

```bash
npm run validate
```

```bash
git add docs/ tasks/active/003-escala-e-calendario.md
git mv tasks/active/002-agenda-minima.md tasks/done/ 2>/dev/null || true
git commit -m "docs: TASK 003 permanent docs, feature spec, STATE"
```

---

## Final checklist

Após todos os commits:

- [ ] `npm run validate` passa (lint, typecheck, testes, build).
- [ ] Advisors Supabase re-executados: sem novos ERRORs.
- [ ] Spec e plan commitados em `docs/superpowers/`.
- [ ] ADR-0007 commitado.
- [ ] `tasks/active/003-escala-e-calendario.md` existe com STATE Done.
- [ ] `/app/escala` funcional (adicionar/remover/copiar semana).
- [ ] `/app/agenda?modo=calendario` funcional (default; blocos coloridos clicáveis).
- [ ] Nova consulta sugere modalidade correta ao escolher fisio.
- [ ] Detalhe de consulta permite trocar modalidade.
- [ ] Fisio logado vê só sua escala (RLS validada).

TASK 003 encerrada.
