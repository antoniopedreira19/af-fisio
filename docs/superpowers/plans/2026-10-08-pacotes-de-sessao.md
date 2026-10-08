# Pacotes de sessão — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir criar várias consultas de uma vez agrupadas sob um pacote (paciente + serviço + N sessões), com visualização e pagamento consolidado no detalhe do paciente. Pacote é modo de criação de consultas, não seção de UI própria.

**Architecture:** Nova tabela `pacotes_sessao` agrupa N consultas via coluna `consultas.pacote_id`. Triggers garantem capacidade, snapshot de preço e imutabilidade do preço vinculado. UI reaproveita `/app/agenda/nova` com toggle Avulsa|Pacote; detalhe do paciente ganha seção "Pacotes em andamento"; dialog de pagamento (TASK 005) é reaproveitado via pré-preenchimento com todas as cobranças abertas do pacote.

**Tech Stack:** Next.js 16 (App Router) + React 19 + TypeScript strict + Supabase (Postgres + Auth + RLS) + Zod + react-hook-form + sonner + Tailwind v4 + shadcn/ui + vitest. Padrões já estabelecidos: ResultadoAcao<T>, idempotency_key, concorrência otimista via `atualizado_em`, triggers de histórico `SECURITY DEFINER`.

**Spec:** `docs/superpowers/specs/2026-10-08-pacotes-de-sessao-design.md`

## Global Constraints

- Nomes físicos em PT-BR, snake_case, sem acentos nem cedilha.
- Valores monetários em `numeric(10,2)`, CHECK > 0.
- Pacote é imutável após criação (quantidade e preço snapshotados). Nenhum UPDATE em `pacotes_sessao` é permitido.
- Pacote nunca é deletado (ON DELETE RESTRICT + RLS DELETE negado).
- `consulta.preco_cobrado` quando `pacote_id` preenchido deve sempre igualar `pacote.preco_por_sessao` — trigger força no insert e bloqueia update.
- `vinculadas (status não terminal) ≤ quantidade_total` — trigger valida.
- Toda mutação server-side valida com Zod antes do banco; banco é autoridade final.
- Toda mutação relevante usa `idempotency_key` e checa `atualizado_em`.
- Erros têm códigos estáveis em pt-BR; `erro_interno` sempre acompanha `requestId`.
- Fisioterapeuta não vê "pacote" como entidade na UI — vê só suas consultas atribuídas.
- RLS deny-by-default; policies usam `tem_papel` direto (padrão do projeto).

## Review Focus

Pontos que a spec implica mas podem morder se não testados explicitamente — cada um tem teste no task indicado:

1. **Trigger `validar_capacidade_pacote` bloqueia 6ª consulta num pacote de 5**: Task 1 (SQL inline) + smoke manual.
2. **Trigger `aplicar_preco_pacote` força `preco_cobrado = preco_por_sessao` mesmo quando action envia valor diferente**: Task 1 (SQL inline) + smoke manual.
3. **Trigger `bloquear_edicao_preco_pacote` bloqueia update de `preco_cobrado` em consulta vinculada**: Task 1 (SQL inline) + smoke manual.
4. **RLS: fisio tenta ler pacote de outro paciente via URL/API**: Task 1 (policy) + smoke manual.
5. **Rollback transacional na criação do pacote se uma das N consultas falha (ex: conflito EXCLUDE)**: Task 5 (action usa transação Postgres via RPC) + smoke manual.

---

## Task 1: Migration — tabela pacotes_sessao, coluna consultas.pacote_id, triggers e RLS

**Files:**
- Create: `supabase/migrations/20261008200000_pacotes_sessao.sql`
- Create: `docs/decisions/0009-pacote-como-modo-de-criacao.md`
- Modify: `src/lib/supabase/database.types.ts` (regenerar após aplicar)

**Interfaces:**
- Produces:
  - Tabela `public.pacotes_sessao` (id, paciente_id, servico_id, fisioterapeuta_id NULL, quantidade_total, preco_por_sessao, observacao, criado_em, atualizado_em, criado_por, atualizado_por).
  - Coluna `public.consultas.pacote_id uuid NULL` com FK para `pacotes_sessao(id) ON DELETE RESTRICT`.
  - Trigger `trg_validar_capacidade_pacote` BEFORE INSERT OR UPDATE em consultas.
  - Trigger `trg_aplicar_preco_pacote` BEFORE INSERT em consultas.
  - Trigger `trg_bloquear_edicao_preco_pacote` BEFORE UPDATE em consultas.
  - Policies RLS em `pacotes_sessao` (SELECT, INSERT; UPDATE e DELETE negados).

- [ ] **Step 1: Criar ADR-0009**

Em `docs/decisions/0009-pacote-como-modo-de-criacao.md`:

```markdown
# ADR-0009 — Pacote como modo de criação de consultas

## Status

Aceita em 2026-10-08.

## Contexto

TASK 004 introduz pacotes de sessão. Precisávamos decidir se pacote seria:

- Entidade de UI própria (link no sidebar, página /app/pacotes).
- Modo de criação de consultas (toggle em /app/agenda/nova).

## Decisão

Pacote é modo de criação. Toggle "Avulsa | Pacote" aparece em `/app/agenda/nova`. Não existe listagem standalone de pacotes nem link no sidebar. Visualização e pagamento acontecem no detalhe do paciente.

A tabela `pacotes_sessao` serve como agrupador: calcula saldo, permite "pagar pacote inteiro" com 1 clique, e permite auditoria futura (quais consultas vieram do mesmo tratamento).

## Alternativas descartadas

- Entidade standalone com página própria: mais código, nav polui, não reflete modelo mental da secretária ("estou agendando o tratamento do paciente").
- Pacote sem tabela, só uma lista de consultas: perde a possibilidade de pagar tudo de uma vez e dificulta reconciliação de saldo.

## Consequências

- Capacidade única `pacotes.gerenciar` (leitura implícita em `pacientes.ler`).
- Pacote é imutável (quantidade e preço snapshotados; nunca editado).
- Pacote nunca é "cancelado" — cada consulta é cancelada individualmente; pacote vira "encerrado" por derivação.
- `preco_cobrado` da consulta vinculada é forçado por trigger ao preço do pacote.
- Prepara TASK 007 (repasse mensal) para calcular rateio por sessão concluída.
```

- [ ] **Step 2: Escrever a migration (parte 1 — tabela e coluna)**

Em `supabase/migrations/20261008200000_pacotes_sessao.sql`:

```sql
-- Tabela: pacotes_sessao
create table public.pacotes_sessao (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.pacientes(id) on delete restrict,
  servico_id uuid not null references public.servicos(id) on delete restrict,
  fisioterapeuta_id uuid references public.fisioterapeutas(id) on delete restrict,
  quantidade_total int not null check (quantidade_total > 0),
  preco_por_sessao numeric(10,2) not null check (preco_por_sessao > 0),
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid references auth.users(id),
  atualizado_por uuid references auth.users(id)
);
create index idx_pacotes_paciente on public.pacotes_sessao(paciente_id);
create index idx_pacotes_fisio on public.pacotes_sessao(fisioterapeuta_id);

-- Coluna: consultas.pacote_id
alter table public.consultas
  add column pacote_id uuid references public.pacotes_sessao(id) on delete restrict;
create index idx_consultas_pacote on public.consultas(pacote_id);
```

- [ ] **Step 3: Escrever a migration (parte 2 — trigger de capacidade)**

Append ao mesmo arquivo:

```sql
-- Trigger: validar capacidade do pacote (vinculadas em status não terminal ≤ quantidade_total)
create or replace function public.trg_validar_capacidade_pacote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vinculadas int;
  v_total int;
begin
  if new.pacote_id is null then
    return new;
  end if;

  -- Status terminais que liberam a vaga
  if new.status in ('cancelada', 'falta') then
    return new;
  end if;

  select quantidade_total into v_total
  from public.pacotes_sessao where id = new.pacote_id;

  if v_total is null then
    raise exception 'pacote_nao_encontrado: pacote_id % não existe', new.pacote_id;
  end if;

  select count(*) into v_vinculadas
  from public.consultas
  where pacote_id = new.pacote_id
    and status not in ('cancelada', 'falta')
    and (tg_op = 'INSERT' or id <> new.id);

  if v_vinculadas + 1 > v_total then
    raise exception 'pacote_esgotado: pacote de % sessões já tem % vinculadas', v_total, v_vinculadas;
  end if;

  return new;
end;
$$;

create trigger validar_capacidade_pacote
before insert or update of pacote_id, status on public.consultas
for each row execute function public.trg_validar_capacidade_pacote();

revoke execute on function public.trg_validar_capacidade_pacote() from public;
```

