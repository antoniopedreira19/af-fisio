# Spec — TASK 003 — Escala + calendário visual + modalidade de repasse

- **Status**: Draft — aguardando aprovação do responsável de produto.
- **Autor**: time de engenharia AF Fisio.
- **Data**: 2026-10-07.
- **Fluxos de produto cobertos**: CF-02 completo (atribuição guiada por escala) e base para CF-05 (repasse por turno — cálculo em TASK 007).

## 1. Resumo executivo

Esta TASK introduz **três mudanças integradas**:

1. **Escala**: a secretaria planeja a semana atribuindo fisios aos turnos manhã/tarde/noite. Tela nova em `/app/escala`.
2. **Agenda em formato calendário**: a tela `/app/agenda` passa de lista cronológica para calendário visual tipo Google Calendar, com cada consulta como bloco colorido posicionado no horário exato. Toggle "lista / calendário" mantém a visualização em lista como alternativa.
3. **Modalidade de repasse por consulta**: cada consulta carrega `modalidade_repasse` (`turno` ou `percentual`), decidindo como o fisio é remunerado por aquela consulta específica. Default inteligente a partir da escala. Snapshots de valor congelam preços no momento da atribuição.

A TASK 003 não implementa o cálculo de repasses — isso é TASK 007. Mas deixa toda a infraestrutura pronta: tabelas, snapshots, fluxos.

## 2. Decisões de produto confirmadas

Validadas na sessão de brainstorming:

- **Turnos como enum fixo**: `manha` (05h–12h), `tarde` (13h–17h), `noite` (18h–23h). Sem sobreposição por desenho.
- **Modelo de escala**: tabela `turnos_escala` com um registro por fisio+data+turno. UNIQUE no trio impede duplicatas.
- **Botão "copiar semana anterior"**: RPC Postgres duplica turnos da semana anterior pra semana destino em uma transação.
- **Sem tabela de presença**: status da consulta (`concluida`, `falta`, `cancelada`) cobre o operacional. Turno escalado = turno pago, independente de quantas consultas aconteceram ou se foi vazio.
- **Visão do fisioterapeuta logado**: vê sua própria escala em modo leitura.
- **Filtro na atribuição de fisio**: mostra todos os fisios, destaca visualmente quem está escalado no turno. Permite atribuir fora do turno, mas o default guia a decisão correta.
- **Compensação híbrida por consulta**: fisio tem valores de referência (`valor_turno`, `percentual_consulta`); cada consulta carrega `modalidade_repasse` (`turno` ou `percentual`) decidindo como ela paga.
- **Default inteligente**: ao atribuir fisio escalado no turno que cobre o horário da consulta → modalidade `turno`. Fora do turno → modalidade `percentual`. Secretaria pode trocar.
- **Validação**: modalidade `turno` requer turno escalado existente para aquele fisio naquele turno-dia. Se não houver, o sistema recusa com mensagem explícita.
- **Snapshot congela preços**: ao criar o turno, grava o `valor_turno` do fisio naquele momento. Ao atribuir consulta com modalidade `percentual`, grava o `percentual_consulta` do fisio naquele momento. Mudanças futuras no cadastro do fisio não afetam turnos/consultas antigas.
- **Agenda-calendário substitui a lista**: tela principal passa a ser calendário visual. Toggle "lista / calendário" no topo preserva o modo lista pra quem preferir.

## 3. Papéis, capacidades e RLS

### Novas capacidades

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| `turnos.gerenciar` | ✅ | — | — | ✅ |
| `turnos.ler.todos` | ✅ | — | ✅ | ✅ |
| `turnos.ler.proprios` | — | ✅ | — | — |

Capacidades existentes (`consultas.gerenciar`, `consultas.ler.*`) permanecem inalteradas. `admin_tecnico` continua com acesso total.

### Policies RLS para `turnos_escala`

