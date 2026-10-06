# Spec — TASK 002 — Agenda mínima da recepção

- **Status**: Draft — aguardando aprovação do responsável de produto.
- **Autor**: time de engenharia AF Fisio.
- **Data**: 2026-10-06.
- **Fluxos de produto cobertos**: CF-01 (consulta avulsa completa) e CF-04 (falta/cancelamento/remarcação). CF-02 fica parcial — atribuição manual sem filtro de turno (completa na TASK 003).

## 1. Resumo executivo

Esta TASK entrega a **primeira fatia operacional** do AF Fisio: a agenda diária da recepção com cadastros de apoio (pacientes, serviços, fisioterapeutas). O escopo é deliberadamente mínimo — nenhum conceito de turno/escala, nenhum conceito de pacote de sessões, nenhum fluxo financeiro (cobrança/pagamento). Esses virão nas TASKs 003, 004 e 005 respectivamente.

A entrega inclui:

- Quatro novas entidades no banco: `pacientes`, `servicos`, `fisioterapeutas`, `consultas`, com histórico `historico_mudancas_consulta`.
- Novas capacidades no mapa de autorização, declaradas como adição à matriz de permissões.
- Shell visual novo com sidebar escura + topbar sticky, inspirado em SimpliFin, usando Tailwind v4 + shadcn/ui.
- Rotas protegidas para cada entidade (CRUD) e para a agenda do dia como visão principal.
- Harness reforçado: idempotência de mutações, concorrência otimista, transações multi-passo via RPC, correlação de erro, auditoria write-only.

## 2. Decisões de produto confirmadas

Validadas na sessão de brainstorming com o responsável de produto:

- **Escopo**: agenda mínima — sem turnos, sem pacotes, sem pagamentos.
- **UI principal**: lista cronológica do dia.
- **Paciente obrigatório**: nome e telefone; demais campos opcionais, com aviso de que CPF é necessário para gerar relatório de reembolso.
- **Remarcar**: mesma consulta muda de data; histórico registra a mudança. Não cria nova consulta.
- **Fisioterapeuta**: pode existir sem usuário vinculado (`user_id` opcional).
- **Visão do fisio**: logado, vê somente suas próprias consultas.
- **Habilitação fisio ↔ serviço**: não existe no MVP; qualquer fisio pode qualquer serviço.
- **Agendamento no passado ou fora de horário comercial**: permitido, com badge visual, sem bloqueio.
- **Status operacionais**: cinco (removido `em_atendimento` e `remarcada`): `agendada`, `confirmada`, `concluida`, `cancelada`, `falta`.
- **Separação operacional ↔ financeira**: tabela `consultas` **não** carrega campos de pagamento. "Concluir consulta" é ato operacional puro. Pagamento vive em tabelas próprias na TASK 005.

## 3. Decisão arquitetural

**Abordagem A — server-first pragmática** (aprovada):

- Módulos TypeScript separados por entidade: `src/modules/patients/`, `src/modules/services/`, `src/modules/therapists/`, `src/modules/scheduling/`.
- Server Components + Server Actions, sem camada de cache cliente nesta TASK.
- Zod como fonte única de validação, importada tanto no cliente (via `react-hook-form` + `@hookform/resolvers`) quanto no servidor.
- Detecção de conflito garantida por `EXCLUDE` constraint com GiST sobre `tstzrange` no Postgres — a prova de falhas de aplicação ou race conditions.
- Transições de status via função pura em `domain/` enforçadas por Server Action e por CHECK/trigger no banco.
- RLS em todas as tabelas, com policies específicas por capacidade — nunca "authenticated" sozinho.

**Rejeitadas**: TanStack Query (overkill para o volume MVP), módulo único `scheduling` (viola o mapa de arquitetura e cria acoplamento invertido).

## 4. Stack de UI

Formalizada no ADR-0005 (a ser criado como parte desta TASK).

**Adições ao `package.json`:**

