# TASK 007 — Repasse mensal (fechamento financeiro dos fisioterapeutas)

Data: 2026-10-19
Status: Design aprovado (pronto para plano)

## Intenção

Fechar mensalmente quanto a clínica deve a cada fisioterapeuta, consolidando os dois repasses que uma consulta concluída gera: pagamento do turno (quem estava escalado) e pagamento percentual (dono/master do paciente). O fechamento vira imutável; qualquer correção posterior entra como ajuste rastreável.

## Por que este design (contexto que mudou)

A ADR-0007 descreveu "modalidade de repasse por consulta" como `turno` **ou** `percentual`. A conversa com o responsável em `2026-10-19` revelou que a realidade são **dois pagamentos simultâneos e independentes** por cada consulta concluída:

- **Repasse de turno**: valor fixo por turno trabalhado (R$ 70 default), pago a quem estava escalado no turno em que a consulta ocorreu, independente de ter atendido ou não.
- **Repasse percentual**: percentual do líquido da consulta pago ao **fisioterapeuta master** (dono do paciente), independente de ter atendido ou não a consulta específica.

Mesmo quando o master atende o próprio paciente no próprio turno, ele acumula os dois repasses — são pagamentos por motivos diferentes (estar no turno + ser dono do paciente). Isso **supera ADR-0007**: `consultas.modalidade_repasse` e `consultas.percentual_snapshot` deixam de ser critério de cálculo; passam a ser dados legados preservados para auditoria.

## Modelo conceitual

### Fisioterapeuta master por paciente

Cada paciente tem um dono (master) — o fisioterapeuta que indicou/trouxe/é responsável pelo paciente. É quem recebe o percentual sobre todas as consultas desse paciente, mesmo que outro fisio atenda.

- `pacientes.fisioterapeuta_master_id` (uuid, NOT NULL após migração).
- `pacientes.percentual_master` (numeric(5,2), 0–100). Default `60.00`; para indicações entre fisios usa-se tipicamente `50.00`. Editável; mudanças ficam no histórico de pacientes.
- Alteração de master ou percentual **não** retroage: o valor que vale é o `percentual_master_snapshot` capturado no item de repasse no momento do fechamento. Até lá, consultas abertas usam o valor atual.

### Alíquotas de desconto (base dos repasses)

Toda consulta concluída tem o valor bruto descontado antes de calcular o percentual do master:

- `imposto_pct` (default `14,33`)
- `taxa_cartao_pct` (default `7,50`)
- `liquido_consulta = preco_cobrado × (1 − imposto_pct/100 − taxa_cartao_pct/100)`
- `repasse_master = liquido_consulta × percentual_master_snapshot/100`

As alíquotas vivem em `configuracoes_repasse` com vigência; o fechamento snapshota as alíquotas usadas em cada item.

### Turnos (ajuste de realidade)

Os ranges originais (manhã 05–11, tarde 13–16, noite 18–22) não batem com a clínica. Ranges reais:

- `manha`: 07:00–13:00 (inclusive 07, inclusive 13)
- `tarde`: 13:01–20:00
- `noite`: reservado (não usado hoje; mantido no enum para expansão futura)

A função `turno_do_horario` passa a usar essas faixas. Enum fica como está (não quebra código existente).

### Repasse de turno

- Vale **R$ 70** por padrão (`configuracoes_repasse.valor_turno_default`).
- Snapshotado em `turnos_escala.valor_turno_snapshot` no momento da criação (já implementado).
- Um turno trabalhado = um item de repasse `tipo='turno'` no mês do turno.
- Turno sem nenhuma consulta no dia **ainda paga** (o fisio bloqueou a agenda). Essa é a decisão: paga por disponibilidade, não por produção.

### Repasse percentual

- Um item por consulta concluída no mês.
- Beneficiário: `pacientes.fisioterapeuta_master_id` **naquele momento** (snapshot).
- Base: líquido da consulta pelas alíquotas da `configuracoes_repasse` vigente no momento da conclusão.

### Fechamento mensal

