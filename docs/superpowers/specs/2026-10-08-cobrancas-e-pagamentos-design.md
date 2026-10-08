# TASK 005 — Cobranças e pagamentos

Data: 2026-10-08
Autor: brainstorming com responsável do produto
Status: aprovada (pendente revisão humana do arquivo)

## Objetivo

Introduzir o módulo `billing` com cobranças, pagamentos, alocações e estornos. Permitir que a recepção receba dinheiro de pacientes (Pix e cartão) de forma rastreável, suportando pagamento antes ou depois da consulta, pagamento parcial, pagamento dividido entre meios, pagamento de várias consultas de uma vez, e tratamento de crédito.

## Fora de escopo

- Integração com API de banco/maquininha (TASK futura).
- Pacotes antecipados (TASK 004, pausada aguardando TASK 005).
- Fechamento mensal de repasses ao fisioterapeuta (TASK 007).
- Dashboards avançados de faturamento.
- Emissão de nota fiscal (TASK 008).
- Taxa de cartão como campo estruturado (bruto é o padrão agora; separação de taxa fica pra TASK 007).

## Decisões-chave

### D1 — Cobrança e pagamento são entidades separadas

**Motivo:** o paciente pode pagar antes ou depois da consulta; pode dividir meios; pode cobrir várias consultas com um pagamento; o pagamento pode ser estornado sem apagar o histórico. Essas vidas são independentes e precisam ser modeladas como tal.

### D2 — Cobrança nasce no agendamento, não na conclusão

**Motivo:** o paciente pode pagar antes da consulta acontecer. Se a cobrança só existisse ao concluir, pagamento antecipado seria impossível de alocar. Trigger cria a cobrança automaticamente ao inserir a consulta.

### D3 — Crédito do paciente não é entidade nova

**Motivo:** crédito é consequência natural de pagamento com alocação parcial ou zero. Modelar como entidade separada duplica informação. Query derivada é suficiente.

### D4 — Cancelamento com pagamento: dialog caso-a-caso

**Motivo:** a clínica quer flexibilidade — às vezes paciente quer dinheiro de volta, às vezes quer manter como crédito pra remarcar. Dialog resolve ambos com mecânica já descrita.

### D5 — Registro manual, sem integração bancária

**Motivo:** MVP particular pequeno aceita trabalho manual. Integração vira TASK dedicada no futuro. Simplifica dramaticamente o escopo.

## Modelo de dados

```
cobrancas
├── id uuid PK
├── consulta_id uuid FK → consultas UNIQUE
├── paciente_id uuid FK → pacientes
├── valor numeric(10,2) CHECK > 0
├── status enum(aberta, parcial, quitada, cancelada) — derivado via view/função
├── criado_em, atualizado_em

pagamentos
├── id uuid PK
├── paciente_id uuid FK → pacientes
├── valor_total numeric(10,2) CHECK > 0
├── meio enum(pix, cartao)
├── recebido_em date
├── observacao text NULL
├── status enum(ativo, estornado) default ativo
├── criado_em, criado_por, atualizado_em

alocacoes_pagamento
├── id uuid PK
├── pagamento_id uuid FK → pagamentos
├── cobranca_id uuid FK → cobrancas
├── valor_alocado numeric(10,2) CHECK > 0
├── criado_em, criado_por
└── UNIQUE (pagamento_id, cobranca_id)

estornos_pagamento (append-only)
├── id uuid PK
├── pagamento_id uuid FK → pagamentos UNIQUE
├── motivo text NULL
├── estornado_em timestamptz default now()
├── estornado_por uuid FK → usuarios
└── REVOKE UPDATE, DELETE para todos roles aplicacionais

historico_mudancas_financeiro (append-only)
├── id, criado_em, ator_id
├── entidade enum(cobranca, pagamento, alocacao)
├── entidade_id uuid
├── tipo_mudanca enum(criacao, estorno, alocacao_criada, alocacao_removida, valor_editado)
├── metadata jsonb
└── REVOKE UPDATE, DELETE
```

### Invariantes garantidas no banco

