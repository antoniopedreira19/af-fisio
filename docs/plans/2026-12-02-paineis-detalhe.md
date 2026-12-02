# Painéis de Detalhe (paciente, fisio, serviço) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar `/app/pacientes/[id]`, `/app/fisioterapeutas/[id]` e `/app/servicos/[id]` em painéis em abas com KPIs, históricos e dados agregados, mantendo SSR e as permissões já existentes.

**Architecture:** Server components com abas controladas por `?tab=…` (cada `TabsTrigger` é um `<Link>`). Cada aba busca seus próprios dados sob demanda. Agregações de KPI ficam em funções puras (`src/modules/*/domain/*-stats.ts`) com testes unitários; queries em `src/modules/*/server/*-queries.ts` seguem o padrão existente de `createSupabaseServerClient`.

**Tech Stack:** Next.js (app router), TypeScript, Supabase (SSR client), shadcn/ui (`Tabs`, `Table`, `Card`, `Badge`), Tailwind v4, Vitest para testes unitários de funções puras.

**Spec:** `docs/specs/2026-12-02-paineis-detalhe-design.md`

## Global Constraints

- Server components por padrão. Tabs trocam via `<Link href="?tab=…">`, não via estado client.
- A aba vem de `searchParams.tab`; valor inválido → `"visao-geral"` (fallback silencioso).
- Queries novas usam `createSupabaseServerClient` de `@/lib/supabase/server`.
- Permissões continuam gerenciadas pela função `autorizar(...)` e `sessao.capacidades.has(...)`. As capacidades relevantes já existem no projeto: `cobrancas.ler`, `repasses.ler.proprios`, `repasses.ler.todos`, `turnos.ler.todos`, `turnos.ler.proprios`.
- Datas e janelas (mês corrente, últimos 90 dias) usam o fuso `America/Sao_Paulo` seguindo `src/lib/data-br.ts`.
- Mini-barras de tendência: 12 colunas verticais em CSS/Tailwind puro; nenhuma lib de gráficos.
- Mobile: KPIs em grid 2 col, tabs em row com `overflow-x-auto`.
- Padrão de nomenclatura PT-BR já em uso: funções de domínio e queries em português, componentes com prefixo descritivo (`AbaVisaoGeralPaciente`, `KpiCard`).

## Review Focus

- **Aba inválida na URL** (`?tab=lixo` ou faltando): página renderiza aba `visao-geral`, sem erro. (coberto por teste em Task 1).
- **Paciente/fisio/serviço sem histórico** (recém-criado, zero consultas): KPIs mostram `0` ou `—`, tabelas mostram empty state. (coberto por testes das funções de cálculo em Tasks 2, 4, 6).
- **Divisão por zero na taxa de comparecimento/conclusão** (nenhuma consulta no período): retorna `null` → UI mostra `—`. (teste em Task 2 e 6).
- **Usuário sem `cobrancas.ler` abrindo `?tab=financeiro` do paciente**: aba não aparece na navegação e, se chamada diretamente, cai em `visao-geral`. (teste de componente em Task 3 cobre a lista de abas filtrada; servidor não busca dados sem capability).
- **Fisio logado vendo página de outro fisio**: abas Repasses/Agenda mostram só o que a capability permite (`.proprios` vs `.todos`). (Task 5 filtra abas pelo mesmo princípio da Task 3).

---

### Task 1: Componentes compartilhados e abas via URL

Estabelece a infraestrutura usada pelas três páginas. Qualquer regressão aqui afeta tudo.

**Files:**
- Create: `src/components/ui/tabs.tsx` (shadcn `Tabs`)
- Create: `src/components/shell/tabs-url.tsx` (wrapper com `<Link>` por aba)
- Create: `src/components/shell/kpi-card.tsx`
- Create: `src/components/shell/mini-barras.tsx`
- Create: `src/lib/abas.ts` (parser tipado da aba na URL)
- Create: `tests/unit/abas.test.ts`

**Interfaces:**
- Produces: `parsearAba<T extends string>(valor: string | undefined, abas: readonly T[], fallback: T): T`
- Produces: `<TabsUrl abaAtiva="X" abas={[{ valor, rotulo, href }, …]} />` — renderiza `TabsList` com um `Link` por aba apontando para a mesma rota com `?tab=<valor>`.
- Produces: `<KpiCard rotulo="…" valor="…" legenda?="…" />` — card compacto com valor grande (tabular-nums), rótulo em `muted-foreground` e legenda opcional.
- Produces: `<MiniBarras valores={number[]} titulos={string[]} />` — 12 colunas verticais, altura proporcional ao maior valor; aria-label em cada barra.