- `SELECT amplo`: `tem_papel('recepcao') OR tem_papel('gestor') OR tem_papel('admin_tecnico')`.
- `SELECT próprio`: `tem_papel('fisioterapeuta') AND fisioterapeuta_id = fisioterapeuta_do_usuario_atual()`.
- `INSERT`, `UPDATE`, `DELETE`: `tem_papel('recepcao') OR tem_papel('admin_tecnico')`.

### Função helper nova no banco

```sql
create function public.turno_do_horario(h timestamptz) returns public.turno
```

Recebe um timestamp e retorna qual turno (`manha` | `tarde` | `noite` | NULL) cobre aquela hora. `STABLE`, `SECURITY DEFINER` com `search_path` travado. Usada pelo default inteligente de modalidade.

## 4. Modelo de dados

### 4.1 Enum novo

```sql
create type public.turno as enum ('manha', 'tarde', 'noite');
```

### 4.2 Tabela nova `turnos_escala`

| Campo | Tipo | Obrigatório | Observação |
| --- | --- | --- | --- |
| `id` | uuid | ✅ | PK, default `gen_random_uuid()` |
| `fisioterapeuta_id` | uuid | ✅ | FK `fisioterapeutas` ON DELETE RESTRICT |
| `data` | date | ✅ | Dia do turno |
| `turno` | enum `turno` | ✅ | `manha` / `tarde` / `noite` |
| `valor_turno_snapshot` | NUMERIC(10,2) | ✅ | Snapshot do `valor_turno` do fisio no momento da criação |
| `criado_em` | timestamptz | ✅ | default `now()` |
| `criado_por` | uuid | — | FK `auth.users` |
| `atualizado_em` | timestamptz | ✅ | atualizado por trigger |
| `atualizado_por` | uuid | — | FK `auth.users` |

**Constraints:**
- `UNIQUE (fisioterapeuta_id, data, turno)` — mesmo fisio não é escalado 2x no mesmo turno.
- `CHECK (valor_turno_snapshot >= 0)`.

**Índices:**
- `(data, turno)` — queries diárias/semanais.
- `(fisioterapeuta_id, data)` — "escala do Dr. X na semana".

### 4.3 Alterações em `fisioterapeutas` (2 campos novos)

| Campo | Tipo | Default | Observação |
| --- | --- | --- | --- |
| `valor_turno` | NUMERIC(10,2) | 70.00 | Valor de referência pago por turno |
| `percentual_consulta` | NUMERIC(5,2) | 0 | % do valor pago da consulta, 0 a 100 |

**Constraints:**
- `CHECK (valor_turno >= 0)`.
- `CHECK (percentual_consulta >= 0 AND percentual_consulta <= 100)`.

Backfill: fisios já cadastrados recebem `valor_turno = 70.00` e `percentual_consulta = 0`. Documentação avisa que valores podem ser ajustados por fisio em `/app/fisioterapeutas/[id]/editar`.

### 4.4 Alterações em `consultas` (2 campos novos)

| Campo | Tipo | Observação |
| --- | --- | --- |
| `modalidade_repasse` | enum `modalidade_repasse` | NULL enquanto consulta não tem fisio; preenchido ao atribuir |
| `percentual_snapshot` | NUMERIC(5,2) nullable | Preenchido só quando `modalidade_repasse = 'percentual'` |

**Enum novo:**

```sql
create type public.modalidade_repasse as enum ('turno', 'percentual');
```

**Constraints:**
- `CHECK` composto: se `modalidade_repasse = 'percentual'`, `percentual_snapshot` é NOT NULL e entre 0 e 100.
- `CHECK` composto: se `modalidade_repasse IS NOT NULL`, `fisioterapeuta_id` é NOT NULL (modalidade só existe com fisio atribuído).
- `CHECK` composto: se `modalidade_repasse = 'turno'`, deve existir `turnos_escala` com (`fisio_id`, `date(inicio_em)`, `turno_do_horario(inicio_em)`). Validada em trigger `BEFORE INSERT/UPDATE` (não dá pra CHECK consultar outra tabela).

### 4.5 Trigger de snapshot ao criar turno

```
BEFORE INSERT ON turnos_escala:
  new.valor_turno_snapshot = (select valor_turno from fisioterapeutas where id = new.fisioterapeuta_id)
```