- `tailwindcss@4` + `@tailwindcss/postcss` + `postcss`
- `shadcn` (CLI; componentes copiados para `src/components/ui/`)
- `lucide-react`
- `react-hook-form` + `@hookform/resolvers`
- `sonner`
- `date-fns`
- `class-variance-authority`, `clsx`, `tailwind-merge`

**Linguagem visual herdada do SimpliFin (sem copiar código):**

- Shell com sidebar escura à esquerda (`#071b1d`, colapsável para 84px) e conteúdo claro à direita (`#f5f7f8`).
- Logo quadrado teal com iniciais em preto ("AF").
- Topbar sticky com título + descrição + ações contextuais.
- Cards brancos `rounded-2xl border-slate-200 shadow-sm`.
- Sheet (drawer lateral) para formulários de criação.
- Toasts bottom-center via sonner.
- Alertas amarelos para pendências do dia.
- Font Geist, cores em OKLCH, radius base `0.75rem`.
- Paleta adaptada ao domínio clínico: `--primary` em verde clínico (não teal financeiro).

**Migração das páginas atuais**: `/login`, `/app`, `/app/sem-permissao` migram para Tailwind + shadcn incrementalmente, conforme forem tocadas.

## 5. Papéis, capacidades e RLS

### Novas capacidades

Adicionadas ao mapa papel → capacidade em `src/modules/identity/domain/capacidades.ts`:

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| `pacientes.gerenciar` | ✅ | — | — | ✅ |
| `pacientes.ler` | ✅ | ✅ | ✅ | — |
| `servicos.gerenciar` | ✅ | — | — | ✅ |
| `servicos.ler` | ✅ | ✅ | ✅ | ✅ |
| `fisioterapeutas.gerenciar` | ✅ | — | — | ✅ |
| `fisioterapeutas.ler` | ✅ | ✅ | ✅ | ✅ |
| `consultas.gerenciar` | ✅ | — | — | — |
| `consultas.ler.todas` | ✅ | — | ✅ | — |
| `consultas.ler.proprias` | — | ✅ | — | — |
| `consultas.atualizar.status.proprias` | — | ✅ | — | — |

A matriz permanente em `docs/security/permissions-matrix.md` será atualizada como parte da implementação.

### Policies RLS

Cada tabela recebe policies específicas por capacidade. Nunca `authenticated` sozinho.

**`pacientes`**:
- SELECT: `pacientes.ler`.
- INSERT/UPDATE/DELETE: `pacientes.gerenciar`.

**`servicos`**:
- SELECT: `servicos.ler` (todos autenticados).
- INSERT/UPDATE/DELETE: `servicos.gerenciar`.

**`fisioterapeutas`**:
- SELECT: `fisioterapeutas.ler`.
- INSERT/UPDATE/DELETE: `fisioterapeutas.gerenciar`.

**`consultas`**:
- SELECT amplo (`consultas.ler.todas`): recepção e gestor.
- SELECT restrito (`consultas.ler.proprias`): fisio onde `fisioterapeuta_id` corresponde ao seu cadastro via `fisioterapeuta_do_usuario_atual()`.
- INSERT/UPDATE/DELETE amplo: `consultas.gerenciar` (recepção).
- UPDATE restrito a `status` + `concluida_em` + `cancelada_em`: `consultas.atualizar.status.proprias` (fisio, nas próprias).

**`historico_mudancas_consulta`**:
- SELECT: recepção e gestor.
- INSERT: **apenas via trigger** (nenhum role aplicacional faz INSERT direto).
- UPDATE, DELETE: **REVOGADO** para todos os roles aplicacionais, inclusive `service_role` da app. Append-only por desenho.

### Função helper nova

```sql
create or replace function public.fisioterapeuta_do_usuario_atual()
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from public.fisioterapeutas where user_id = (select auth.uid()) limit 1;
$$;
```