- Unidade: `(fisioterapeuta_id, mes, ano)`.
- Estados: `aberto` (gestor pode recalcular) → `fechado` (imutável).
- Ajustes posteriores entram em `ajustes_fechamento` (nunca editam o fechamento).
- Cada fisio tem seu próprio fechamento; é possível fechar um fisio e manter outro aberto.

## Metas

- Fechamento mensal determinístico — mesmos inputs produzem o mesmo resultado.
- Imutabilidade pós-fechamento: itens, totais e snapshots não mudam depois do fechar.
- Rastreabilidade total: todo ajuste pós-fechamento tem motivo, valor, autor e data.
- Fisio vê **apenas o próprio** fechamento; gestor/admin vê todos.
- UI simples: lista mensal + detalhe de um fechamento com breakdown de itens.
- Preserva o schema atual sem quebrar código (modalidade_repasse legacy permanece).

## Não-metas

- Pagamento efetivo (PIX/transferência) — fora de escopo. Fechamento gera o valor; registro de que foi pago entra em TASK futura.
- Nota fiscal eletrônica — tratada em TASK 008 (fiscal/reembolso).
- Ajuste automático de erro contábil (ex.: cartão estornado meses depois) — por enquanto, ajuste manual.
- Cálculo retroativo quando master muda — o percentual que vale é o snapshot no fechamento. Consultas abertas usam o atual.
- Múltiplas moedas, câmbio, parcelamento com juros.

## Anti-metas

- **Permitir editar fechamento já fechado**: contaminaria histórico contábil. Trava via REVOKE UPDATE + policy.
- **Permitir deletar item de repasse**: itens são a prova do cálculo. Soft-delete não; append-only + ajuste separado.
- **Recalcular histórico quando configurações mudam**: alíquota nova só vale pra consultas concluídas depois da mudança. Snapshot é lei.
- **Fisio ver repasse do colega**: policy nega.
- **UI calcular valor "em tempo real" como fonte da verdade**: cálculo é no servidor na hora do fechamento. UI mostra, não decide.

## Esquema (banco)

### Nova tabela `pacientes.fisioterapeuta_master_id` + `percentual_master`

```sql
alter table public.pacientes
  add column fisioterapeuta_master_id uuid references public.fisioterapeutas(id) on delete restrict,
  add column percentual_master numeric(5,2) not null default 60.00
    check (percentual_master >= 0 and percentual_master <= 100);
```

Migração de dados existentes: aplicar `fisioterapeuta_master_id` como "o fisio mais frequente nas consultas desse paciente" ou — se não houver — o primeiro fisio ativo. Depois tornar NOT NULL. Em produção pré-ativa (como está hoje) pode ser NULL inicialmente e corrigido pela equipe antes do primeiro fechamento.

### Tabela `configuracoes_repasse`

```sql
create table public.configuracoes_repasse (
  id                        uuid        primary key default gen_random_uuid(),
  vigente_desde             date        not null,
  valor_turno_default       numeric(10,2) not null check (valor_turno_default >= 0),
  imposto_pct               numeric(5,2) not null check (imposto_pct >= 0 and imposto_pct <= 100),
  taxa_cartao_pct           numeric(5,2) not null check (taxa_cartao_pct >= 0 and taxa_cartao_pct <= 100),
  criado_em                 timestamptz  not null default now(),
  criado_por                uuid         references auth.users(id) on delete set null
);

create unique index configuracoes_repasse_vigencia on public.configuracoes_repasse (vigente_desde);
```

Seed inicial: `vigente_desde=current_date, valor_turno_default=70, imposto_pct=14.33, taxa_cartao_pct=7.50`.

### Tabela `fechamentos_repasse`