Garante que o snapshot é sempre o valor **atual** do fisio no instante da criação, mesmo que o cliente passe outro valor.

### 4.6 Trigger de validação de modalidade=turno em consultas

```
BEFORE INSERT OR UPDATE ON consultas:
  if new.modalidade_repasse = 'turno' and new.fisioterapeuta_id is not null then
    exige existência de turnos_escala correspondente;
    raise exception se não existir.
  end if;
```

### 4.7 Trigger de histórico (`historico_mudancas_consulta`)

Expandir trigger existente para registrar:
- `modalidade_repasse` muda → novo tipo `modalidade_repasse` em `tipo_mudanca_consulta`.
- Mudanças em `percentual_snapshot` seguem junto.

### 4.8 Diagrama simplificado

```
fisioterapeutas
  ↓ (valor_turno, percentual_consulta como referência)
  ├─► turnos_escala (snapshot de valor_turno)
  └─► consultas (snapshot de percentual quando modalidade=percentual)
```

## 5. Fluxos de usuário e rotas

### 5.1 Rotas (todas sob `/app/*`)

**Escala:**
- `/app/escala` — grid semanal 7 dias × 3 turnos. Default: semana atual. Query param `?semana=2026-W41` para navegação. Botão "Copiar semana anterior".
- `/app/escala/[fisio_id]` (opcional, mas sem página — só filtro na mesma `/app/escala?fisio=xxx`).

**Agenda (redesign):**
- `/app/agenda` — agora **calendário visual** como default. Toggle "📅 calendário / 📋 lista" no topo preserva ambas visualizações.
- `?modo=lista` → vai pra lista cronológica (comportamento atual).
- `?modo=calendario` (default) → calendário visual.
- `?data=YYYY-MM-DD` → dia específico (idem comportamento atual).
- `?visao=dia|semana` → calendário no modo dia ou semana (apenas no modo calendário).
- `/app/agenda/[id]` — detalhe da consulta (sem mudança estrutural).
- `/app/agenda/nova` — formulário (ganha novo seletor de modalidade de repasse).

### 5.2 Fluxos do usuário

**Da recepção** (papel `recepcao`):

1. **Montar a escala da semana**:
   - Abre `/app/escala`.
   - Vê o grid 7 dias × 3 turnos. Dia de hoje destacado.
   - Clica num quadradinho vazio → modal "Adicionar fisio ao turno" com select de fisios ativos.
   - Alternativamente clica em "Copiar semana anterior" → confirma → sistema duplica todos os turnos da semana anterior.
   - Para remover um fisio de um turno, clica no fisio escalado → "Remover".

2. **Ver agenda do dia como calendário**:
   - Abre `/app/agenda`.
   - Vê o calendário visual do dia atual. Horas no eixo vertical. Consultas como blocos coloridos nos seus horários.
   - Click em bloco → abre detalhe da consulta (comportamento idêntico à página atual).
   - Toggle "lista" no topo volta pro formato antigo.

3. **Criar consulta com modalidade de repasse**:
   - Abre `/app/agenda/nova` ou cria pela agenda-calendário clicando num slot vazio.
   - Preenche: paciente, serviço, horário.
   - Ao escolher o fisio, aparece dica visual: "✓ Dr. João está escalado neste turno" ou "⚠️ Dr. João não está escalado — vai receber por %".
   - Campo `modalidade_repasse` já vem com default inteligente, pode ser trocado manualmente.
   - Se marcar `turno` sem fisio escalado → erro inline: *"Para marcar como turno, Dr. João precisa estar escalado no turno manhã do dia 10/10. Adicione o turno na escala ou escolha percentual."*

**Do fisioterapeuta** (papel `fisioterapeuta`, com `user_id` vinculado):

1. **Ver minha escala**: entra em `/app/escala` → só vê seus próprios turnos (filtrados pela RLS). Modo leitura. Útil pra se planejar.
2. **Ver minhas consultas em calendário**: entra em `/app/agenda` → calendário mostra só suas consultas.