- `EXECUTE` concedido apenas a `authenticated`; revogado de `anon` e `PUBLIC`.
- Mesma categoria de risco documentado que `tem_papel()` em ADR-0003.

## 6. Modelo de dados

Todas as tabelas incluem campos de controle: `criado_em`, `criado_por`, `atualizado_em`, `atualizado_por`.

### 6.1 `pacientes`

| Campo | Tipo | Obrigatório | Observação |
| --- | --- | --- | --- |
| `id` | uuid | ✅ | PK, default `gen_random_uuid()` |
| `nome_completo` | text | ✅ | 1–200 chars |
| `telefone` | text | ✅ | formato livre; validação só impede vazio |
| `email` | text | — | formato de e-mail quando preenchido |
| `cpf` | text | — | 11 dígitos; dígitos verificadores validados; UNIQUE quando não nulo |
| `data_nascimento` | date | — | |
| `nome_responsavel` | text | — | |
| `telefone_responsavel` | text | — | |
| `endereco_logradouro` | text | — | |
| `endereco_numero` | text | — | |
| `endereco_complemento` | text | — | |
| `endereco_bairro` | text | — | |
| `endereco_cidade` | text | — | |
| `endereco_uf` | char(2) | — | |
| `endereco_cep` | text | — | |
| `observacoes` | text | — | campo livre |
| `ativo` | boolean | ✅ | default `true`; arquivamento em vez de delete |

**Constraints**:
- `UNIQUE INDEX pacientes_cpf_unico ON pacientes(cpf) WHERE cpf IS NOT NULL`.

### 6.2 `servicos`

| Campo | Tipo | Obrigatório |
| --- | --- | --- |
| `id` | uuid | ✅ |
| `nome` | text UNIQUE | ✅ |
| `descricao` | text | — |
| `duracao_minutos` | integer | ✅ |
| `preco` | NUMERIC(10,2) | ✅ |
| `ativo` | boolean | ✅ |

**Constraints**:
- `CHECK (duracao_minutos > 0 AND duracao_minutos <= 480)` — até 8 horas.
- `CHECK (preco >= 0)`.

### 6.3 `fisioterapeutas`

| Campo | Tipo | Obrigatório |
| --- | --- | --- |
| `id` | uuid | ✅ |
| `nome_completo` | text | ✅ |
| `registro_profissional` | text | — |
| `email` | text | — |
| `telefone` | text | — |
| `user_id` | uuid FK auth.users | — |
| `ativo` | boolean | ✅ |

**Constraints**:
- `UNIQUE INDEX fisioterapeutas_user_id_unico ON fisioterapeutas(user_id) WHERE user_id IS NOT NULL` — um usuário é no máximo um fisio.

### 6.4 `consultas`

| Campo | Tipo | Obrigatório |
| --- | --- | --- |
| `id` | uuid | ✅ |
| `paciente_id` | uuid FK pacientes | ✅ |
| `servico_id` | uuid FK servicos | ✅ |
| `fisioterapeuta_id` | uuid FK fisioterapeutas | — (pode ser atribuído depois) |
| `inicio_em` | timestamptz | ✅ |
| `fim_em` | timestamptz | ✅ |
| `status` | enum `status_consulta` | ✅ default `agendada` |
| `observacoes` | text | — |
| `preco_cobrado` | NUMERIC(10,2) | ✅ — snapshot do preço do serviço no momento do agendamento |
| `concluida_em` | timestamptz | — — preenchido pelo trigger quando status vira `concluida`; limpo em reversão |
| `cancelada_em` | timestamptz | — — preenchido pelo trigger quando status vira `cancelada`; limpo em reversão |

**Enum `status_consulta`**: `agendada`, `confirmada`, `concluida`, `cancelada`, `falta`.