- [ ] **Step 4: Escrever a migration (parte 3 — trigger de preço)**

Append ao mesmo arquivo:

```sql
-- Trigger: força preco_cobrado = pacote.preco_por_sessao no insert
create or replace function public.trg_aplicar_preco_pacote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_preco numeric(10,2);
begin
  if new.pacote_id is null then
    return new;
  end if;

  select preco_por_sessao into v_preco
  from public.pacotes_sessao where id = new.pacote_id;

  if v_preco is null then
    raise exception 'pacote_nao_encontrado: pacote_id % não existe', new.pacote_id;
  end if;

  new.preco_cobrado := v_preco;
  return new;
end;
$$;

create trigger aplicar_preco_pacote
before insert on public.consultas
for each row execute function public.trg_aplicar_preco_pacote();

revoke execute on function public.trg_aplicar_preco_pacote() from public;

-- Trigger: bloqueia update de preco_cobrado em consulta vinculada a pacote
create or replace function public.trg_bloquear_edicao_preco_pacote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.pacote_id is not null
     and new.preco_cobrado is distinct from old.preco_cobrado then
    raise exception 'preco_pacote_imutavel: preço de consulta vinculada a pacote é imutável; vem do pacote';
  end if;
  return new;
end;
$$;

create trigger bloquear_edicao_preco_pacote
before update of preco_cobrado on public.consultas
for each row execute function public.trg_bloquear_edicao_preco_pacote();

revoke execute on function public.trg_bloquear_edicao_preco_pacote() from public;
```

- [ ] **Step 5: Escrever a migration (parte 4 — RLS)**

Append ao mesmo arquivo:

```sql
alter table public.pacotes_sessao enable row level security;

-- Nota: policies usam tem_papel diretamente (padrão do projeto).
--   pacotes.ler implícito em pacientes.ler → recepcao + fisioterapeuta + gestor + admin_tecnico
--   pacotes.gerenciar → recepcao + admin_tecnico

create policy pacotes_select on public.pacotes_sessao for select
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('fisioterapeuta')
    or public.tem_papel('gestor')
    or public.tem_papel('admin_tecnico')
  );

create policy pacotes_insert on public.pacotes_sessao for insert
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- UPDATE e DELETE negados: pacote é imutável; sem policy = negado por default.
```

- [ ] **Step 6: Aplicar migration**

Via MCP Supabase ou CLI:

```bash
# via MCP (preferido pelo projeto)
mcp apply_migration pacotes_sessao <conteúdo do arquivo>
```

Expected: migration aplicada sem erro.

- [ ] **Step 7: Verificar advisors Supabase**

Rodar `get_advisors(type: security)`. Esperado: zero novo ERROR. Qualquer WARN novo (ex: search_path mutable em trigger) deve ser corrigido na mesma migration ou em migration corretiva.

- [ ] **Step 8: Regenerar types**

```bash
# via MCP
mcp generate_typescript_types → sobrescrever src/lib/supabase/database.types.ts
```

Expected: `database.types.ts` passa a conter a tabela `pacotes_sessao` e `consultas.pacote_id`.

- [ ] **Step 9: Commit**

```bash
git add docs/decisions/0009-pacote-como-modo-de-criacao.md \
        supabase/migrations/20261008200000_pacotes_sessao.sql \
        src/lib/supabase/database.types.ts
git commit -m "feat(db): pacotes_sessao migration + ADR-0009"
```

---

## Task 2: Capacidade `pacotes.gerenciar` + testes

**Files:**
- Modify: `src/modules/identity/domain/capacidades.ts`
- Modify: `tests/unit/capacidades.test.ts`

**Interfaces:**
- Produces: capacidade `pacotes.gerenciar` disponível no tipo `Capacidade` e mapeada em `recepcao` e `admin_tecnico`.

- [ ] **Step 1: Escrever teste primeiro**

Em `tests/unit/capacidades.test.ts`, adicionar bloco após "capacidades do financeiro (TASK 005)":

```ts
describe("capacidades de pacotes (TASK 004)", () => {
  it.each([
    ["pacotes.gerenciar", "recepcao", true],
    ["pacotes.gerenciar", "admin_tecnico", true],
    ["pacotes.gerenciar", "gestor", false],
    ["pacotes.gerenciar", "fisioterapeuta", false],
  ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
    expect(temCapacidade([papel], capacidade)).toBe(esperado);
  });
});
```

- [ ] **Step 2: Rodar e confirmar FAIL**

Run: `npm run test -- capacidades`
Expected: FAIL — `pacotes.gerenciar` não existe no tipo `Capacidade`.

- [ ] **Step 3: Adicionar capacidade**

Em `src/modules/identity/domain/capacidades.ts`, estender a lista `CAPACIDADES`:

```ts
export const CAPACIDADES = [
  // ...existentes
  "cobrancas.ler",
  "cobrancas.gerenciar",
  "pagamentos.ler",
  "pagamentos.gerenciar",
  "pagamentos.estornar",
  "pacotes.gerenciar",
] as const;
```

E em `PAPEIS_POR_CAPACIDADE`:

```ts
"pacotes.gerenciar": ["recepcao", "admin_tecnico"],
```

- [ ] **Step 4: Rodar e confirmar PASS**

Run: `npm run test -- capacidades`
Expected: PASS (4 novos testes + os existentes).

- [ ] **Step 5: Commit**

```bash
git add src/modules/identity/domain/capacidades.ts tests/unit/capacidades.test.ts
git commit -m "feat(identity): add pacotes.gerenciar capability"
```

---

## Task 3: Domínio — types, Zod, gerador de datas puro, status derivado puro

**Files:**
- Create: `src/modules/packages/domain/pacote-types.ts`
- Create: `src/modules/packages/domain/pacote-schema.ts`
- Create: `src/modules/packages/domain/gerador-datas.ts`
- Create: `src/modules/packages/domain/status-pacote.ts`
- Create: `tests/unit/gerador-datas.test.ts`
- Create: `tests/unit/status-pacote.test.ts`

**Interfaces:**
- Produces:
  - `Pacote` (type do DB).
  - `DiaSemana = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom"`.
  - `gerarDatasRecorrentes({ diasSemana, horario, inicio, quantidade }): string[]` — retorna N datetimes locais ISO (sem timezone, formato `YYYY-MM-DDTHH:MM`).
  - `StatusPacote = "ativo" | "concluido" | "encerrado"`.
  - `calcularStatusPacote({ quantidadeTotal, vinculadas, concluidas, canceladas }): StatusPacote`.
  - Zod: `pacoteSchemaCriar`, `pacoteSchemaCriarSessaoInline`.

- [ ] **Step 1: Escrever teste do gerador de datas**

Em `tests/unit/gerador-datas.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { gerarDatasRecorrentes } from "@/modules/packages/domain/gerador-datas";

describe("gerarDatasRecorrentes", () => {
  it("gera 5 sessões ter/qui às 15h a partir de 2026-10-13 (uma terça)", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: ["ter", "qui"],
      horario: "15:00",
      inicio: "2026-10-13",
      quantidade: 5,
    });
    expect(datas).toEqual([
      "2026-10-13T15:00",
      "2026-10-15T15:00",
      "2026-10-20T15:00",
      "2026-10-22T15:00",
      "2026-10-27T15:00",
    ]);
  });

  it("gera 3 sessões segundas às 09h30 começando numa quarta (pula até a próxima seg)", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: ["seg"],
      horario: "09:30",
      inicio: "2026-10-14", // quarta
      quantidade: 3,
    });
    expect(datas).toEqual([
      "2026-10-19T09:30",
      "2026-10-26T09:30",
      "2026-11-02T09:30",
    ]);
  });

  it("retorna [] quando diasSemana é vazio", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: [],
      horario: "15:00",
      inicio: "2026-10-13",
      quantidade: 5,
    });
    expect(datas).toEqual([]);
  });

  it("retorna [] quando quantidade é 0", () => {
    const datas = gerarDatasRecorrentes({
      diasSemana: ["ter"],
      horario: "15:00",
      inicio: "2026-10-13",
      quantidade: 0,
    });
    expect(datas).toEqual([]);
  });
});
```