**Do gestor** (`gestor`):

1. Leitura de escala e agenda. Nada de edição.

### 5.3 Modais × páginas

- **Modais**: adicionar fisio ao turno (na escala), remover fisio de turno, mudar modalidade de repasse.
- **Páginas dedicadas**: nova consulta, detalhe de consulta (mantém). Escala em si é página.

### 5.4 UX específicas

- **Dia de hoje**: destaque azul-claro em ambas as telas (agenda e escala).
- **Toggle lista/calendário** persistido via localStorage (próxima visita respeita preferência).
- **Dica visual de escala no formulário de consulta**: badge verde/amarelo baseado na escala + mensagem contextual.
- **Validação de modalidade=turno**: mensagem precisa indicar qual turno e qual dia, com link rápido "Adicionar à escala".
- **Botão "copiar semana anterior"**: confirmação explícita *"Vou duplicar X turnos da semana de 29/09 para 06/10. Confirma?"*.
- **Fisios inativos**: não aparecem no select de atribuição a turno.

## 6. Validação, erros, auditoria

### 6.1 Validação

Zod schemas novos:
- `turnoEscalaSchemaCriar` em `src/modules/schedule/domain/turno-schema.ts`.
- `consultaSchemaAtribuirFisio` existente ganha `modalidade_repasse` opcional (default inteligente aplicado no server se omitido).
- `fisioterapeutaSchemaEditar` existente ganha `valor_turno` e `percentual_consulta`.

Regra de paridade Zod ↔ banco mantida: todo CHECK no banco tem correspondente no Zod.

### 6.2 Códigos de erro novos

| Código | HTTP | Quando dispara | UI |
| --- | --- | --- | --- |
| `turno_duplicado` | 409 | Tentativa de criar turno já existente (UNIQUE) | Toast: *"Dr. João já está escalado no turno manhã de 10/10."* |
| `modalidade_turno_sem_turno` | 422 | Marcar `modalidade=turno` sem turno escalado | Toast com link: *"Para marcar como turno, [adicione à escala primeiro]."* |

Códigos existentes (`validacao`, `conflito_atualizacao`, etc.) reaproveitam o padrão da TASK 002.

### 6.3 Auditoria

- Trigger `AFTER INSERT/UPDATE/DELETE ON turnos_escala` grava em tabela nova `historico_mudancas_turno` (análoga a `historico_mudancas_consulta`):
  - Colunas: `turno_id`, `tipo_mudanca` (`criacao` | `exclusao` | `edicao`), `dados_anteriores` jsonb, `alterado_por`, `alterado_em`.
  - Append-only: `REVOKE UPDATE, DELETE` para `authenticated`.
- Trigger existente de `consultas` já captura mudanças de `fisioterapeuta_id`. Expandir para também logar mudanças de `modalidade_repasse` como `tipo_mudanca = 'modalidade'`.

### 6.4 Harness reforçado (herdado da TASK 002)

Todas as mutações de turno seguem:
- Idempotency key por formulário.
- Concorrência otimista via `atualizado_em`.
- Correlação de erro (`request_id`).
- Transações multi-passo via RPC Postgres (ex: `copiar_turnos_semana(semana_origem, semana_destino)`).

## 7. UI / linguagem visual

### 7.1 Tela de escala (`/app/escala`)

**Layout:**
- Topbar com título "Escala", seletor de semana (prev / Hoje / next + date picker), botão "Copiar semana anterior" à direita.
- Grid principal: 7 colunas (dias) × 3 linhas (manhã, tarde, noite). Dia de hoje com borda esquerda esmeralda. Dia de domingo opcional em cinza.
- Cada célula do grid mostra fisios escalados como chips com nome curto + remover (x). Vazia → placeholder "+ adicionar fisio".
- Click na célula → modal com select de fisios ativos + confirmar.

**Visual:**
- Cards com `rounded-xl`, border sutil, hover eleva ligeiramente.
- Fisios como chips coloridos (uma cor consistente por fisio, derivada de hash do nome — ajuda identificação rápida).
- Faixa superior da célula indica o turno em texto curto ("Manhã 05–12h").