| Invariante | Mecanismo |
|---|---|
| `cobranca.valor > 0`, `pagamento.valor_total > 0`, `alocacao.valor_alocado > 0` | CHECK |
| Soma(alocações ativas de 1 pagamento) ≤ `pagamento.valor_total` | Trigger |
| Soma(alocações ativas de 1 cobrança) ≤ `cobranca.valor` | Trigger |
| Não aloca pagamento `estornado` | Trigger |
| Não aloca cobrança `cancelada` | Trigger |
| Não estorna pagamento duas vezes | UNIQUE em `estornos_pagamento.pagamento_id` |
| Não duplica alocação pagamento↔cobrança | UNIQUE (pagamento_id, cobranca_id) |
| Não deleta cobrança/pagamento/alocação | RLS DELETE negado |
| Append-only em `estornos` e `historico_mudancas_financeiro` | REVOKE UPDATE, DELETE |

### Status derivado da cobrança (view ou função)

```
cancelada  — consulta cancelada E sem alocação ativa
quitada    — soma(alocações ativas) = valor
parcial    — soma(alocações ativas) > 0 e < valor
aberta     — demais casos
```

### Crédito do paciente (query derivada)

```sql
SELECT pagamento_id, valor_total,
       (valor_total - COALESCE(soma_alocado_ativo, 0)) AS credito_disponivel
FROM pagamentos
LEFT JOIN (sum de alocações ativas)
WHERE paciente_id = $1 AND status = 'ativo'
  AND credito_disponivel > 0
```

## Server actions

Módulo `src/modules/billing/server/`:

```ts
registrarPagamento({
  paciente_id, valor_total, meio, recebido_em, observacao?,
  alocacoes: Array<{ cobranca_id, valor_alocado }>  // vazio = crédito puro
}) → ResultadoAcao<Pagamento>

alocarCredito({ pagamento_id, cobranca_id, valor_alocado })
  → ResultadoAcao<Alocacao>

desalocar({ alocacao_id })
  → ResultadoAcao<void>

estornarPagamento({ pagamento_id, motivo? })
  → ResultadoAcao<Pagamento>

cancelarConsultaComPagamento({
  consulta_id, modo: "estornar" | "manter_credito", motivo?
}) → ResultadoAcao<Consulta>
```

Todas usam `idempotency_key` e checagem de `atualizado_em` para concorrência otimista (padrão já estabelecido).

## Fluxos de UI

### 1. Detalhe da consulta `/app/agenda/[id]`
- Nova linha "Pagamento" no card principal com status colorido.
- Novo card lateral "Financeiro": valor da cobrança, lista de pagamentos alocados, botão "Registrar pagamento".
- Dialog "Registrar pagamento" com campos valor, meio, data, observação, opção "usar crédito disponível" quando aplicável.
- Dialog "Cancelar consulta paga" com escolha estornar/crédito por pagamento alocado.

### 2. Detalhe do paciente `/app/pacientes/[id]`
- Nova seção "Financeiro" com:
  - Cobranças abertas (listagem com botão "pagar").
  - Créditos disponíveis (listagem com botão "alocar").
  - Histórico de pagamentos (tabela com estornados visíveis).

### 3. Agenda `/app/agenda`
- Badge discreto (ponto colorido) por consulta indicando status de pagamento. Lista e calendário.

### 4. Página `/app/financeiro`
- Lista de cobranças abertas e parciais da clínica.
- Filtros: período, paciente, status.
- Link no sidebar: ícone DollarSign, label "Financeiro".
- MVP é listagem simples; dashboards avançados em TASK futura.

### Pontos de UX chave
- Secretária registra pagamento **a partir da consulta** (fluxo mais comum).
- Secretária registra crédito **a partir do paciente** (pré-pagamento sem consulta).
- Dialog de pagamento oferece checkbox "alocar sobra em outras cobranças abertas" para resolver múltiplas de uma vez.

## Permissões

### Capacidades novas

| Capacidade | recepcao | fisio | gestor | admin_tecnico |
|---|---|---|---|---|
| `cobrancas.ler` | ✅ | — | ✅ | ✅ |
| `cobrancas.gerenciar` | ✅ | — | — | ✅ |
| `pagamentos.ler` | ✅ | — | ✅ | ✅ |
| `pagamentos.gerenciar` | ✅ | — | — | ✅ |
| `pagamentos.estornar` | ✅ | — | — | ✅ |

- `pagamentos.estornar` separada de `gerenciar` para permitir, futuramente, exigir aprovação de gestor sem bloquear o MVP.
- Fisioterapeuta não enxerga financeiro em lugar nenhum.

### RLS