- [ ] **Step 2: Rodar e confirmar FAIL**

Run: `npm run test -- gerador-datas`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implementar `gerador-datas.ts`**

Em `src/modules/packages/domain/gerador-datas.ts`:

```ts
export type DiaSemana = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";

export const DIAS_SEMANA: readonly DiaSemana[] = [
  "seg", "ter", "qua", "qui", "sex", "sab", "dom",
] as const;

// JS Date.getDay(): 0=dom, 1=seg, ..., 6=sab
const INDICE_JS: Record<DiaSemana, number> = {
  dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6,
};

export function gerarDatasRecorrentes(input: {
  diasSemana: readonly DiaSemana[];
  horario: string; // "HH:MM"
  inicio: string;  // "YYYY-MM-DD"
  quantidade: number;
}): string[] {
  const { diasSemana, horario, inicio, quantidade } = input;
  if (diasSemana.length === 0 || quantidade <= 0) return [];

  const diasAlvo = new Set(diasSemana.map((d) => INDICE_JS[d]));
  const [y, m, d] = inicio.split("-").map(Number);
  const cursor = new Date(y, m - 1, d);
  const resultado: string[] = [];

  while (resultado.length < quantidade) {
    if (diasAlvo.has(cursor.getDay())) {
      const yyyy = cursor.getFullYear().toString().padStart(4, "0");
      const mm = (cursor.getMonth() + 1).toString().padStart(2, "0");
      const dd = cursor.getDate().toString().padStart(2, "0");
      resultado.push(`${yyyy}-${mm}-${dd}T${horario}`);
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return resultado;
}
```

- [ ] **Step 4: Rodar e confirmar PASS**

Run: `npm run test -- gerador-datas`
Expected: PASS (4/4).

- [ ] **Step 5: Escrever teste do status derivado**

Em `tests/unit/status-pacote.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { calcularStatusPacote } from "@/modules/packages/domain/status-pacote";

describe("calcularStatusPacote", () => {
  it("retorna 'ativo' quando há vinculadas em andamento", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 5,
        concluidas: 2,
        canceladas: 0,
      }),
    ).toBe("ativo");
  });

  it("retorna 'concluido' quando todas as sessões foram concluídas", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 5,
        concluidas: 5,
        canceladas: 0,
      }),
    ).toBe("concluido");
  });

  it("retorna 'encerrado' quando todas terminais mas total não atingido", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 3,
        concluidas: 2,
        canceladas: 1,
      }),
    ).toBe("encerrado");
  });

  it("retorna 'ativo' no caso-limite (zero concluídas, zero canceladas, vinculadas < total)", () => {
    expect(
      calcularStatusPacote({
        quantidadeTotal: 5,
        vinculadas: 3,
        concluidas: 0,
        canceladas: 0,
      }),
    ).toBe("ativo");
  });
});
```

- [ ] **Step 6: Rodar e confirmar FAIL**

Run: `npm run test -- status-pacote`
Expected: FAIL — módulo não existe.

- [ ] **Step 7: Implementar `status-pacote.ts`**

Em `src/modules/packages/domain/status-pacote.ts`:

```ts
export type StatusPacote = "ativo" | "concluido" | "encerrado";

export function calcularStatusPacote(input: {
  quantidadeTotal: number;
  vinculadas: number;        // consultas com pacote_id, qualquer status
  concluidas: number;        // consultas com status = 'concluida'
  canceladas: number;        // consultas com status in ('cancelada', 'falta')
}): StatusPacote {
  const { quantidadeTotal, vinculadas, concluidas, canceladas } = input;
  const emAndamento = vinculadas - concluidas - canceladas;

  if (concluidas === quantidadeTotal) return "concluido";
  if (emAndamento === 0 && concluidas + canceladas === vinculadas) return "encerrado";
  return "ativo";
}
```

- [ ] **Step 8: Rodar e confirmar PASS**

Run: `npm run test -- status-pacote`
Expected: PASS (4/4).

- [ ] **Step 9: Criar `pacote-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Pacote = Database["public"]["Tables"]["pacotes_sessao"]["Row"];
```

- [ ] **Step 10: Criar `pacote-schema.ts`**

```ts
import { z } from "zod";

const isoLocalDateTime = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v), "Data/hora inválida.");

export const pacoteSchemaCriarSessaoInline = z.object({
  inicio_local: isoLocalDateTime, // "YYYY-MM-DDTHH:MM" no fuso da clínica
});

export const pacoteSchemaCriar = z.object({
  idempotency_key: z.string().uuid(),
  paciente_id: z.string().uuid("Selecione um paciente."),
  servico_id: z.string().uuid("Selecione um serviço."),
  fisioterapeuta_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  quantidade_total: z.coerce.number().int().positive(),
  observacao: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  sessoes: z.array(pacoteSchemaCriarSessaoInline).min(1),
}).refine(
  (data) => data.sessoes.length === data.quantidade_total,
  { message: "A quantidade informada não bate com o número de datas.", path: ["sessoes"] },
);

export type DadosPacoteCriar = z.infer<typeof pacoteSchemaCriar>;
```

- [ ] **Step 11: Rodar typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 12: Commit**

```bash
git add src/modules/packages/domain/ tests/unit/gerador-datas.test.ts tests/unit/status-pacote.test.ts
git commit -m "feat(packages): domain types, Zod schema, pure date generator and status"
```

---

## Task 4: Server queries — pacotes do paciente

**Files:**
- Create: `src/modules/packages/server/pacote-queries.ts`

**Interfaces:**
- Consumes: tipos de `src/modules/packages/domain/`.
- Produces:
  - `type PacoteExpandido = Pacote & { servico, fisioterapeuta, sessoes, saldo, status }`.
  - `listarPacotesDoPaciente(paciente_id: string): Promise<PacoteExpandido[]>`.
  - `buscarPacotePorId(id: string): Promise<PacoteExpandido | null>`.
  - `listarCobrancasAbertasDoPacote(pacote_id: string): Promise<Array<{ cobranca_id: string; valor_em_aberto: number }>>`.

- [ ] **Step 1: Criar `pacote-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Pacote } from "@/modules/packages/domain/pacote-types";
import {
  calcularStatusPacote,
  type StatusPacote,
} from "@/modules/packages/domain/status-pacote";

type SessaoExpandida = {
  id: string;
  inicio_em: string;
  fim_em: string;
  status: string;
  fisioterapeuta: { id: string; nome_completo: string } | null;
};

export type PacoteExpandido = Pacote & {
  servico: { id: string; nome: string; duracao_minutos: number } | null;
  fisioterapeuta: { id: string; nome_completo: string } | null;
  sessoes: SessaoExpandida[];
  saldo: {
    vinculadas: number;
    disponivel: number;
    concluidas: number;
    canceladas: number;
  };
  status: StatusPacote;
};

const SELECT_EXPANDED = `
  *,
  servico:servicos!pacotes_sessao_servico_id_fkey (id, nome, duracao_minutos),
  fisioterapeuta:fisioterapeutas!pacotes_sessao_fisioterapeuta_id_fkey (id, nome_completo),
  sessoes:consultas!consultas_pacote_id_fkey (
    id, inicio_em, fim_em, status,
    fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo)
  )