```sql
create type public.status_fechamento as enum ('aberto', 'fechado');

create table public.fechamentos_repasse (
  id                 uuid                        primary key default gen_random_uuid(),
  fisioterapeuta_id  uuid                        not null references public.fisioterapeutas(id) on delete restrict,
  mes                smallint                    not null check (mes between 1 and 12),
  ano                smallint                    not null check (ano between 2024 and 2100),
  status             public.status_fechamento    not null default 'aberto',
  total_bruto        numeric(12,2)               not null default 0,
  total_descontos    numeric(12,2)               not null default 0,
  total_liquido      numeric(12,2)               not null default 0,
  fechado_em         timestamptz,
  fechado_por        uuid                        references auth.users(id) on delete set null,
  criado_em          timestamptz                 not null default now(),
  criado_por         uuid                        references auth.users(id) on delete set null,
  atualizado_em      timestamptz                 not null default now(),
  constraint fechamento_unico_fisio_mes unique (fisioterapeuta_id, mes, ano)
);
```

### Tabela `itens_repasse`

```sql
create type public.tipo_item_repasse as enum ('turno', 'percentual');

create table public.itens_repasse (
  id                           uuid                        primary key default gen_random_uuid(),
  fechamento_id                uuid                        not null references public.fechamentos_repasse(id) on delete restrict,
  tipo                         public.tipo_item_repasse    not null,
  origem_turno_id              uuid                        references public.turnos_escala(id) on delete restrict,
  origem_consulta_id           uuid                        references public.consultas(id) on delete restrict,
  valor_bruto                  numeric(12,2)               not null check (valor_bruto >= 0),
  imposto_pct_snap             numeric(5,2),
  taxa_cartao_pct_snap         numeric(5,2),
  percentual_master_snap       numeric(5,2),
  valor_liquido                numeric(12,2)               not null check (valor_liquido >= 0),
  criado_em                    timestamptz                 not null default now(),

  constraint item_turno_requer_origem check (
    (tipo = 'turno' and origem_turno_id is not null and origem_consulta_id is null)
    or (tipo = 'percentual' and origem_consulta_id is not null and origem_turno_id is null)
  ),
  constraint item_percentual_requer_snapshots check (
    tipo <> 'percentual' or (imposto_pct_snap is not null and taxa_cartao_pct_snap is not null and percentual_master_snap is not null)
  )
);

create index idx_itens_repasse_fechamento on public.itens_repasse (fechamento_id);
create index idx_itens_repasse_consulta   on public.itens_repasse (origem_consulta_id);
create index idx_itens_repasse_turno      on public.itens_repasse (origem_turno_id);
```

REVOKE UPDATE, DELETE em `itens_repasse` para anon/authenticated — append-only via SECURITY DEFINER function.

### Tabela `ajustes_fechamento`

```sql
create table public.ajustes_fechamento (
  id              uuid           primary key default gen_random_uuid(),
  fechamento_id   uuid           not null references public.fechamentos_repasse(id) on delete restrict,
  motivo          text           not null check (length(motivo) between 3 and 500),
  valor           numeric(12,2)  not null,  -- pode ser negativo (estorno) ou positivo (ajuste a maior)
  criado_em       timestamptz    not null default now(),
  criado_por      uuid           references auth.users(id) on delete set null
);

create index idx_ajustes_fechamento on public.ajustes_fechamento (fechamento_id, criado_em desc);
```

REVOKE UPDATE, DELETE em `ajustes_fechamento`.

### RPC `calcular_fechamento_repasse(fisio_id uuid, mes smallint, ano smallint)`

Função SECURITY DEFINER que:

1. Cria ou localiza fechamento `aberto` para `(fisio, mes, ano)`.
2. Limpa itens anteriores do mesmo fechamento (se existir, aberto).
3. Lê `configuracoes_repasse` vigente no primeiro dia do mês (ou vigente em cada consulta — ver "ambiguidade decidida" abaixo).
4. Insere item `turno` para cada turno de `turnos_escala` no mês do fisio: `valor_bruto = valor_liquido = turnos_escala.valor_turno_snapshot`.
5. Insere item `percentual` para cada consulta concluída no mês onde `pacientes.fisioterapeuta_master_id = fisio_id`: aplica alíquotas sobre `preco_cobrado`, depois `percentual_master`.
6. Recalcula totais do fechamento.

**Ambiguidade decidida**: a alíquota usada é a vigente **na data da conclusão da consulta**, não do fechamento. Isso respeita a verdade histórica — se a clínica muda imposto em 15 de março, consultas de 10 de março usam alíquota antiga; consultas de 20 de março usam a nova.