**Constraints**:
- `CHECK (fim_em > inicio_em)`.
- `CHECK (status != 'concluida' OR fisioterapeuta_id IS NOT NULL)` — impossível concluir sem fisio.
- `EXCLUDE USING gist (fisioterapeuta_id WITH =, tstzrange(inicio_em, fim_em) WITH &&) WHERE (fisioterapeuta_id IS NOT NULL AND status NOT IN ('cancelada', 'falta'))` — sobreposição impossível para o mesmo fisio.
- Precisa extensão `btree_gist` para o `WITH =` em uuid.

### 6.5 `historico_mudancas_consulta`

| Campo | Tipo |
| --- | --- |
| `id` | uuid PK |
| `consulta_id` | uuid FK consultas |
| `tipo_mudanca` | enum `tipo_mudanca_consulta` |
| `status_anterior` | enum `status_consulta` nullable |
| `status_novo` | enum `status_consulta` nullable |
| `inicio_anterior` | timestamptz nullable |
| `inicio_novo` | timestamptz nullable |
| `fim_anterior` | timestamptz nullable |
| `fim_novo` | timestamptz nullable |
| `fisioterapeuta_anterior` | uuid nullable |
| `fisioterapeuta_novo` | uuid nullable |
| `motivo` | text nullable |
| `alterado_em` | timestamptz NOT NULL default `now()` |
| `alterado_por` | uuid FK auth.users nullable |

**Enum `tipo_mudanca_consulta`**: `criacao`, `status`, `remarcacao`, `atribuicao_fisio`.

Preenchido via **trigger** disparado por `AFTER INSERT OR UPDATE` em `consultas`.

### 6.6 Tabela de infraestrutura

**`idempotencia_mutacoes`** (nova, suporte a harness):

| Campo | Tipo |
| --- | --- |
| `chave` | uuid PK |
| `usuario_id` | uuid FK auth.users |
| `resultado` | jsonb |
| `criado_em` | timestamptz default now() |

TTL de 24h limpada por job (`pg_cron` ou cleanup lazy).

### 6.7 Diagrama simplificado

```
pacientes ──┐
            │
servicos ───┼──► consultas ──► historico_mudancas_consulta
            │       │
fisioterapeutas (opcional)
```

## 7. Transições de status, remarcar e atribuição

### 7.1 Mapa de transições

```
agendada  ─► confirmada ─► concluida
    │           │
    │           ├─► cancelada
    │           └─► falta
    │
    ├─► concluida   (sem passar por confirmada)
    ├─► cancelada
    └─► falta
```

### 7.2 Reversões permitidas

- `cancelada` → `agendada`.
- `falta` → `agendada`.
- `concluida` → `agendada` ou `confirmada`.

UI exige confirmação explícita com texto humano. Opcional: capturar motivo em campo livre.

### 7.3 Remarcar

- Permitido apenas em `agendada` ou `confirmada`.
- Muda `inicio_em` e `fim_em`; status permanece.
- Dispara nova verificação de conflito (EXCLUDE constraint).
- Trigger grava `tipo_mudanca = 'remarcacao'`.

### 7.4 Atribuir ou trocar fisio

- Permitido em qualquer status antes de `concluida`.
- Após `concluida`, exige reverter antes.
- Trigger grava `tipo_mudanca = 'atribuicao_fisio'` com fisio anterior e novo.
- Dispara verificação de conflito.

### 7.5 Edição de observações

- Permitida em qualquer status.
- **Não** dispara histórico (não é regra de negócio).

## 8. Fluxos de usuário e rotas

### 8.1 Rotas (todas sob `/app/*`, exigem capacidade)

**Agenda:**
- `/app/agenda` — lista cronológica do dia (default: hoje). Parâmetro `?data=YYYY-MM-DD`.
- `/app/agenda/nova` — formulário de nova consulta (ou drawer sobre a lista; decisão na implementação).
- `/app/agenda/[id]` — detalhe + ações + histórico.

**Pacientes:**
- `/app/pacientes` — lista + busca.
- `/app/pacientes/novo` — cadastro.
- `/app/pacientes/[id]` — detalhe + edição + histórico de consultas.