- SELECT: condicionado à capacidade `.ler` correspondente.
- INSERT/UPDATE: condicionado à capacidade `.gerenciar` ou `.estornar`.
- DELETE: negado para todos.
- `estornos_pagamento` e `historico_mudancas_financeiro`: REVOKE UPDATE, DELETE.

## Casos de borda tratados

| Caso | Comportamento |
|---|---|
| Alocar mais que o saldo do pagamento | Bloqueia com erro `saldo_insuficiente` |
| Alocar mais que o valor da cobrança | Bloqueia com erro `valor_excede_cobranca` |
| Alocar pagamento estornado | Bloqueia com erro `pagamento_estornado` |
| Alocar cobrança cancelada | Bloqueia com erro `cobranca_cancelada` |
| Estornar pagamento 2× | Bloqueia via UNIQUE (`pagamento_ja_estornado`) |
| Editar `preco_cobrado` com alocação ativa | Bloqueia; orienta estornar primeiro |
| Deletar qualquer registro | Impossível: só cancelamento/estorno |
| Falta/cancelamento sem pagamento | Cobrança vira `cancelada` automaticamente |
| Falta/cancelamento com pagamento | Dispara dialog estornar vs crédito |
| Remarcar consulta | Cobrança mantida intacta |
| Data de pagamento futura | Permitido (cartão parcelado) |
| Data de pagamento retroativa | Permitido (lançamento tardio) |
| Valor negativo ou zero | CHECK bloqueia |
| Concorrência | `atualizado_em` + idempotency key |

### Mensagens de erro
- Códigos estáveis em pt-BR: `saldo_insuficiente`, `pagamento_estornado`, `cobranca_cancelada`, `cobranca_quitada`, `pagamento_ja_estornado`, `valor_excede_cobranca`, `conflito_atualizacao`, `erro_interno` (com `requestId`).

## Testes

### Unitários (vitest)
- Status derivado: 5 casos (aberta, parcial, quitada, cancelada, retorno após estorno).
- Saldo disponível de pagamento: `valor_total − soma(alocações ativas)`.
- Validação Zod dos schemas.

### Integração (banco real + RLS)
- Trigger `criar_cobranca_na_consulta` dispara ao inserir consulta.
- Trigger "soma alocações ≤ valor_total" bloqueia excedente.
- Trigger "não aloca pagamento estornado" bloqueia.
- RLS: fisio não lê cobranças, recepção lê todas, gestor só lê.
- `estornos_pagamento` revoga UPDATE/DELETE até pra admin.

### Smoke manual (checklist no STATE)
1. Marcar consulta → cobrança nasce automática.
2. Registrar Pix cobrindo tudo → cobrança quitada.
3. Pix parcial + cartão complementar → cobrança quitada após o 2º.
4. 1 pagamento cobre 2 consultas → ambas quitadas.
5. Cancelar consulta sem pagamento → cobrança some.
6. Cancelar consulta paga → dialog, testar ambos caminhos.
7. Usar crédito em consulta nova.
8. Fisio logado em `/app/financeiro` → bloqueado.
9. Gestor em `/app/financeiro` → lê, botões de ação ocultos.

## Dependências e ordem

Esta TASK não depende de nada além do que já foi entregue (TASK 001-003). Entrega:
- Desbloqueia TASK 004 (pacotes com pagamento antecipado).
- Pavimenta TASK 007 (repasse baseado em recebimento efetivo).
- Alimenta TASK 008 (relatório de reembolso).

## Arquivos principais

- **Banco:** `supabase/migrations/<ts>_billing_cobrancas_pagamentos.sql`.
- **Domínio:** `src/modules/billing/domain/` (types, schemas Zod, status derivado puro).
- **Server:** `src/modules/billing/server/` (queries, actions).
- **UI:** `src/app/app/financeiro/`, novos componentes em `src/app/app/agenda/[id]/` e `src/app/app/pacientes/[id]/`.
- **Capacidades:** extensão de `src/modules/identity/domain/capacidades.ts`.
- **Nav:** link "Financeiro" em `src/components/shell/sidebar.tsx` e `mobile-nav.tsx`.

## Referências

- `docs/domain-rules.md` — regras de cobranças e pagamentos (seção "Cobranças e pagamentos").
- `docs/data-model.md` — entidades `Charge`, `Payment`, `PaymentAllocation`.
- `docs/security/permissions-matrix.md` — linhas existentes do financeiro (serão expandidas).
- `docs/critical-flows.md` — fluxos 1 e 2.