- [ ] **Step 1: Teste falhante para `parsearAba`**

```ts
// tests/unit/abas.test.ts
import { describe, expect, it } from "vitest";
import { parsearAba } from "../../src/lib/abas";

const ABAS = ["visao-geral", "consultas", "financeiro"] as const;

describe("parsearAba", () => {
  it("retorna a aba quando o valor é válido", () => {
    expect(parsearAba("consultas", ABAS, "visao-geral")).toBe("consultas");
  });

  it("cai no fallback quando o valor é inválido", () => {
    expect(parsearAba("lixo", ABAS, "visao-geral")).toBe("visao-geral");
  });

  it("cai no fallback quando o valor é undefined", () => {
    expect(parsearAba(undefined, ABAS, "visao-geral")).toBe("visao-geral");
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `npx vitest run tests/unit/abas.test.ts`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implementar `parsearAba` em `src/lib/abas.ts`**

Assinatura da seção **Interfaces**. Uma linha: `return abas.includes(valor as T) ? (valor as T) : fallback;`.

- [ ] **Step 4: Rodar para ver passar**

Run: `npx vitest run tests/unit/abas.test.ts` → PASS.

- [ ] **Step 5: Adicionar componente shadcn Tabs**

Run: `npx shadcn@latest add tabs` (gera `src/components/ui/tabs.tsx`). Se o CLI pedir confirmação, aceite sobrescrever só esse arquivo.

- [ ] **Step 6: Implementar `TabsUrl` em `src/components/shell/tabs-url.tsx`**

Client component mínimo. Props: `abaAtiva: string`, `abas: { valor: string; rotulo: string; href: string }[]`. Renderiza `<Tabs value={abaAtiva}>` com `TabsList` e um `TabsTrigger asChild` envolvendo `<Link href={href}>` para cada aba. Nada de `onChange` — navegação pura.

- [ ] **Step 7: Implementar `KpiCard` em `src/components/shell/kpi-card.tsx`**

Server component. Estrutura: `<div>` com classes `rounded-xl border bg-card p-4`. Rótulo `text-xs text-muted-foreground uppercase tracking-wide`, valor `text-2xl font-semibold tabular-nums mt-1`, legenda `text-xs text-muted-foreground mt-1` (quando passada).

- [ ] **Step 8: Implementar `MiniBarras` em `src/components/shell/mini-barras.tsx`**

Server component. `<div>` flex row com 12 filhos `<div>`, cada um com `h-full w-full rounded-sm bg-primary/70` e altura calculada via style `height: ${(valor / max) * 100}%`. Container total `h-16`. Cada barra tem `title={titulos[i]}` + `aria-label`.

- [ ] **Step 9: Rodar lint e typecheck**

Run: `npm run lint && npm run typecheck` → ok.

- [ ] **Step 10: Commit**

```bash
git add src/components/ui/tabs.tsx src/components/shell/tabs-url.tsx src/components/shell/kpi-card.tsx src/components/shell/mini-barras.tsx src/lib/abas.ts tests/unit/abas.test.ts
git commit -m "feat(ui): componentes compartilhados para painéis em abas"
```

---

### Task 2: Agregações do paciente (KPIs e próxima consulta)

**Files:**
- Create: `src/modules/patients/domain/paciente-stats.ts`
- Create: `tests/unit/paciente-stats.test.ts`
- Create: `src/modules/patients/server/paciente-kpis.ts`

**Interfaces:**
- Consumes: `ConsultaExpandida` de `@/modules/scheduling/server/consulta-queries`, `CobrancaExpandida` de `@/modules/billing/server/cobranca-queries`, `Pagamento` de `@/modules/billing/server/pagamento-queries`.
- Produces: `calcularTaxaComparecimento(consultas: { status: string }[]): number | null` — `null` quando não há consultas em `concluida|falta|cancelada`.
- Produces: `proximaConsulta<T extends { inicio_em: string; status: string }>(consultas: T[], agora: Date): T | null` — primeira consulta futura cujo status não é `cancelada|falta|concluida`.
- Produces: `carregarKpisDoPaciente(paciente_id: string): Promise<{ total_pago: number; saldo_aberto: number; concluidas: number; taxa_comparecimento: number | null; proxima: { inicio_em: string; servico: string | null } | null }>`.

- [ ] **Step 1: Testes falhando para funções puras**

```ts
// tests/unit/paciente-stats.test.ts
import { describe, expect, it } from "vitest";
import {
  calcularTaxaComparecimento,
  proximaConsulta,
} from "../../src/modules/patients/domain/paciente-stats";