### 7.2 Tela de agenda em calendário (`/app/agenda?modo=calendario`)

**Layout:**
- Topbar herda da versão atual (data atual + navegação + "Nova consulta").
- Toggle "📅 Calendário | 📋 Lista" ao lado da navegação.
- Grid de calendário:
  - Eixo Y: horas de 05h a 23h, divisões de 30 min.
  - Eixo X: 1 coluna (modo dia) ou 7 colunas (modo semana).
  - Consultas são divs posicionados por `grid-row-start/end` calculados da hora. Altura proporcional à duração do serviço.
  - Cor do bloco pelo status: azul (confirmada), cinza (agendada), verde (concluída), rosa (cancelada), âmbar (falta).
  - Dentro do bloco: hora início + nome do paciente + fisio (fonte pequena).
  - Click → página de detalhe (sem mudança).

**Faixas de turno** (opcional, discretas): fundo levemente colorido para manhã/tarde/noite, só pra orientação visual. Pode ser desligado se poluir.

### 7.3 Alterações no formulário de nova consulta

- Novo campo (readonly, calculado): "Modalidade de repasse" com badge visual.
- Ao selecionar fisio, sistema consulta escala e mostra:
  - "✓ Dentro do turno — vai pagar por turno" (verde).
  - "⚠️ Fora do turno — vai pagar X% da consulta" (âmbar).
- Botão "Mudar para percentual" / "Mudar para turno" permite override com validação.

### 7.4 Alterações no cadastro de fisioterapeuta

- Dois campos novos no formulário:
  - "Valor por turno (R$)" — number, default 70.
  - "% por consulta percentual" — number 0–100, default 0.
- Help text sutil: *"Valores novos valem para turnos e consultas criados a partir de agora. Turnos e consultas antigos mantêm os valores do momento em que foram criados."*

### 7.5 Visão do fisioterapeuta logado

- `/app/escala` filtra para seus próprios turnos (apenas leitura).
- `/app/agenda` já funciona hoje para fisio ver suas consultas — ganha a visualização calendário também.

## 8. Testes e critérios de aceite

### 8.1 Testes unitários (Vitest)

- `turno-schema.test.ts`: validação de turnos (data, enum).
- `turno_do_horario.test.ts`: testes de função helper (mock dos horários).
- `modalidade-default.test.ts`: lógica de "escalado → turno; fora → percentual".
- `copiar-semana.test.ts`: lógica de copiar RPC (unit do helper que calcula destinos).

### 8.2 Testes de integração (manual via smoke no browser)

- Criar turno → aparece no grid.
- Copiar semana anterior → duplica turnos.
- Criar consulta no horário de turno escalado → default modalidade `turno`.
- Trocar fisio pra um não-escalado → default modalidade `percentual`.
- Tentar `modalidade=turno` sem turno → erro claro.
- Fisio logado → só vê seus turnos.

### 8.3 Critérios de aceite

Todos verificáveis por teste ou screenshot:

1. ✅ Tela `/app/escala` existe e mostra grid 7×3.
2. ✅ Secretaria consegue adicionar e remover fisios de turnos.
3. ✅ Botão "copiar semana anterior" duplica turnos atomicamente.
4. ✅ UNIQUE(fisio, data, turno) impede duplicata com mensagem clara.
5. ✅ Snapshot `valor_turno_snapshot` é preenchido ao criar turno.
6. ✅ Mudar `valor_turno` do fisio não afeta turnos antigos.
7. ✅ Fisioterapeutas ganham campos `valor_turno` (default 70) e `percentual_consulta` (default 0).
8. ✅ Formulário de cadastro/edição de fisio mostra os dois novos campos.
9. ✅ Consultas ganham `modalidade_repasse` e `percentual_snapshot`.
10. ✅ Default inteligente de modalidade funciona ao atribuir fisio.
11. ✅ Validação impede `modalidade=turno` sem turno escalado.
12. ✅ `/app/agenda` tem toggle "lista / calendário"; calendário é default.
13. ✅ Calendário mostra consultas como blocos coloridos nos horários.
14. ✅ Click em bloco abre detalhe da consulta.
15. ✅ Fisio logado vê só seus turnos em `/app/escala`.
16. ✅ Fisio logado vê só suas consultas no calendário.
17. ✅ Trigger de histórico registra criação, edição, exclusão de turno.
18. ✅ Trigger de histórico registra mudança de `modalidade_repasse`.
19. ✅ `historico_mudancas_turno` tem REVOKE UPDATE/DELETE.
20. ✅ `npm run validate` passa (lint, typecheck, testes, build).
21. ✅ Advisors Supabase pós-migration não trazem novos ERRORs.
22. ✅ Documentação permanente atualizada (`data-model.md`, `permissions-matrix.md`).