### RPC `fechar_fechamento_repasse(fechamento_id uuid)`

- Verifica status atual = `aberto`.
- Marca `status='fechado'`, `fechado_em=now()`, `fechado_por=auth.uid()`.
- Nenhum recálculo acontece aqui — o fechamento vira congelado.

### View `vw_fechamentos`

Para listagem rápida — fisio_id, nome, mes, ano, status, total_liquido, ajustes_total (soma), total_final.

## RLS

- `fechamentos_repasse`:
  - SELECT fisio: só o próprio.
  - SELECT gestor/admin: todos.
  - INSERT/UPDATE: só via RPC (SECURITY DEFINER) — direct DML negado para authenticated.
- `itens_repasse`:
  - SELECT fisio: só itens de fechamentos do próprio.
  - SELECT gestor/admin: todos.
  - INSERT: só via RPC. UPDATE/DELETE: revogados.
- `ajustes_fechamento`:
  - SELECT fisio: só do próprio fechamento.
  - SELECT gestor/admin: todos.
  - INSERT: só gestor/admin via action/RPC.
  - UPDATE/DELETE: revogados.
- `configuracoes_repasse`:
  - SELECT: todos autenticados (fisio precisa saber as alíquotas que o afetam).
  - INSERT: só gestor/admin.
  - UPDATE/DELETE: revogados (vigência nova = novo registro).

## Capacidades (identity)

Adiciona ao mapa `src/modules/identity/domain/capacidades.ts`:

| Capacidade | recepcao | fisio | gestor | admin |
|---|---|---|---|---|
| `repasses.ler.proprios` | — | ✅ | — | — |
| `repasses.ler.todos` | — | — | ✅ | ✅ |
| `repasses.calcular` | — | — | ✅ | ✅ |
| `repasses.fechar` | — | — | ✅ | ✅ |
| `repasses.ajustar` | — | — | ✅ | ✅ |
| `configuracoes_repasse.gerenciar` | — | — | ✅ | ✅ |

Recepção não vê repasse — é dado financeiro sensível entre clínica e fisio.

## Server actions / queries

- `src/modules/payouts/domain/`
  - `calcular-liquido-consulta.ts` — função pura `calcularLiquidoConsulta({preco, imposto_pct, taxa_cartao_pct})`.
  - `calcular-repasse-master.ts` — função pura `calcularRepasseMaster({liquido, percentual_master})`.
  - `periodo-mes.ts` — função pura `inicioFimDoMes(mes, ano)` → `[Date, Date]`.
  - `fechamento-types.ts`, `item-repasse-types.ts`, `configuracao-repasse-types.ts`.
  - Schemas Zod: `calcular-fechamento-schema.ts`, `fechar-fechamento-schema.ts`, `ajuste-fechamento-schema.ts`.

- `src/modules/payouts/server/`
  - `fechamento-queries.ts`: `listarFechamentos({mes, ano})`, `buscarFechamentoDoFisio({fisio_id, mes, ano})`, `listarItensDoFechamento(fechamento_id)`, `listarAjustesDoFechamento(fechamento_id)`.
  - `fechamento-actions.ts`: `calcularFechamentoRepasse` (chama RPC), `fecharFechamento`, `registrarAjuste`.
  - `configuracao-actions.ts`: `criarVigenciaConfiguracao`.

## UI

- `/app/repasses` — lista mensal.
  - Gestor/admin: todos os fechamentos do mês, com total líquido. Botões: "Calcular mês" (gera/recalcula abertos pra todos os fisios ativos), "Nova configuração" (abre form de vigência).
  - Fisio: só o próprio fechamento do mês. Read-only.
  - Seletor de mês/ano no topo (default: mês vigente).

- `/app/repasses/[fechamento_id]` — detalhe do fechamento.
  - Cabeçalho: fisio, período, status (badge aberto/fechado), total líquido, total ajustes, total final.
  - Seção "Turnos trabalhados": tabela de itens tipo=turno (data, turno, valor).
  - Seção "Consultas (master)": tabela de itens tipo=percentual (data, paciente, preço bruto, descontos, % master, valor líquido).
  - Seção "Ajustes": lista de `ajustes_fechamento` + botão "Novo ajuste" (gestor).
  - Botão "Fechar mês" (gestor, se aberto) com confirmação textual ("digite FECHAR").