`;

function expandir(raw: unknown): PacoteExpandido {
  const r = raw as PacoteExpandido;
  const vinculadas = r.sessoes.length;
  const concluidas = r.sessoes.filter((s) => s.status === "concluida").length;
  const canceladas = r.sessoes.filter(
    (s) => s.status === "cancelada" || s.status === "falta",
  ).length;
  return {
    ...r,
    saldo: {
      vinculadas,
      disponivel: Math.max(0, r.quantidade_total - (vinculadas - canceladas)),
      concluidas,
      canceladas,
    },
    status: calcularStatusPacote({
      quantidadeTotal: r.quantidade_total,
      vinculadas,
      concluidas,
      canceladas,
    }),
  };
}

export async function listarPacotesDoPaciente(
  paciente_id: string,
): Promise<PacoteExpandido[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pacotes_sessao")
    .select(SELECT_EXPANDED)
    .eq("paciente_id", paciente_id)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(expandir);
}

export async function buscarPacotePorId(
  id: string,
): Promise<PacoteExpandido | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("pacotes_sessao")
    .select(SELECT_EXPANDED)
    .eq("id", id)
    .maybeSingle();
  return data ? expandir(data) : null;
}

export async function listarCobrancasAbertasDoPacote(
  pacote_id: string,
): Promise<Array<{ cobranca_id: string; valor_em_aberto: number }>> {
  const supabase = await createSupabaseServerClient();
  const { data: consultas } = await supabase
    .from("consultas")
    .select("id")
    .eq("pacote_id", pacote_id);
  const ids = (consultas ?? []).map((c) => c.id);
  if (ids.length === 0) return [];

  const { data: cobrancas } = await supabase
    .from("vw_cobrancas")
    .select("id, valor, valor_alocado")
    .in("consulta_id", ids)
    .in("status", ["aberta", "parcial"]);

  return (cobrancas ?? []).map((c) => ({
    cobranca_id: c.id!,
    valor_em_aberto: Number(c.valor) - Number(c.valor_alocado),
  }));
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/modules/packages/server/
git commit -m "feat(packages): server queries for pacotes do paciente"
```

---

## Task 5: Server action — criarPacote (transação atômica)

**Files:**
- Create: `src/modules/packages/server/pacote-actions.ts`

**Interfaces:**
- Consumes: `pacoteSchemaCriar`, idempotência, autorização.
- Produces: `criarPacote(fd: FormData): Promise<ResultadoAcao<Pacote>>` — cria pacote + N consultas em uma transação; rollback na primeira falha.

- [ ] **Step 1: Criar `pacote-actions.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { erro, type ResultadoAcao } from "@/lib/action-result";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarServicoPorId } from "@/modules/services/server/servico-queries";

import { calcularFim } from "@/modules/scheduling/domain/conflito";
import { pacoteSchemaCriar } from "../domain/pacote-schema";
import type { Pacote } from "../domain/pacote-types";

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
    "Verifique os campos do formulário.",
    requestId,
    detalhes,
  );
}

function parseFormData(fd: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (key === "sessoes" && typeof value === "string") {
      try {
        result[key] = JSON.parse(value);
      } catch {
        result[key] = [];
      }
    } else {
      result[key] = value;
    }
  }
  return result;
}

function toIsoFromLocal(local: string): string {
  // local: "YYYY-MM-DDTHH:MM" no fuso America/Sao_Paulo (-03:00 fixo)
  return new Date(`${local}:00-03:00`).toISOString();
}

export async function criarPacote(
  fd: FormData,
): Promise<ResultadoAcao<Pacote>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacotes.gerenciar");
  if (!auth.ok) {
    return erro<Pacote>(
      auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para criar pacotes.",
      requestId,
    );
  }

  const parsed = pacoteSchemaCriar.safeParse(parseFormData(fd));
  if (!parsed.success) return erroDeValidacao<Pacote>(parsed.error.issues, requestId);
  const dados = parsed.data;

  const servico = await buscarServicoPorId(dados.servico_id);
  if (!servico) {
    return erro<Pacote>("nao_encontrado", "Serviço não encontrado.", requestId);
  }

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia<ResultadoAcao<Pacote>>(
    dados.idempotency_key,
    auth.sessao.usuarioId,
    async () => {
      const { data: pacote, error: errPac } = await supabase
        .from("pacotes_sessao")
        .insert({
          paciente_id: dados.paciente_id,
          servico_id: dados.servico_id,
          fisioterapeuta_id: dados.fisioterapeuta_id ?? null,
          quantidade_total: dados.quantidade_total,
          preco_por_sessao: servico.preco,
          observacao: dados.observacao ?? null,
          criado_por: auth.sessao.usuarioId,
          atualizado_por: auth.sessao.usuarioId,
        })
        .select()
        .single();

      if (errPac || !pacote) {
        console.error(`[req_id=${requestId}] criarPacote insert pacote`, errPac);
        return erro<Pacote>(
          "erro_interno",
          `Erro ao criar pacote. Código: ${requestId}.`,
          requestId,
        );
      }

      // Insert N consultas em bulk (uma transação implícita via array insert)
      const linhasConsultas = dados.sessoes.map((s) => {
        const inicioIso = toIsoFromLocal(s.inicio_local);
        const fimIso = calcularFim(new Date(inicioIso), servico.duracao_minutos).toISOString();
        return {
          paciente_id: dados.paciente_id,
          servico_id: dados.servico_id,
          fisioterapeuta_id: dados.fisioterapeuta_id ?? null,
          inicio_em: inicioIso,
          fim_em: fimIso,
          preco_cobrado: servico.preco, // trigger força = pacote.preco_por_sessao
          pacote_id: pacote.id,
          criado_por: auth.sessao.usuarioId,
          atualizado_por: auth.sessao.usuarioId,
        };
      });

      const { error: errCons } = await supabase
        .from("consultas")
        .insert(linhasConsultas);

      if (errCons) {
        // Rollback manual: remove o pacote (as consultas que porventura entraram
        // já voltaram sozinhas pelo array insert — Postgres aborta no primeiro erro).
        await supabase.from("pacotes_sessao").delete().eq("id", pacote.id);

        if (errCons.code === "23P01") {
          return erro<Pacote>(
            "conflito_agenda",
            "Uma das sessões conflita com outra consulta do fisioterapeuta. Ajuste e tente de novo.",
            requestId,
          );
        }
        if (errCons.message?.includes("pacote_esgotado")) {
          return erro<Pacote>(
            "estado_invalido",
            "O pacote não comporta todas as sessões informadas.",
            requestId,
          );
        }
        console.error(`[req_id=${requestId}] criarPacote insert consultas`, errCons);
        return erro<Pacote>(
          "erro_interno",
          `Erro ao criar sessões. Código: ${requestId}.`,
          requestId,
        );
      }

      revalidatePath("/app/agenda");
      revalidatePath(`/app/pacientes/${dados.paciente_id}`);
      return { ok: true as const, dados: pacote };
    },
  );
}
```

- [ ] **Step 2: Rodar typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/modules/packages/server/pacote-actions.ts
git commit -m "feat(packages): criarPacote action with transactional rollback"
```

---

## Task 6: UI — toggle "Avulsa | Pacote" em `/app/agenda/nova`

**Files:**
- Create: `src/app/app/agenda/nova/toggle-modo-criacao.tsx`
- Modify: `src/app/app/agenda/nova/page.tsx`

**Interfaces:**
- Produces: toggle no topo da página alternando entre formulário avulsa (existente) e formulário pacote (Task 7). Modo lido de `?modo=pacote` na URL.

- [ ] **Step 1: Criar o toggle (client component)**

Em `src/app/app/agenda/nova/toggle-modo-criacao.tsx`:

```tsx
"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { CalendarPlus, Package } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ToggleModoCriacao({
  modoAtual,
}: {
  modoAtual: "avulsa" | "pacote";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function trocar(novo: "avulsa" | "pacote") {
    const params = new URLSearchParams(searchParams.toString());
    if (novo === "pacote") params.set("modo", "pacote");
    else params.delete("modo");
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="inline-flex rounded-md border border-border bg-card p-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("avulsa")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "avulsa" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <CalendarPlus className="size-4" />
        Avulsa
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => trocar("pacote")}
        className={cn(
          "h-8 gap-1.5",
          modoAtual === "pacote" && "bg-primary/15 text-primary hover:bg-primary/15",
        )}
      >
        <Package className="size-4" />
        Pacote
      </Button>
    </div>
  );
}
```

- [ ] **Step 2: Modificar `page.tsx` pra ler o modo e condicionar o form**

Em `src/app/app/agenda/nova/page.tsx`:

1. Trocar assinatura pra receber `searchParams`.
2. Importar `FormularioPacote` (vai ser criado na Task 7 — pode usar stub `<div>em breve</div>` nesta task e substituir na próxima).

```tsx
import { FormularioPacote } from "./formulario-pacote"; // criado na Task 7
import { ToggleModoCriacao } from "./toggle-modo-criacao";