## 9. Documentação permanente a atualizar

- `docs/data-model.md`: adicionar `turnos_escala` como entidade; expandir `Appointment` com `modalidade_repasse` e `percentual_snapshot`; expandir `Therapist` com `valor_turno` e `percentual_consulta`.
- `docs/security/permissions-matrix.md`: adicionar `turnos.*` à matriz.
- `docs/architecture/overview.md`: marcar módulo `scheduling` com turnos; adicionar módulo `schedule/` (ou renomear existente).
- `docs/features/escala-e-calendario.md` novo — spec permanente pós-build.
- `docs/decisions/0007-modalidade-repasse-por-consulta.md` novo — ADR explicando o modelo híbrido (turno vs %) por consulta e por que foi escolhido ao invés de "soma simultânea".
- `tasks/active/003-escala-e-calendario.md` novo — STATE da TASK.

## 10. Pendências herdadas para outras TASKs

- **TASK 004 (pacotes)**: consumo automático na conclusão de consulta precisa olhar `modalidade_repasse`? Não — pacotes consomem independentemente da modalidade.
- **TASK 005 (financeiro)**: `preco_cobrado` + `valor_pago` da consulta × `percentual_snapshot` = valor que o fisio recebe por aquela consulta. Base pro cálculo.
- **TASK 007 (repasses)**: `COUNT(*) FROM turnos_escala WHERE fisio = X AND month = Y` × `valor_turno_snapshot` + soma de consultas percentuais × `percentual_snapshot` × `valor_pago` = total mensal.
- **TASK 009 (hardening)**: Playwright E2E para fluxos de escala; otimização de policies RLS se surgirem WARNs.

## 11. Riscos conhecidos

- **Mudança de `valor_turno` do fisio durante o mês**: snapshots garantem que turnos antigos não são afetados, mas a secretaria precisa estar ciente. Help text no form resolve.
- **Secretaria esquece de montar escala**: consulta é criada sem o filtro guiar — ainda funciona (default vira `percentual`), mas fisio pode receber errado. Mitigação: aviso visual em `/app/agenda` se não houver escala para a semana atual.
- **Calendário visual com muitas consultas sobrepostas**: pode ficar visualmente confuso (ex: 3 consultas simultâneas de 3 fisios). Mitigação: colunas internas por fisio dentro do slot, OU ajustar a largura das consultas sobrepostas. Decidir na implementação baseado no visual.
- **Primeira criação de turno "copia semana anterior"**: na primeira semana que existir, a anterior está vazia — botão não faz nada. UI deve mostrar mensagem clara.
- **Fisio sem user_id tentando ver escala própria**: não aplicável — fisio sem user_id não loga.

## 12. Referências

- `docs/product.md`, `docs/domain-rules.md`, `docs/critical-flows.md`, `docs/data-model.md`.
- `docs/architecture/overview.md`, `docs/security/permissions-matrix.md`.
- `docs/superpowers/specs/2026-10-06-agenda-minima-design.md` (TASK 002, modelo que serviu de base).
- `docs/decisions/0003-authorization-approach.md`, `docs/decisions/0005-stack-ui-tailwind-shadcn.md`, `docs/decisions/0006-harness-mutacoes-robustas.md`.
- `tasks/done/002-agenda-minima.md` (contrato que esta TASK estende).