**Serviços:**
- `/app/servicos` — lista.
- `/app/servicos/novo` — cadastro.
- `/app/servicos/[id]` — detalhe + edição + arquivar/reativar.

**Fisioterapeutas:**
- `/app/fisioterapeutas` — lista.
- `/app/fisioterapeutas/novo` — cadastro.
- `/app/fisioterapeutas/[id]` — detalhe + edição + arquivar/reativar + vincular/desvincular usuário.

### 8.2 API JSON

- `GET /api/pacientes/busca?q=` — autocomplete. Casa `q` contra `nome_completo` (ILIKE), `cpf` (match exato normalizado sem pontuação) e `telefone` (match exato normalizado só com dígitos). Devolve até 20 resultados ordenados por relevância. Exige `pacientes.ler`.

Nenhuma outra rota de API é necessária; todas as mutações são Server Actions.

### 8.3 Navegação

Topbar da aplicação, segundo linguagem SimpliFin:

- Sidebar escura à esquerda com: **Agenda | Pacientes | Serviços | Fisioterapeutas**. Fisio vê só "Agenda". Gestor vê os quatro em leitura.
- Rodapé da sidebar com nome do usuário + papéis + "Sair".
- Topbar sticky mostra título da seção, descrição curta e ações contextuais.

### 8.4 Modais × páginas

- **Modais/drawers**: mudar status, remarcar, atribuir fisio, reverter status.
- **Páginas dedicadas**: cadastros (paciente, serviço, fisio), nova consulta, detalhes.

### 8.5 UX específicas

- Busca de paciente ao criar consulta: autocomplete por nome/CPF/telefone com botão "Cadastrar novo paciente" inline.
- Badge "data no passado" e "fora de horário comercial" aparecem na UI mas não bloqueiam.
- Ação destrutiva ("cancelar consulta", "arquivar paciente", "reverter conclusão") exige confirmação.
- Toast curto após cada ação de sucesso.

## 9. Validação, erros e auditoria

### 9.1 Validação

- Zod schema por entidade em `src/modules/<modulo>/domain/<entidade>-schema.ts`.
- Server Action valida sempre antes de qualquer escrita.
- Cliente valida via `react-hook-form` + `@hookform/resolvers/zod` usando o mesmo schema.
- **Regra de paridade** registrada no ADR: toda constraint Zod relevante tem contraparte no banco (CHECK, UNIQUE, EXCLUDE, NOT NULL).

### 9.2 Códigos de erro

| Código | HTTP | UI |
| --- | --- | --- |
| `nao_autenticado` | 401 | Redirect `/login` |
| `sem_permissao` | 403 | Toast + bloqueio |
| `validacao` | 400 | Erros inline no form |
| `conflito_agenda` | 409 | Toast humano com sugestão |
| `conflito_dado_unico` | 409 | Erro inline + sugestão |
| `conflito_atualizacao` | 409 | Toast "recarregue para ver versão mais nova" |
| `nao_encontrado` | 404 | Página 404 |
| `estado_invalido` | 422 | Toast explicativo |
| `erro_interno` | 500 | Toast neutro com código de correlação |

Mensagens sempre em PT-BR acessível, dizendo **o que fazer**. Stack trace nunca aparece ao usuário.

### 9.3 Auditoria

- `historico_mudancas_consulta`: trigger-based, append-only.
- `historico_mudancas_consulta` e `eventos_auditoria_acesso` com `REVOKE UPDATE, DELETE` para todos os roles aplicacionais.
- Metadados nunca contêm: senha, token, CPF completo, data de nascimento, conteúdo clínico, observações da consulta.
- Observações livres da consulta **não** entram no histórico.

### 9.4 Reforços de harness (adicionados nesta spec)

**(a) Idempotência de mutações**:
- Toda Server Action que escreve recebe `idempotency_key` (uuid gerado no render do form).
- Tabela `idempotencia_mutacoes` dedupe por chave + usuário.
- TTL 24h.