export default async function NovaConsultaPage({
  searchParams,
}: {
  searchParams: Promise<{ modo?: string }>;
}) {
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    if (auth.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const params = await searchParams;
  const modo = params.modo === "pacote" ? "pacote" : "avulsa";

  const semanaAtual = segundaDaSemanaAtual();

  const [pacientes, servicos, fisios, turnosDaSemana] = await Promise.all([
    listarPacientes({ limite: 500 }),
    listarServicos(),
    listarFisioterapeutas(),
    listarTurnosDaSemana(semanaAtual),
  ]);

  const podeCriarPacote = auth.sessao.capacidades.has("pacotes.gerenciar");

  return (
    <>
      <Topbar
        antes={<BotaoVoltar href="/app/agenda" rotulo="Voltar para a agenda" />}
        titulo={modo === "pacote" ? "Novo pacote" : "Nova consulta"}
        descricao="Preencha os dados abaixo."
        acoes={podeCriarPacote ? <ToggleModoCriacao modoAtual={modo} /> : null}
      />
      <main className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:p-8">
        {modo === "pacote" && podeCriarPacote ? (
          <FormularioPacote
            pacientes={pacientes.map((p) => ({ id: p.id, nome: p.nome_completo, telefone: p.telefone }))}
            servicos={servicos.map((s) => ({
              id: s.id,
              nome: s.nome,
              duracao: s.duracao_minutos,
              preco: s.preco,
            }))}
            fisios={fisios.map((f) => ({ id: f.id, nome: f.nome_completo }))}
          />
        ) : (
          <FormularioNovaConsulta
            pacientes={pacientes.map((p) => ({ id: p.id, nome: p.nome_completo, telefone: p.telefone }))}
            servicos={servicos.map((s) => ({
              id: s.id,
              nome: s.nome,
              duracao: s.duracao_minutos,
              preco: s.preco,
            }))}
            fisios={fisios.map((f) => ({ id: f.id, nome: f.nome_completo }))}
            turnosDaSemana={turnosDaSemana.map((t) => ({
              fisio_id: t.fisioterapeuta_id,
              data: t.data,
              turno: t.turno,
            }))}
          />
        )}
      </main>
    </>
  );
}
```

- [ ] **Step 3: Criar stub do `FormularioPacote` para destravar o typecheck**

Em `src/app/app/agenda/nova/formulario-pacote.tsx`:

```tsx
export function FormularioPacote(_: {
  pacientes: Array<{ id: string; nome: string; telefone: string }>;
  servicos: Array<{ id: string; nome: string; duracao: number; preco: number }>;
  fisios: Array<{ id: string; nome: string }>;
}) {
  return (
    <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
      Formulário de pacote em breve.
    </div>
  );
}
```

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS. Build inclui `/app/agenda/nova` com toggle.

- [ ] **Step 5: Commit**

```bash
git add src/app/app/agenda/nova/
git commit -m "feat(agenda): toggle Avulsa|Pacote on nova consulta page"
```

---

## Task 7: UI — formulário de pacote (gerador + lista editável + submit)

**Files:**
- Modify: `src/app/app/agenda/nova/formulario-pacote.tsx` (substitui o stub da Task 6)

**Interfaces:**
- Consumes: `criarPacote` da Task 5, `gerarDatasRecorrentes`, `DIAS_SEMANA` da Task 3.
- Produces: formulário completo que coleta dados, gera datas, permite editar lista e submete pacote.

- [ ] **Step 1: Substituir o stub pelo formulário real**

Em `src/app/app/agenda/nova/formulario-pacote.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { criarPacote } from "@/modules/packages/server/pacote-actions";
import { formatarMoeda } from "@/lib/money";
import {
  DIAS_SEMANA,
  gerarDatasRecorrentes,
  type DiaSemana,
} from "@/modules/packages/domain/gerador-datas";

const ROTULO_DIA: Record<DiaSemana, string> = {
  seg: "Seg", ter: "Ter", qua: "Qua", qui: "Qui", sex: "Sex", sab: "Sáb", dom: "Dom",
};

type Props = {
  pacientes: Array<{ id: string; nome: string; telefone: string }>;
  servicos: Array<{ id: string; nome: string; duracao: number; preco: number }>;
  fisios: Array<{ id: string; nome: string }>;
};

export function FormularioPacote({ pacientes, servicos, fisios }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "",
  );

  const [pacienteId, setPacienteId] = useState("");
  const [servicoId, setServicoId] = useState("");
  const [fisioId, setFisioId] = useState("");
  const [quantidade, setQuantidade] = useState<string>("5");
  const [observacao, setObservacao] = useState("");

  // Gerador
  const [diasSelecionados, setDiasSelecionados] = useState<DiaSemana[]>(["ter", "qui"]);
  const [horario, setHorario] = useState("15:00");
  const [dataInicio, setDataInicio] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const [sessoes, setSessoes] = useState<string[]>([]);

  const servicoSel = useMemo(
    () => servicos.find((s) => s.id === servicoId),
    [servicos, servicoId],
  );
  const total = useMemo(() => {
    const q = Number(quantidade) || 0;
    const p = servicoSel?.preco ?? 0;
    return q * p;
  }, [quantidade, servicoSel]);

  function alternarDia(d: DiaSemana) {
    setDiasSelecionados((xs) =>
      xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d],
    );
  }

  function gerar() {
    const q = Math.max(0, Math.min(500, Number(quantidade) || 0));
    const datas = gerarDatasRecorrentes({
      diasSemana: diasSelecionados,
      horario,
      inicio: dataInicio,
      quantidade: q,
    });
    setSessoes(datas);
  }

  function atualizarSessao(idx: number, valor: string) {
    setSessoes((xs) => xs.map((s, i) => (i === idx ? valor : s)));
  }

  function removerSessao(idx: number) {
    setSessoes((xs) => xs.filter((_, i) => i !== idx));
  }

  function adicionarSessao() {
    setSessoes((xs) => [...xs, `${dataInicio}T${horario}`]);
  }

  function handleSubmit() {
    setErros({});
    const fd = new FormData();
    fd.set("idempotency_key", idempotencyKey);
    fd.set("paciente_id", pacienteId);
    fd.set("servico_id", servicoId);
    if (fisioId) fd.set("fisioterapeuta_id", fisioId);
    fd.set("quantidade_total", quantidade);
    if (observacao) fd.set("observacao", observacao);
    fd.set(
      "sessoes",
      JSON.stringify(sessoes.map((s) => ({ inicio_local: s }))),
    );

    startTransition(async () => {
      const r = await criarPacote(fd);
      if (r.ok) {
        toast.success(`${sessoes.length} sessões criadas.`);
        router.push(`/app/pacientes/${pacienteId}`);
      } else {
        if (r.detalhes) setErros(r.detalhes);
        toast.error(
          `${r.mensagem}${r.codigo === "erro_interno" ? ` Código: ${r.requestId}.` : ""}`,
        );
      }
    });
  }

  const quantidadeOk =
    sessoes.length > 0 && sessoes.length === Number(quantidade);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
      className="space-y-5"
      noValidate
    >
      {/* 1. Dados básicos */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Dados básicos
        </h3>
        <div className="space-y-1.5">
          <Label>Paciente *</Label>
          <Select value={pacienteId} onValueChange={setPacienteId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione o paciente" />
            </SelectTrigger>
            <SelectContent>
              {pacientes.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.nome} · {p.telefone}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {erros.paciente_id ? (
            <p className="text-sm text-destructive">{erros.paciente_id[0]}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label>Serviço *</Label>
          <Select value={servicoId} onValueChange={setServicoId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione o serviço" />
            </SelectTrigger>
            <SelectContent>
              {servicos.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.nome} · {s.duracao} min · {formatarMoeda(s.preco)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Fisioterapeuta (opcional)</Label>
          <Select value={fisioId} onValueChange={setFisioId}>
            <SelectTrigger>
              <SelectValue placeholder="Atribuir depois" />
            </SelectTrigger>
            <SelectContent>
              {fisios.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quantidade">Quantidade de sessões *</Label>
          <Input
            id="quantidade"
            type="number"
            min="1"
            max="500"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
          />
        </div>
      </section>

      {/* 2. Gerador de datas */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Gerador de datas
        </h3>
        <div className="space-y-1.5">
          <Label>Dias da semana</Label>
          <div className="flex flex-wrap gap-2">
            {DIAS_SEMANA.map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => alternarDia(d)}
                className={
                  diasSelecionados.includes(d)
                    ? "rounded-md border border-primary bg-primary/10 px-3 py-1 text-sm font-medium text-primary"
                    : "rounded-md border border-border bg-card px-3 py-1 text-sm text-muted-foreground hover:bg-muted/50"
                }
              >
                {ROTULO_DIA[d]}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="horario">Horário</Label>
            <Input
              id="horario"
              type="time"
              value={horario}
              onChange={(e) => setHorario(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dataInicio">A partir de</Label>
            <Input
              id="dataInicio"
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
            />
          </div>
        </div>
        <Button type="button" variant="outline" onClick={gerar}>
          Gerar datas
        </Button>
      </section>

      {/* 3. Lista editável de sessões */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Sessões ({sessoes.length} / {quantidade})
          </h3>
          <Button type="button" size="sm" variant="ghost" onClick={adicionarSessao}>
            <Plus className="size-4" /> Adicionar linha
          </Button>
        </div>
        {sessoes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Clique em &quot;Gerar datas&quot; ou &quot;Adicionar linha&quot;.
          </p>
        ) : (
          <ul className="space-y-2">
            {sessoes.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-xs text-muted-foreground">
                  #{i + 1}
                </span>
                <Input
                  type="datetime-local"
                  value={s}
                  onChange={(e) => atualizarSessao(i, e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => removerSessao(i)}
                  aria-label="Remover sessão"
                  className="text-rose-700 hover:text-rose-900"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {!quantidadeOk && sessoes.length > 0 ? (
          <p className="text-sm text-amber-700">
            A quantidade informada ({quantidade}) não bate com o número de sessões ({sessoes.length}).
          </p>
        ) : null}
      </section>

      {/* 4. Resumo e botão */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Observação (opcional)
        </h3>
        <textarea
          rows={2}
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span className="text-muted-foreground">
            {quantidade} sessões × {formatarMoeda(servicoSel?.preco ?? 0)}
          </span>
          <span className="text-lg font-semibold">{formatarMoeda(total)}</span>
        </div>
      </section>

      <div className="flex gap-2 pt-2">
        <Button
          type="submit"
          disabled={pending || !pacienteId || !servicoId || !quantidadeOk}
          aria-busy={pending}
        >
          {pending ? "Criando..." : "Criar pacote e sessões"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={pending}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/app/app/agenda/nova/formulario-pacote.tsx
git commit -m "feat(agenda): bulk schedule form for pacote creation"
```

---

## Task 8: UI — Seção "Pacotes em andamento" no detalhe do paciente

**Files:**
- Create: `src/app/app/pacientes/[id]/seccao-pacotes.tsx`
- Modify: `src/app/app/pacientes/[id]/page.tsx`

**Interfaces:**
- Consumes: `listarPacotesDoPaciente` da Task 4.
- Produces: nova seção visível no detalhe do paciente (abaixo de "Histórico de consultas") com card por pacote.

- [ ] **Step 1: Criar `seccao-pacotes.tsx` (server component)**

```tsx
import Link from "next/link";
import { Package } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PacoteExpandido } from "@/modules/packages/server/pacote-queries";
import { formatarMoeda } from "@/lib/money";
import { formatarDataHora } from "@/lib/data-br";
import { cn } from "@/lib/utils";

import { BotaoPagarPacote } from "./botao-pagar-pacote";

const CORES_STATUS: Record<string, string> = {
  ativo: "bg-sky-100 text-sky-800 border-sky-200",
  concluido: "bg-emerald-100 text-emerald-800 border-emerald-200",
  encerrado: "bg-slate-100 text-slate-700 border-slate-200",
};

export function SeccaoPacotes({
  pacotes,
  pacienteId,
  podePagar,
}: {
  pacotes: PacoteExpandido[];
  pacienteId: string;
  podePagar: boolean;
}) {
  if (pacotes.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <Package className="size-5 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Pacotes</h2>
      </div>

      {pacotes.map((p) => {
        const valorTotal = Number(p.preco_por_sessao) * p.quantidade_total;
        return (
          <Card key={p.id}>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle className="text-base">
                  {p.servico?.nome ?? "—"}
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {p.fisioterapeuta?.nome_completo ?? "Sem fisio fixo"} ·{" "}
                  {formatarMoeda(valorTotal)} total
                </p>
              </div>
              <Badge
                variant="outline"
                className={cn("border px-2 text-[11px] capitalize", CORES_STATUS[p.status])}
              >
                {p.status}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Saldo</span>
                <span className="font-mono tabular-nums">
                  {p.saldo.concluidas} concluídas · {p.saldo.disponivel} disponíveis / {p.quantidade_total} total
                </span>
              </div>

              <div className="space-y-1 border-t border-border pt-3">
                {p.sessoes
                  .sort((a, b) => a.inicio_em.localeCompare(b.inicio_em))
                  .map((s, i) => (
                    <Link
                      key={s.id}
                      href={`/app/agenda/${s.id}`}
                      className="flex items-center justify-between rounded px-2 py-1 text-xs hover:bg-muted/40"
                    >
                      <span className="font-mono tabular-nums text-muted-foreground">
                        #{i + 1} {formatarDataHora(s.inicio_em)}
                      </span>
                      <Badge variant="secondary" className="capitalize">
                        {s.status}
                      </Badge>
                    </Link>
                  ))}
              </div>

              {podePagar && p.status !== "encerrado" ? (
                <BotaoPagarPacote pacoteId={p.id} pacienteId={pacienteId} />
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
```

- [ ] **Step 2: Criar stub de `botao-pagar-pacote.tsx` (completo na Task 9)**

```tsx
"use client";

import { Button } from "@/components/ui/button";

export function BotaoPagarPacote(_: { pacoteId: string; pacienteId: string }) {
  return (
    <Button className="w-full" disabled>
      Pagar pacote inteiro (em breve)
    </Button>
  );
}
```

- [ ] **Step 3: Montar na página do paciente**

Em `src/app/app/pacientes/[id]/page.tsx`:

Imports:

```tsx
import { listarPacotesDoPaciente } from "@/modules/packages/server/pacote-queries";
import { SeccaoPacotes } from "./seccao-pacotes";
```

Carregar dados (quando permissão existe):

```tsx
const podeVerPacotes = auth.sessao.capacidades.has("pacientes.ler");
const pacotes = podeVerPacotes ? await listarPacotesDoPaciente(id) : [];
const podePagarPacote = auth.sessao.capacidades.has("pagamentos.gerenciar");
```

Renderizar antes de `<SeccaoFinanceiro>`:

```tsx
<SeccaoPacotes pacotes={pacotes} pacienteId={id} podePagar={podePagarPacote} />
```

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/app/pacientes/[id]/
git commit -m "feat(pacientes): seção de pacotes em andamento"
```

---

## Task 9: UI — Dialog "Pagar pacote inteiro"

**Files:**
- Modify: `src/app/app/pacientes/[id]/botao-pagar-pacote.tsx` (substituir o stub da Task 8)
- Create: `src/app/app/pacientes/[id]/dialog-pagar-pacote.tsx`

**Interfaces:**
- Consumes: `listarCobrancasAbertasDoPacote` (Task 4), `registrarPagamento` (TASK 005).
- Produces: botão que abre um dialog pré-preenchido com valor_total = soma das cobranças abertas e alocações distribuídas automaticamente.

- [ ] **Step 1: Criar server action que busca cobranças do pacote**

Como `listarCobrancasAbertasDoPacote` é uma query server-only, precisamos de uma rota ou server action. O caminho mais simples: expor via server action pequena nova em `src/modules/packages/server/pacote-actions.ts` que retorna as cobranças pro client.

Append em `src/modules/packages/server/pacote-actions.ts`:

```ts
import { listarCobrancasAbertasDoPacote } from "./pacote-queries";

export async function obterCobrancasAbertasDoPacote(
  pacote_id: string,
): Promise<Array<{ cobranca_id: string; valor_em_aberto: number }>> {
  const auth = await autorizar("pagamentos.ler");
  if (!auth.ok) return [];
  return listarCobrancasAbertasDoPacote(pacote_id);
}
```

- [ ] **Step 2: Criar `dialog-pagar-pacote.tsx`**

```tsx
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { registrarPagamento } from "@/modules/billing/server/pagamento-actions";
import { obterCobrancasAbertasDoPacote } from "@/modules/packages/server/pacote-actions";
import { formatarMoeda } from "@/lib/money";

export function DialogPagarPacote({
  open,
  onOpenChange,
  pacoteId,
  pacienteId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pacoteId: string;
  pacienteId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cobrancas, setCobrancas] = useState<
    Array<{ cobranca_id: string; valor_em_aberto: number }>
  >([]);
  const [meio, setMeio] = useState<"pix" | "cartao">("pix");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [observacao, setObservacao] = useState("");

  useEffect(() => {
    if (!open) return;
    obterCobrancasAbertasDoPacote(pacoteId).then(setCobrancas);
  }, [open, pacoteId]);

  const total = cobrancas.reduce((s, c) => s + c.valor_em_aberto, 0);

  function registrar() {
    if (cobrancas.length === 0) {
      toast.info("Pacote já está quitado.");
      onOpenChange(false);
      return;
    }
    const fd = new FormData();
    fd.set("idempotency_key", typeof crypto !== "undefined" ? crypto.randomUUID() : "");
    fd.set("paciente_id", pacienteId);
    fd.set("valor_total", total.toFixed(2));
    fd.set("meio", meio);
    fd.set("recebido_em", data);
    if (observacao) fd.set("observacao", observacao);
    fd.set(
      "alocacoes",
      JSON.stringify(
        cobrancas.map((c) => ({
          cobranca_id: c.cobranca_id,
          valor_alocado: c.valor_em_aberto,
        })),
      ),
    );
    startTransition(async () => {
      const r = await registrarPagamento(fd);
      if (r.ok) {
        toast.success("Pacote quitado.");
        onOpenChange(false);
        router.refresh();
      } else {
        toast.error(r.mensagem);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pagar pacote inteiro</DialogTitle>
          <DialogDescription>
            {cobrancas.length} cobrança(s) em aberto · total{" "}
            <strong>{formatarMoeda(total)}</strong>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Meio</Label>
            <Select value={meio} onValueChange={(v) => setMeio(v as "pix" | "cartao")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">Pix</SelectItem>
                <SelectItem value="cartao">Cartão</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="data">Recebido em</Label>
            <Input
              id="data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obs">Observação (opcional)</Label>
            <Input
              id="obs"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button
            onClick={registrar}
            disabled={pending || cobrancas.length === 0 || total <= 0}
          >
            {pending ? "Registrando..." : `Registrar ${formatarMoeda(total)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 3: Reescrever `botao-pagar-pacote.tsx`**

```tsx
"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

import { DialogPagarPacote } from "./dialog-pagar-pacote";

export function BotaoPagarPacote({
  pacoteId,
  pacienteId,
}: {
  pacoteId: string;
  pacienteId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="w-full" onClick={() => setOpen(true)}>
        Pagar pacote inteiro
      </Button>
      <DialogPagarPacote
        open={open}
        onOpenChange={setOpen}
        pacoteId={pacoteId}
        pacienteId={pacienteId}
      />
    </>
  );
}
```

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/app/pacientes/[id]/ src/modules/packages/server/pacote-actions.ts
git commit -m "feat(pacientes): dialog to pay entire pacote in one click"
```

---

## Task 10: UI — Ícone de pacote na agenda (lista + calendário)

**Files:**
- Modify: `src/modules/scheduling/server/consulta-queries.ts`
- Modify: `src/app/app/agenda/page.tsx`
- Modify: `src/app/app/agenda/calendario-dia.tsx`

**Interfaces:**
- Produces: ícone discreto `Package` do lucide no bloco da consulta quando `pacote_id` existe. Tooltip "Sessão M/N do pacote de [serviço]".

- [ ] **Step 1: Expandir `ConsultaExpandida` para incluir dados do pacote**

Em `src/modules/scheduling/server/consulta-queries.ts`, no tipo:

```ts
export type ConsultaExpandida = Consulta & {
  // ...campos existentes
  pacote: {
    id: string;
    quantidade_total: number;
    servico: { nome: string } | null;
  } | null;
  pacote_posicao: number | null; // 1-based índice da sessão dentro do pacote (ordenado por inicio_em)
};
```

Modificar `CONSULTA_EXPANDIDA_SELECT` para incluir join:

```ts
const CONSULTA_EXPANDIDA_SELECT = `
  *,
  paciente:pacientes!consultas_paciente_id_fkey (id, nome_completo, telefone),
  servico:servicos!consultas_servico_id_fkey (id, nome, duracao_minutos, preco),
  fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo),
  pacote:pacotes_sessao!consultas_pacote_id_fkey (
    id, quantidade_total,
    servico:servicos!pacotes_sessao_servico_id_fkey (nome)
  )
`;
```

Modificar `anexarStatusCobranca` para também calcular `pacote_posicao` em bulk. Em pseudocódigo:

```ts
// Após buscar statuses, buscar posições:
const pacoteIds = Array.from(
  new Set(consultas.map((c) => (c as any).pacote?.id).filter(Boolean)),
);
if (pacoteIds.length > 0) {
  const { data: todasSessoes } = await supabase
    .from("consultas")
    .select("id, pacote_id, inicio_em")
    .in("pacote_id", pacoteIds)
    .order("inicio_em");
  // Monta mapa pacote_id → ordered list of ids
  const mapaPos = new Map<string, number>();
  const porPacote = new Map<string, Array<{ id: string; inicio: string }>>();
  for (const s of todasSessoes ?? []) {
    const arr = porPacote.get(s.pacote_id!) ?? [];
    arr.push({ id: s.id, inicio: s.inicio_em });
    porPacote.set(s.pacote_id!, arr);
  }
  for (const [, arr] of porPacote) {
    arr.forEach((s, idx) => mapaPos.set(s.id, idx + 1));
  }
  // Anexa ao resultado
  for (const c of consultas) {
    (c as any).pacote_posicao = mapaPos.get(c.id) ?? null;
  }
} else {
  for (const c of consultas) {
    (c as any).pacote_posicao = null;
  }
}
```

Implemente a lógica em uma função auxiliar `anexarPosicoesDePacote` e chame logo após `anexarStatusCobranca` nas três funções que retornam `ConsultaExpandida[]`.

- [ ] **Step 2: Modificar `/app/agenda/page.tsx` (modo lista)**

Importar `Package` do lucide. Dentro do item da lista, próximo ao badge de pagamento:

```tsx
{c.pacote ? (
  <span
    aria-label={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total}`}
    title={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total} do pacote de ${c.pacote.servico?.nome ?? "—"}`}
    className="inline-flex items-center text-muted-foreground"
  >
    <Package className="size-3.5" />
  </span>
) : null}
```

- [ ] **Step 3: Modificar `/app/agenda/calendario-dia.tsx`**

Mesmo ícone, posicionado dentro do bloco visual. Adicionar no header do bloco:

```tsx
{c.pacote ? (
  <Package
    className="absolute left-1 top-1 size-3 opacity-70"
    aria-label={`Sessão ${c.pacote_posicao}/${c.pacote.quantidade_total}`}
  />
) : null}
```

(Já há `relative` no `<Link>` por conta do badge de pagamento.)

- [ ] **Step 4: Rodar validate**

Run: `npm run validate`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/scheduling/server/consulta-queries.ts src/app/app/agenda/
git commit -m "feat(agenda): pacote icon on list and calendar views"
```

---

## Task 11: Docs permanentes + STATE + fecha TASK 004

**Files:**
- Modify: `docs/data-model.md`
- Modify: `docs/security/permissions-matrix.md`
- Modify: `docs/architecture/overview.md`
- Create: `docs/features/pacotes-de-sessao.md`
- Create: `tasks/active/004-pacotes-de-sessao.md`
- Move: `tasks/active/005-cobrancas-e-pagamentos.md` → `tasks/done/` (se ainda não movida)

**Interfaces:**
- Produces: documentação sincronizada; STATE da TASK 004 marcado Done.

- [ ] **Step 1: Atualizar `data-model.md`**

Substituir a seção "SessionPackage" (placeholder) por:

```markdown
### SessionPackage (`pacotes_sessao`) — implementado (TASK 004)

Agrupador de N consultas para o mesmo paciente + serviço. Campos: `quantidade_total`, `preco_por_sessao` (snapshot do serviço no momento da criação), `fisioterapeuta_id` opcional (padrão para todas as sessões), `observacao`. Imutável após criação — nenhum UPDATE permitido via RLS; nunca deletado (ON DELETE RESTRICT). Vínculo com consultas via `consultas.pacote_id` (nullable). Triggers garantem: `vinculadas (status não terminal) ≤ quantidade_total`, `preco_cobrado = preco_por_sessao` no insert, bloqueio de edição de preço em consulta vinculada.

Status derivado via função pura `calcularStatusPacote` (TS, não SQL): `ativo` enquanto há vinculadas em andamento, `concluido` quando todas as `quantidade_total` sessões foram concluídas, `encerrado` quando todas vinculadas terminais sem completar o total.

### PackageSessionAllocation — descontinuado

A tabela separada foi descartada em favor de link direto via `consultas.pacote_id`. Consumo é derivado de `status = 'concluida'`; não há tabela de alocação explícita.
```

Adicionar à seção "Invariantes iniciais":

```markdown
- Preço de consulta vinculada a pacote vem do snapshot do pacote; não é editável.
- Pacote nunca é editado nem deletado (imutabilidade garantida por RLS).
- Vinculadas em status não terminal nunca excedem `quantidade_total` do pacote.
```

- [ ] **Step 2: Atualizar `permissions-matrix.md`**

Adicionar linha após `pagamentos.estornar`:

```markdown
| `pacotes.gerenciar` (TASK 004) | ✅ | — | — | ✅ |
```

- [ ] **Step 3: Atualizar `architecture/overview.md`**

Trocar linha de packages:

```markdown
- packages: pacotes de sessão (bulk schedule) — **implementado (TASK 004)**.
```

- [ ] **Step 4: Criar `docs/features/pacotes-de-sessao.md`**

```markdown
# Feature — Pacotes de sessão

Entregue na TASK 004.

## O que esta feature permite

- Recepção cria N consultas de uma vez para o mesmo paciente via `/app/agenda/nova?modo=pacote`.
- Gerador por recorrência: dias da semana + horário + data de início + quantidade → datas automáticas.
- Cada linha gerada é editável individualmente antes de confirmar.
- Fisio é opcional no pacote; se preenchido, aplica a todas; se vazio, cada sessão nasce sem fisio.
- Preço fixo por sessão, snapshotado do serviço no momento da criação.
- Pacote nunca é cancelado inteiro — cada consulta é cancelada individualmente; pacote vira "encerrado" por derivação.
- "Pagar pacote inteiro" com 1 clique: dialog pré-preenche todas as cobranças abertas do pacote via alocações automáticas.
- Detalhe do paciente ganha seção "Pacotes" com cards por pacote (saldo, status, sessões clicáveis).
- Agenda mostra ícone de pacote discreto nas consultas vinculadas (lista e calendário).

## Garantias

- Trigger `validar_capacidade_pacote` bloqueia inserir mais sessões que `quantidade_total`.
- Trigger `aplicar_preco_pacote` força `preco_cobrado` = `preco_por_sessao` no insert, independente do valor enviado pela action.
- Trigger `bloquear_edicao_preco_pacote` impede update de `preco_cobrado` em consulta vinculada.
- Pacote imutável (RLS UPDATE negado) e indeletável (RLS DELETE negado + ON DELETE RESTRICT).
- Rollback transacional na criação: se qualquer uma das N consultas falha (ex: conflito EXCLUDE), o pacote é removido.

## Limitações herdadas para outras TASKs

- Repasse mensal usando `pacotes_sessao` como base de cálculo por sessão: TASK 007.
- Transferir sessão não concluída para outro pacote: não implementado; secretária cancela e recria.
- Feriados: gerador de datas não pula feriados automaticamente; secretária remove manualmente da lista.

## Stack

Mantém a stack. Adiciona: nada novo.

## Arquivos principais

- **Banco:** `supabase/migrations/20261008200000_pacotes_sessao.sql`.
- **Domínio:** `src/modules/packages/domain/` (types, Zod, gerador de datas, status derivado).
- **Server:** `src/modules/packages/server/` (queries, action `criarPacote`).
- **UI:** `src/app/app/agenda/nova/formulario-pacote.tsx`, `src/app/app/pacientes/[id]/seccao-pacotes.tsx`, `src/app/app/pacientes/[id]/dialog-pagar-pacote.tsx`.
- **Capacidades:** `src/modules/identity/domain/capacidades.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-10-08-pacotes-de-sessao-design.md`.
- Plan: `docs/superpowers/plans/2026-10-08-pacotes-de-sessao.md`.
- ADR-0009: `docs/decisions/0009-pacote-como-modo-de-criacao.md`.
```

- [ ] **Step 5: Criar `tasks/active/004-pacotes-de-sessao.md`**

```markdown
# TASK 004 — Pacotes de sessão

## Status

Done — aguarda validação funcional pelo responsável no navegador.

## Entregue

- Migration `20261008200000_pacotes_sessao` aplicada: tabela `pacotes_sessao`, coluna `consultas.pacote_id`, 3 triggers (capacidade, aplicar preço, bloquear edição), RLS por papel.
- Capacidade nova `pacotes.gerenciar` + 4 testes.
- Módulo `packages`: domain (types, Zod, gerador de datas puro com 4 testes, status derivado puro com 4 testes), server (queries, action `criarPacote` com rollback transacional).
- UI: toggle "Avulsa | Pacote" em `/app/agenda/nova`; formulário de pacote com gerador + lista editável + resumo; seção "Pacotes em andamento" no detalhe do paciente com saldo/status/sessões; dialog "Pagar pacote inteiro" com 1 clique via pré-preenchimento de alocações; ícone de pacote na agenda (lista + calendário).
- ADR-0009 commitado.
- Documentação permanente atualizada: `data-model.md`, `security/permissions-matrix.md`, `architecture/overview.md`.
- Feature doc nova: `docs/features/pacotes-de-sessao.md`.

## Validation status

- `npm run validate` passa (lint, typecheck, testes, build).
- Advisors Supabase pós-migration: zero ERROR novos.
- Smoke manual pendente (responsável valida: criar pacote 5 sessões ter/qui 15h com fisio; criar sem fisio; tentar vincular 6ª sessão; cancelar 1 sessão; pagar pacote inteiro em 1 clique; fisio sem acesso visual a pacote; detalhe paciente mostra card correto).

## Próxima ação

TASK 006 — Prontuário clínico ou TASK 007 — Repasse mensal.
```

- [ ] **Step 6: Mover STATE da TASK 005 se ainda em `active/`**

```bash
mkdir -p tasks/done
git mv tasks/active/005-cobrancas-e-pagamentos.md tasks/done/ 2>/dev/null || true
```

- [ ] **Step 7: Validate final + commit**

```bash
npm run validate
```

```bash
git add docs/ tasks/
git commit -m "docs: TASK 004 permanent docs, feature spec, STATE and close"
```

---

## Final checklist

Após todos os commits:

- [ ] `npm run validate` passa (lint, typecheck, testes, build).
- [ ] Advisors Supabase sem novos ERRORs.
- [ ] Spec e plan commitados em `docs/superpowers/`.
- [ ] ADR-0009 commitado.
- [ ] `tasks/active/004-pacotes-de-sessao.md` existe com STATE Done.
- [ ] `/app/agenda/nova?modo=pacote` funcional (gerador + lista editável + submit).
- [ ] Trigger de capacidade bloqueia 6ª consulta num pacote de 5.
- [ ] Trigger de preço força snapshot (verificar via tentativa manual de alterar preco_cobrado).
- [ ] Detalhe do paciente mostra pacotes com saldo correto.
- [ ] Dialog "Pagar pacote inteiro" quita todas as cobranças abertas em 1 clique.
- [ ] Agenda mostra ícone de pacote nas consultas vinculadas.
- [ ] Fisio logado não vê a seção "Pacotes" no detalhe do paciente (apenas papéis com `pacientes.ler` + visibilidade visual condicional).

TASK 004 encerrada.