describe("calcularTaxaComparecimento", () => {
  it("retorna null quando não há consultas computáveis", () => {
    expect(calcularTaxaComparecimento([])).toBeNull();
    expect(
      calcularTaxaComparecimento([{ status: "agendada" }, { status: "confirmada" }]),
    ).toBeNull();
  });

  it("calcula 1 realizada em 4 computáveis = 0.25", () => {
    const amostra = [
      { status: "concluida" },
      { status: "falta" },
      { status: "falta" },
      { status: "cancelada" },
    ];
    expect(calcularTaxaComparecimento(amostra)).toBeCloseTo(0.25);
  });
});

describe("proximaConsulta", () => {
  const agora = new Date("2026-12-02T10:00:00-03:00");
  it("retorna a primeira consulta futura ativa", () => {
    const amostra = [
      { inicio_em: "2026-12-01T10:00:00-03:00", status: "concluida" },
      { inicio_em: "2026-12-05T10:00:00-03:00", status: "cancelada" },
      { inicio_em: "2026-12-08T10:00:00-03:00", status: "agendada" },
      { inicio_em: "2026-12-10T10:00:00-03:00", status: "agendada" },
    ];
    expect(proximaConsulta(amostra, agora)?.inicio_em).toBe(
      "2026-12-08T10:00:00-03:00",
    );
  });

  it("retorna null quando não há futuras ativas", () => {
    expect(proximaConsulta([], agora)).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `npx vitest run tests/unit/paciente-stats.test.ts` → FAIL.

- [ ] **Step 3: Implementar `calcularTaxaComparecimento` e `proximaConsulta` em `src/modules/patients/domain/paciente-stats.ts`**

Taxa: filtre `status in ("concluida","falta","cancelada")`; se vazio → `null`; senão `concluida.length / filtrado.length`. Próxima: ordena por `inicio_em` asc, retorna o primeiro com `new Date(inicio_em) > agora` e status fora de `cancelada|falta|concluida`.

- [ ] **Step 4: Rodar testes puros**

Run: `npx vitest run tests/unit/paciente-stats.test.ts` → PASS.

- [ ] **Step 5: Implementar `carregarKpisDoPaciente` em `src/modules/patients/server/paciente-kpis.ts`**

Server-only. Chama em paralelo (`Promise.all`): soma `pagamentos.valor_total` do paciente onde `status='quitado'`; soma de `saldo_devedor` via `vw_cobrancas` (status in `aberta|parcial`) — reaproveitar `listarCobrancasDoPaciente`; contar consultas com `status='concluida'`; carregar últimas 180 dias de consultas para taxa (reaproveitar `listarConsultasDoPaciente(paciente_id, 200)`) e chamar `calcularTaxaComparecimento`. `proxima` pelo mesmo array → reduzir para `{ inicio_em, servico: c.servico?.nome ?? null }`.

- [ ] **Step 6: Typecheck + testes**

Run: `npm run typecheck && npx vitest run tests/unit/paciente-stats.test.ts` → ok.

- [ ] **Step 7: Commit**

```bash
git add src/modules/patients/domain/paciente-stats.ts src/modules/patients/server/paciente-kpis.ts tests/unit/paciente-stats.test.ts
git commit -m "feat(patients): KPIs e próxima consulta para o painel"
```

---

### Task 3: Painel do paciente em abas

**Files:**
- Modify: `src/app/app/pacientes/[id]/page.tsx` (reorganiza)
- Create: `src/app/app/pacientes/[id]/aba-visao-geral.tsx`
- Create: `src/app/app/pacientes/[id]/aba-consultas.tsx`
- Create: `src/app/app/pacientes/[id]/aba-financeiro.tsx`

**Interfaces:**
- Consumes: `parsearAba`, `TabsUrl`, `KpiCard` (Task 1); `carregarKpisDoPaciente` (Task 2); queries e seções existentes (`SeccaoFinanceiro`, `SeccaoPacotes`, `listarConsultasDoPaciente`).
- Produces: nada reusado por outras tasks.

- [ ] **Step 1: Definir união `ABAS_PACIENTE` em `page.tsx`**

```ts
const ABAS_PACIENTE = ["visao-geral", "consultas", "financeiro"] as const;
type AbaPaciente = (typeof ABAS_PACIENTE)[number];
```

- [ ] **Step 2: Em `page.tsx`, aceitar `searchParams` e derivar `aba`**

Assinatura da page ganha `searchParams: Promise<{ tab?: string }>`. Após `await searchParams`, `const aba = parsearAba(tab, ABAS_PACIENTE, "visao-geral");`.

- [ ] **Step 3: Montar lista dinâmica de abas conforme capacidades**

Monta `abas = [{ valor: "visao-geral", rotulo: "Visão geral", href: … }, { valor: "consultas", … }]`; adiciona `financeiro` só quando `podeVerFinanceiro`. Se `aba === "financeiro"` e usuário perdeu a capability → fallback para `"visao-geral"` (chamar `parsearAba` passando apenas as abas permitidas).

- [ ] **Step 4: Renderizar `TabsUrl` no header do main**

Logo abaixo do `Topbar`, antes do conteúdo. `href` de cada aba é `/app/pacientes/${id}?tab=${valor}` (omitir `tab` para `visao-geral`).

- [ ] **Step 5: Implementar `AbaVisaoGeralPaciente` em `aba-visao-geral.tsx`**

Server component. Props: `paciente`, `kpis`, `fisioDono: { id: string; nome_completo: string } | null`, `proxima`. Layout: grid 4 col (2 col mobile) com 4 `KpiCard` (Total pago, Saldo em aberto, Consultas realizadas, Taxa de comparecimento — `—` quando `null`). Em seguida grid 2 col: card Dados pessoais, card Endereço (movidos do atual page.tsx). Depois card Observações (quando tem). Card "Fisio responsável" quando `fisioDono` existe. Card "Próxima consulta" quando `proxima` existe.

- [ ] **Step 6: Implementar `AbaConsultas` em `aba-consultas.tsx`**

Server component. Props: `consultas: ConsultaExpandida[]`. Recebe o mesmo array já carregado; renderiza tabela `Table` (shadcn) com colunas Nome do serviço · Data/hora · Fisio · Valor · Status (badge). Empty state quando vazio. Clique na linha → `router.push(/app/agenda/${c.id})` (client wrapper igual ao de pacientes list — extrai mini client no mesmo arquivo).

- [ ] **Step 7: Implementar `AbaFinanceiro` em `aba-financeiro.tsx`**

Server component. Props: `cobrancas`, `pagamentos`, `creditos`, `pacotes`, `pacienteId`, `podePagar`. Reaproveita `SeccaoFinanceiro` e `SeccaoPacotes` existentes empilhados.

- [ ] **Step 8: Carregar dados sob demanda em `page.tsx`**

Antes do return: `const consultas = await listarConsultasDoPaciente(id, 500);` continua; `const kpis = aba === "visao-geral" ? await carregarKpisDoPaciente(id) : null;`; dados financeiros só quando `aba === "financeiro"` e `podeVerFinanceiro`. Buscar fisio dono via `buscarFisioterapeutaPorId(paciente.fisioterapeuta_dono_id)` quando não nulo e `aba === "visao-geral"`.

- [ ] **Step 9: Renderizar aba ativa com `aba === "X" ? <AbaX … /> : null`**

Também remove os cards/seções atuais do corpo que foram absorvidos.

- [ ] **Step 10: Testar no navegador**

Run: `npm run dev`. Visitar `/app/pacientes/<id>`, trocar entre abas via clique, via `?tab=consultas` direto, via `?tab=lixo` (cai em visão geral). Com um usuário sem `cobrancas.ler`, aba "Financeiro" não deve aparecer.

- [ ] **Step 11: Lint + typecheck + testes**

Run: `npm run lint && npm run typecheck && npx vitest run` → ok.

- [ ] **Step 12: Commit**

```bash
git add src/app/app/pacientes/[id]
git commit -m "feat(patients): painel de detalhe em abas com KPIs"
```

---

### Task 4: Agregações e novas queries do fisioterapeuta

**Files:**
- Create: `src/modules/therapists/domain/fisio-stats.ts`
- Create: `tests/unit/fisio-stats.test.ts`
- Create: `src/modules/therapists/server/fisioterapeuta-kpis.ts`
- Modify: `src/modules/therapists/server/fisioterapeuta-queries.ts` (adiciona listagens novas)

**Interfaces:**
- Produces (domain):
  - `calcularTaxaComparecimento(consultas)` já existe em Task 2 — **reaproveitar via import de `patients/domain/paciente-stats`** (é genérica).
  - `turnosNoMes(turnos: { data: string }[], anoMes: { ano: number; mes: number }): number` — conta turnos cuja `data` cai no mês referenciado em fuso BR.
- Produces (server):
  - `carregarKpisDoFisio({ fisio_id, agora }): Promise<{ consultas_mes: number; taxa_90d: number | null; a_receber: number | null; turnos_mes: number }>`. `a_receber` é `null` quando quem chama não tem a capability.
  - `listarProximasConsultasDoFisio(fisio_id: string, limite?: number): Promise<ConsultaExpandida[]>`
  - `listarTurnosDoFisioEntre(fisio_id: string, de: string, ate: string): Promise<Turno[]>`
  - `listarPacientesDonos(fisio_id: string): Promise<Array<{ paciente: Paciente; consultas_count: number; ultima_em: string | null }>>`
  - `listarHistoricoConfiguracoesRepasse(): Promise<ConfiguracaoRepasse[]>`

- [ ] **Step 1: Teste falhando para `turnosNoMes`**

```ts
import { describe, expect, it } from "vitest";
import { turnosNoMes } from "../../src/modules/therapists/domain/fisio-stats";

describe("turnosNoMes", () => {
  it("conta apenas turnos do mês/ano informado", () => {
    const amostra = [
      { data: "2026-11-30" },
      { data: "2026-12-01" },
      { data: "2026-12-15" },
      { data: "2026-12-31" },
      { data: "2027-01-01" },
    ];
    expect(turnosNoMes(amostra, { ano: 2026, mes: 12 })).toBe(3);
  });

  it("vazio retorna 0", () => {
    expect(turnosNoMes([], { ano: 2026, mes: 12 })).toBe(0);
  });
});
```

- [ ] **Step 2: Rodar FAIL**

Run: `npx vitest run tests/unit/fisio-stats.test.ts` → FAIL.

- [ ] **Step 3: Implementar `turnosNoMes` em `src/modules/therapists/domain/fisio-stats.ts`**

Loop simples: filtrar por `data.startsWith(\`\${ano}-\${String(mes).padStart(2,"0")}\`)`.

- [ ] **Step 4: Rodar PASS**

Run: `npx vitest run tests/unit/fisio-stats.test.ts` → PASS.

- [ ] **Step 5: Implementar queries de listagem em `fisioterapeuta-queries.ts`**

Adicionar ao arquivo existente: `listarProximasConsultasDoFisio` (filtra `fisioterapeuta_id`, `inicio_em >= now()`, status not in `cancelada|falta|concluida`, order asc, select expandido reaproveitando o shape do `consulta-queries` — importar `CONSULTA_EXPANDIDA_SELECT` exportando-o lá); `listarTurnosDoFisioEntre` (join de `turnos_escala`, filtra por `fisio_id` + range `data`); `listarPacientesDonos` (query em `pacientes` com `fisioterapeuta_dono_id=fisio_id`; em seguida um `count` por paciente em `consultas` para `consultas_count` e `max(inicio_em)` para `ultima_em` — uma única query com `group by` via `.rpc` ou duas queries + merge em JS; preferir JS porque hoje o projeto não cria RPCs para isso); `listarHistoricoConfiguracoesRepasse` ordena por `vigente_desde desc`.

- [ ] **Step 6: Implementar `carregarKpisDoFisio` em `fisioterapeuta-kpis.ts`**

Deriva `{ ano, mes }` de `agora` em fuso BR. Em paralelo: `consultas_mes` = contagem de `consultas` com `fisioterapeuta_id`, `status='concluida'`, `concluida_em` no mês; `taxa_90d` = consultas últimos 90 dias (reaproveitar `calcularTaxaComparecimento` passando `status`); `a_receber` = soma de `linhas.repasse_dono` do fechamento do mês corrente via `listarFechamentoDoMes` quando a capability permitir, senão `null`; `turnos_mes` via `listarTurnosDoFisioEntre` + `turnosNoMes`.

- [ ] **Step 7: Lint + typecheck + testes**

Run: `npm run lint && npm run typecheck && npx vitest run` → ok.

- [ ] **Step 8: Commit**

```bash
git add src/modules/therapists tests/unit/fisio-stats.test.ts
git commit -m "feat(therapists): agregações e queries para o painel do fisio"
```

---

### Task 5: Painel do fisioterapeuta em abas

**Files:**
- Modify: `src/app/app/fisioterapeutas/[id]/page.tsx`
- Create: `src/app/app/fisioterapeutas/[id]/aba-visao-geral.tsx`
- Create: `src/app/app/fisioterapeutas/[id]/aba-agenda.tsx`
- Create: `src/app/app/fisioterapeutas/[id]/aba-pacientes.tsx`
- Create: `src/app/app/fisioterapeutas/[id]/aba-repasses.tsx`

**Interfaces:**
- Consumes: Task 1 (`TabsUrl`, `KpiCard`, `parsearAba`), Task 4 (KPIs e queries), `listarFechamentoDoMes` existente.
- Produces: nada.

- [ ] **Step 1: Definir união `ABAS_FISIO` e derivar `aba` dos `searchParams`**

```ts
const ABAS_FISIO = ["visao-geral", "agenda", "pacientes", "repasses"] as const;
```
Lista de abas filtrada por capacidade: `repasses` só quando tem `repasses.ler.todos` ou o fisio é o próprio (comparar `fisio.user_id === sessao.usuarioId` e capability `.proprios`); `agenda` sempre visível. Fallback via `parsearAba` passando abas permitidas.

- [ ] **Step 2: Carregar dados sob demanda**

`aba === "visao-geral"`: `carregarKpisDoFisio`; `aba === "agenda"`: `listarProximasConsultasDoFisio(id, 30)` + `listarTurnosDoFisioEntre(id, hoje, hoje+28d)`; `aba === "pacientes"`: `listarPacientesDonos`; `aba === "repasses"`: fechamentos dos últimos 6 meses (loop sobre `listarFechamentoDoMes` para `[mes-5..mes]`) + `listarHistoricoConfiguracoesRepasse`.

- [ ] **Step 3: Renderizar `TabsUrl`**

Igual à Task 3 Step 4.

- [ ] **Step 4: Implementar `AbaVisaoGeralFisio`**

Props: `fisio`, `kpis`, `totalPacientesDonos: number`. Layout: 4 `KpiCard` (Consultas no mês, Comparecimento (90d) com `%`, A receber em `formatarMoeda` ou `—`, Turnos no mês). Card Dados: registro, email, telefone, login. Card Repasse vigente: `% consulta` + `R$ valor_turno`. Card "Pacientes sob sua responsabilidade" com `totalPacientesDonos` e link para `?tab=pacientes`.

- [ ] **Step 5: Implementar `AbaAgenda`**

Props: `proximasConsultas`, `turnos`. Dois blocos: `Table` de próximas consultas (data/hora, paciente, serviço, status); `Table` de turnos escalados próximos (data, turno manhã/tarde). Empty states.

- [ ] **Step 6: Implementar `AbaPacientes`**

Props: `pacientesDonos: Array<{ paciente; consultas_count; ultima_em }>`. `Table` com colunas Nome, nº consultas, última consulta (`formatarDataCurta` ou `—`). Linha clicável → `/app/pacientes/${paciente.id}`.

- [ ] **Step 7: Implementar `AbaRepasses`**

Props: `fechamentosRecentes: Array<{ mes: number; ano: number; total: number; pagos: number }>`, `configuracoes: ConfiguracaoRepasse[]`. `Table` 1: fechamentos (mês, total repasse dono, % pago). `Table` 2: histórico de configurações (vigente desde, imposto %, taxa cartão %, valor turno default).

- [ ] **Step 8: Testar manualmente**

Run: `npm run dev`. Login como gestor: todas as abas aparecem. Login como fisio (usando seu `user_id`): abrir sua própria página → aba "Repasses" aparece; abrir outro fisio → "Repasses" some. URL `?tab=repasses` direto sem capability cai em visão geral.

- [ ] **Step 9: Lint + typecheck + testes**

Run: `npm run lint && npm run typecheck && npx vitest run` → ok.

- [ ] **Step 10: Commit**

```bash
git add src/app/app/fisioterapeutas/[id]
git commit -m "feat(therapists): painel de detalhe em abas com KPIs"
```

---

### Task 6: Agregações e queries do serviço

**Files:**
- Create: `src/modules/services/domain/servico-stats.ts`
- Create: `tests/unit/servico-stats.test.ts`
- Create: `src/modules/services/server/servico-kpis.ts`
- Modify: `src/modules/services/server/servico-queries.ts` (adiciona listagens)

**Interfaces:**
- Produces (domain):
  - `tendenciaMensal(consultas: { concluida_em: string | null; status: string }[], agora: Date, meses?: number): number[]` — array do tamanho `meses` (default 12), ordenado do mais antigo ao mais recente, contando consultas concluídas por mês em fuso BR.
  - `taxaDeConclusao(consultas: { status: string }[]): number | null` — mesma semântica da comparecimento (reaproveitar? expor como alias é mais honesto que importar cross-módulo — exportar função dedicada aqui).
  - `ticketMedio(consultas: { preco_cobrado: number; status: string }[]): number | null` — média de `preco_cobrado` das `concluida`; `null` quando nenhuma.
- Produces (server):
  - `carregarKpisDoServico({ servico_id, agora }): Promise<{ consultas_mes: number; receita_mes: number; ticket_medio: number | null; taxa_conclusao: number | null; tendencia: number[] }>`
  - `listarConsultasDoServico(servico_id: string, limite?: number): Promise<ConsultaExpandida[]>`
  - `listarPacotesDoServico(servico_id: string): Promise<Array<Pacote & { sessoes_usadas: number }>>`

- [ ] **Step 1: Testes falhando**

```ts
import { describe, expect, it } from "vitest";
import {
  tendenciaMensal,
  taxaDeConclusao,
  ticketMedio,
} from "../../src/modules/services/domain/servico-stats";

describe("tendenciaMensal", () => {
  it("retorna 12 buckets ordenados do mais antigo ao mais recente", () => {
    const agora = new Date("2026-12-15T10:00:00-03:00");
    const amostra = [
      { concluida_em: "2026-12-10T10:00:00-03:00", status: "concluida" },
      { concluida_em: "2026-12-11T10:00:00-03:00", status: "concluida" },
      { concluida_em: "2026-11-02T10:00:00-03:00", status: "concluida" },
      { concluida_em: "2025-12-31T10:00:00-03:00", status: "concluida" },
      { concluida_em: null, status: "agendada" },
    ];
    const buckets = tendenciaMensal(amostra, agora);
    expect(buckets).toHaveLength(12);
    expect(buckets[11]).toBe(2); // dez/2026
    expect(buckets[10]).toBe(1); // nov/2026
    expect(buckets[0]).toBe(0);  // jan/2026
  });
});

describe("taxaDeConclusao", () => {
  it("retorna null sem computáveis", () => {
    expect(taxaDeConclusao([{ status: "agendada" }])).toBeNull();
  });
  it("conta como taxa de comparecimento", () => {
    expect(
      taxaDeConclusao([
        { status: "concluida" },
        { status: "concluida" },
        { status: "falta" },
        { status: "cancelada" },
      ]),
    ).toBeCloseTo(0.5);
  });
});

describe("ticketMedio", () => {
  it("retorna null sem concluídas", () => {
    expect(ticketMedio([])).toBeNull();
    expect(ticketMedio([{ preco_cobrado: 100, status: "falta" }])).toBeNull();
  });
  it("faz média apenas de concluídas", () => {
    expect(
      ticketMedio([
        { preco_cobrado: 100, status: "concluida" },
        { preco_cobrado: 200, status: "concluida" },
        { preco_cobrado: 999, status: "falta" },
      ]),
    ).toBe(150);
  });
});
```

- [ ] **Step 2: FAIL**

Run: `npx vitest run tests/unit/servico-stats.test.ts` → FAIL.

- [ ] **Step 3: Implementar funções puras**

`tendenciaMensal`: construir array vazio[12]=0; iterar amostras concluídas; calcular `delta = (agoraYM - itemYM)` em meses; se `0 <= delta < 12` incrementa `buckets[11 - delta]`. Para extrair ano-mês em fuso BR usar `toZonedTime(data, "America/Sao_Paulo")` e `getMonth`/`getFullYear`. `taxaDeConclusao`: mesma lógica do paciente stats; implementação própria. `ticketMedio`: filtra concluídas; se vazio null; senão soma/length.

- [ ] **Step 4: PASS**

Run: `npx vitest run tests/unit/servico-stats.test.ts` → PASS.

- [ ] **Step 5: Implementar queries em `servico-queries.ts`**

Adicionar: `listarConsultasDoServico` (select expandido, order inicio_em desc, limite default 500); `listarPacotesDoServico` (todos pacotes do serviço + computar `sessoes_usadas` contando consultas vinculadas ao pacote onde `status in (concluida, agendada, confirmada)`). Para `sessoes_usadas`, uma query em `consultas` com `pacote_id in (lista)` e agrupar em JS.

- [ ] **Step 6: Implementar `carregarKpisDoServico` em `servico-kpis.ts`**

Buscar últimas 400 consultas do serviço (mesma lista usada pela aba Consultas; passar como parâmetro para evitar duplicidade quando a aba já foi carregada — ver Task 7). `consultas_mes` = filtradas `status=concluida` + `concluida_em` no mês. `receita_mes` = soma `preco_cobrado` dessas. `ticket_medio` via helper. `taxa_conclusao` via helper sobre últimos 90 dias. `tendencia` via `tendenciaMensal`.

- [ ] **Step 7: Lint + typecheck + testes**

Run: `npm run lint && npm run typecheck && npx vitest run` → ok.

- [ ] **Step 8: Commit**

```bash
git add src/modules/services tests/unit/servico-stats.test.ts
git commit -m "feat(services): agregações e queries para o painel do serviço"
```

---

### Task 7: Painel do serviço em abas

**Files:**
- Modify: `src/app/app/servicos/[id]/page.tsx`
- Create: `src/app/app/servicos/[id]/aba-visao-geral.tsx`
- Create: `src/app/app/servicos/[id]/aba-consultas.tsx`
- Create: `src/app/app/servicos/[id]/aba-pacotes.tsx`

**Interfaces:**
- Consumes: Task 1, Task 6.
- Produces: nada.

- [ ] **Step 1: União `ABAS_SERVICO` e `parsearAba`**

```ts
const ABAS_SERVICO = ["visao-geral", "consultas", "pacotes"] as const;
```

- [ ] **Step 2: Carregar sob demanda**

`aba === "visao-geral"`: `listarConsultasDoServico(id, 400)` + `carregarKpisDoServico({ servico_id: id, agora, consultas })`. `aba === "consultas"`: `listarConsultasDoServico(id, 500)`. `aba === "pacotes"`: `listarPacotesDoServico(id)`.

- [ ] **Step 3: Renderizar `TabsUrl`**

Igual à Task 3.

- [ ] **Step 4: Implementar `AbaVisaoGeralServico`**

Props: `servico`, `kpis`. Layout: 4 `KpiCard` (Consultas no mês, Receita no mês com `formatarMoeda`, Ticket médio com `formatarMoeda` ou `—`, Taxa de conclusão em `%`). Card Dados: duração, preço, descrição. Card Tendência (12 meses) com `MiniBarras valores={kpis.tendencia} titulos={rotulosMeses12(agora)}`. Os rótulos de mês vêm de uma função utilitária local `rotulosMeses12(agora): string[]` (ex.: `"jan/26"`), inline no componente — simples o suficiente para não virar módulo.

- [ ] **Step 5: Implementar `AbaConsultas`**

Props: `consultas`. `Table` com colunas Data/hora, Paciente, Fisio, Valor, Status; linha clicável para `/app/agenda/${c.id}`.

- [ ] **Step 6: Implementar `AbaPacotes`**

Props: `pacotes`. `Table` com colunas Paciente, Sessões (usadas/total), Preço/sessão, Criado em; linha clicável para `/app/pacientes/${p.paciente_id}?tab=financeiro`.

- [ ] **Step 7: Testar manualmente**

Run: `npm run dev`. Visitar serviço existente com consultas; mini-barras devem refletir `tendencia`. Testar deep-link `?tab=pacotes`.

- [ ] **Step 8: Validar tudo**

Run: `npm run validate` → precisa passar (lint, typecheck, test, build).

- [ ] **Step 9: Commit**

```bash
git add src/app/app/servicos/[id]
git commit -m "feat(services): painel de detalhe em abas com KPIs"
```

---