**(b) Concorrência otimista**:
- Toda tabela editável tem `atualizado_em timestamptz`.
- Form de edição carrega esse valor; Server Action faz `UPDATE ... WHERE id = ? AND atualizado_em = ?`.
- 0 linhas afetadas → 409 `conflito_atualizacao`.

**(c) Transações multi-passo**:
- Qualquer operação que escreve em 2+ tabelas chama RPC Postgres SECURITY DEFINER com checagem de capacidade no corpo.
- Exemplo: `criar_consulta_com_paciente_novo(dados_paciente jsonb, dados_consulta jsonb)`.

**(d) Correlação de erro**:
- Server Action gera `request_id` curto (8 chars).
- Log: `[req_id=abc-def] ...`.
- UI: "Erro ao salvar. Código: ABC-DEF."

**(e) Auditoria write-only**:
- Já detalhado em 9.3.

**(f) Paridade Zod ↔ banco**:
- Já detalhado em 9.1.

## 10. Testes e critérios de aceite

### 10.1 Camadas

**Unitários (vitest)**: mapa de capacidades, transições de status, Zod schemas (casos positivos e negativos por campo), cálculo de `fim_em`, verificação de conflito, formatação de dinheiro e data.

**Integração (vitest + Supabase)**: policies RLS por papel × tabela × operação, trigger de histórico, EXCLUDE de conflito, CHECK de conclusão sem fisio, idempotência, concorrência otimista, RPC transacional.

**E2E (Playwright, golden paths)**: CF-01 completo pela recepção, CF-04 (cancelar/falta/remarcar), fisio vê só suas, conflito bloqueado com mensagem.

**Segurança**: acesso sem sessão (401), papel errado (403), fisio tenta ler consulta de outro (403), papel vindo do cliente ignorado, PII não aparece em logs.

**Performance (benchmark informativo)**: abertura da agenda com 100 consultas < 500ms; autocomplete com 1000 pacientes < 200ms.

### 10.2 Critérios de aceite

1. Recepção faz login e vê sidebar com Agenda, Pacientes, Serviços, Fisioterapeutas.
2. Fisioterapeuta logado vê sidebar só com Agenda.
3. Gestor logado vê os quatro, em modo leitura.
4. Cadastro de paciente aceita só nome e telefone; demais campos opcionais.
5. CPF duplicado é rejeitado com mensagem clara.
6. Lista cronológica aparece em `/app/agenda` para hoje.
7. Navegação entre dias funciona (ontem, hoje, amanhã, data específica).
8. Nova consulta pode ser criada sem fisio e atribuída depois.
9. Conflito de fisio é bloqueado em tempo real e pelo banco.
10. Mudança de status gera entrada em `historico_mudancas_consulta`.
11. Remarcar mantém a mesma consulta e registra mudança.
12. Conclusão sem fisio é impedida pelo banco.
13. Reverter status terminal pede confirmação e grava histórico.
14. Fisio vê e marca status somente das próprias consultas; cross-fisio recebe 403.
15. Toast de sucesso aparece após cada ação. Toast de erro inclui código de correlação (`ABC-DEF`) que bate com o log do servidor.
16. Dupla submissão não cria duplicata.
17. `historico_mudancas_consulta` não aceita UPDATE/DELETE de nenhum role aplicacional.
18. `npm run validate` passa.
19. Advisors do Supabase não trazem novos WARNs.
20. `docs/domain-rules.md` atualizado (status simplificado, sem "em atendimento" nem "remarcada").

## 11. Documentação permanente a atualizar