## Review Focus (coisas que a spec não exercita explicitamente nos testes)

1. **Mudança de master no meio do mês**: fisio A era master do paciente, no dia 10 trocou pra fisio B. Consultas de 1-9 vão pro A, 10 em diante vão pro B. Teste: calcular fechamento com master mudado no meio.
2. **Vigência de alíquota mudando no meio do mês**: imposto subiu de 14,33 pra 15,00 no dia 15. Consultas de 1-14 usam 14,33 (snapshot); 15 em diante usam 15,00.
3. **Fechamento recalculado**: gestor calcula dia 1º, depois mais consultas são concluídas, recalcula dia 5. Itens antigos são apagados e recriados; totais batem.
4. **Fechado tenta recalcular**: RPC `calcular_fechamento_repasse` em fechamento `fechado` deve lançar erro, não apagar nada.
5. **Fisio sem master vinculado a nenhum paciente**: ainda tem fechamento aberto, com apenas itens de turno (se escalou). Não quebra.
6. **Paciente sem master** (antes da migração completa): consulta desse paciente não gera item percentual (não quebra o fechamento, só não gera). Alerta na UI pra gestor cadastrar.
7. **Consulta cancelada depois de fechado**: não afeta o fechamento. Ajuste manual se necessário.

## Impacto em código existente

- ADR-0007 superada por nova ADR-0012 (a ser criada no plano).
- `consultas.modalidade_repasse` e `consultas.percentual_snapshot` permanecem como colunas (dados históricos preservados), mas não entram no cálculo do fechamento. Trigger `validar_modalidade_turno` fica (não atrapalha).
- `fisioterapeutas.valor_turno` e `fisioterapeutas.percentual_consulta` permanecem como referência; `percentual_consulta` deixa de ser usado pra cálculo (substituído por `pacientes.percentual_master`). Pode ser removido numa limpeza futura.
- Formulário de criação de paciente ganha dois campos: fisioterapeuta master (select obrigatório) e percentual (default 60).

## Testes-chave (serão por tarefa no plano)

- `calcularLiquidoConsulta` com casos: alíquotas zero, alíquotas somadas < 100, > 100 (rejeita), preço zero.
- `calcularRepasseMaster` com percentuais 0, 50, 60, 100.
- `inicioFimDoMes` para fevereiro de ano bissexto.
- RPC `calcular_fechamento_repasse` em fisio sem turnos e sem consultas (fechamento com totais zero).
- RPC `calcular_fechamento_repasse` recalculando (apaga itens antigos).
- RPC `calcular_fechamento_repasse` em fechamento fechado (deve falhar).
- RPC `fechar_fechamento_repasse` em aberto (OK) e em fechado (falha).
- RLS: fisio A tenta ler fechamento de fisio B → 0 linhas.
- Vigência de configuração no meio do mês: valida snapshot correto por consulta.
- Mudança de master no meio do mês: cada consulta vai pro master vigente na conclusão.

## Dependências e sequência

Esta spec depende de TASK 002 (fisioterapeutas, pacientes, consultas), TASK 003 (turnos_escala, snapshots) e TASK 005 (preco_cobrado nas consultas). Não depende de TASK 006. Habilita TASK 008 (fiscal/reembolso) que consulta fechamentos.

## O que fica para o builder decidir

- Nomenclatura de arquivos dentro de `src/modules/payouts/` seguindo convenção do projeto.
- Decidir se "Calcular mês" roda sincronamente (todos os fisios) ou enfileira — por volume baixo (dezenas de fisios), síncrono resolve.
- Formato de erro padronizado no estilo `ResultadoAcao<T>` já em uso.
- Se o botão "Novo ajuste" aceita valor negativo com UI de "estorno" ou só input livre com sinal — o builder decide pela UX mais clara.