- `docs/domain-rules.md` — remover "em atendimento" e "remarcada" dos status; adicionar nota sobre remarcar como mudança de data.
- `docs/security/permissions-matrix.md` — adicionar as novas capacidades e suas atribuições.
- `docs/data-model.md` — adicionar as entidades `pacientes`, `servicos`, `fisioterapeutas`, `consultas`, `historico_mudancas_consulta` com invariantes.
- `docs/architecture/overview.md` — mencionar módulos novos.
- `docs/features/agenda-minima.md` **novo** — spec permanente resumindo o que foi feito (pós-build).
- `docs/decisions/0005-stack-ui-tailwind-shadcn.md` **novo** — ADR da stack de UI.
- `docs/decisions/0006-harness-mutacoes-robustas.md` **novo** — ADR dos reforços (a) a (f) da seção 9.4.
- `tasks/active/002-agenda-minima.md` **novo** — STATE da TASK.

## 12. Pendências herdadas para outras TASKs

- **TASK 003 (escala)**: CF-02 completo com filtro de turno; CF-05 (repasse por turno) depende.
- **TASK 004 (pacotes)**: `SessionPackage`, `PackageSessionAllocation`, consumo automático na conclusão.
- **TASK 005 (financeiro)**: `cobrancas`, `pagamentos`, `alocacoes_pagamento`; view agregadora de status financeiro por consulta.
- **TASK 006 (prontuário)**: evoluções, autorização de vínculo paciente↔fisio (decisão pendente da matriz), auditoria de leitura.
- **TASK 009 (hardening)**: logger estruturado, rate limiting, CSP, backup testado, threat model — já registrado em `tasks/backlog/009-hardening-pre-producao.md`.

## 13. Decisões abertas que **não** bloqueiam esta TASK

Do `docs/domain-rules.md`, nenhuma destas afeta a agenda mínima:
1. Percentual sobre bruto vs. líquido (financeiro — TASK 005/007).
2. Combinação turno + percentual (contratos — TASK 003/007).
3. Alocação de pagamentos parciais (financeiro — TASK 005).
4. Campos clínicos obrigatórios (prontuário — TASK 006).
5. Formato final do relatório de reembolso (fiscal — TASK 008).

Da `docs/security/permissions-matrix.md`, nenhuma destas afeta esta TASK:
1. Quem cria/altera contratos de remuneração (gestor vs. recepção) — TASK 007.
2. Autorização de vínculo paciente↔fisio — TASK 006.
3. Papel do gestor em estornos — TASK 005.

## 14. Riscos conhecidos

- **Migração de UI** das páginas atuais (`/login`, `/app`) para Tailwind + shadcn tem risco de regressão visual. Mitigação: migração incremental, screenshot comparison manual.
- **Extensão `btree_gist`** necessária para o EXCLUDE constraint com uuid pode não estar instalada por default. Mitigação: `CREATE EXTENSION IF NOT EXISTS btree_gist` na primeira migration.
- **RLS de consultas para fisio** usa função SECURITY DEFINER (`fisioterapeuta_do_usuario_atual()`), que vai gerar WARN de advisor como `tem_papel()` gerou. Documentar e aceitar.
- **Timezone** fica implícito como `America/Sao_Paulo` nesta TASK; precisa confirmar antes de qualquer deploy. Hoje `timestamptz` armazena em UTC e UI formata com `date-fns-tz`.
- **Volume de histórico** cresce proporcional ao número de consultas × mudanças. Não vai ser problema por anos, mas pensar em partitioning por data quando chegar na TASK 009.

## 15. Referências

- `docs/product.md`, `docs/domain-rules.md`, `docs/critical-flows.md`, `docs/data-model.md`.
- `docs/architecture/overview.md`, `docs/security/permissions-matrix.md`, `docs/security/security-context.md`.
- `docs/decisions/0002-technical-stack.md`, `docs/decisions/0003-authorization-approach.md`, `docs/decisions/0004-ambiente-unico-producao.md`.
- `tasks/active/001-project-foundation.md`, `tasks/backlog/009-hardening-pre-producao.md`.
- Projeto de referência visual: `C:\Projects\simplifin` (não copiar código; apenas linguagem de UI).
