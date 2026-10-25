# Modelo de dados conceitual

Este documento descreve entidades e invariantes. Nomes físicos e detalhes de implementação serão definidos no schema.

## Identidade

### User

Conta autenticada e seu estado.

### Role / Permission

Capacidades administrativas, clínicas, financeiras e técnicas atribuídas ao usuário.

## Pessoas e serviços

### Patient (`pacientes`) — implementado (TASK 002)

Dados cadastrais, contato, documentos e situação do paciente. Campos obrigatórios: `nome_completo`, `telefone`. Opcionais: `email`, `cpf` (UNIQUE quando presente), `data_nascimento`, responsável, endereço completo, observações. Campo `ativo` para arquivamento (nunca deleção). `atualizado_em` para concorrência otimista.

### Therapist (`fisioterapeutas`) — implementado (TASK 002, estendido na TASK 003)

Dados profissionais, registro, e-mail, telefone. Vínculo opcional com usuário do sistema via `user_id` (UNIQUE quando presente). Serviços habilitados — não implementado no MVP (qualquer fisio pode qualquer serviço). Contratos de remuneração completos virão em TASK 007.

Campos de remuneração de referência (TASK 003): `valor_turno` (NUMERIC(10,2), default 70.00) e `percentual_consulta` (0–100, default 0). Snapshotados em `turnos_escala.valor_turno_snapshot` e `consultas.percentual_snapshot` no momento da alocação/atribuição; alterar os valores de referência não afeta registros anteriores.

### Service (`servicos`) — implementado (TASK 002)

Tipo de atendimento, duração padrão (`duracao_minutos` 1–480), preço (`NUMERIC(10,2)`), situação (`ativo`). Nome UNIQUE.

### CompensationContract

Regra de remuneração do fisioterapeuta com modalidade, parâmetros e vigência.

## Escala e agenda

### ShiftDefinition

Enum fixo `turno`: `manha` (07:00–13:00 inclusivo), `tarde` (13:01–20:00 inclusivo), `noite` (reservado — não usado hoje). Função helper `turno_do_horario(timestamptz) → turno` (SQL) e `turnoDoHorario(iso)` (TS, timezone America/Sao_Paulo). Range revisto na TASK 007; `noite` fica no enum pra não quebrar código mas não é alcançado pela função.

### TurnoEscala (`turnos_escala`) — implementado (TASK 003)

Alocação de um fisioterapeuta em um turno fixo (manha/tarde/noite) de um dia específico. UNIQUE(`fisioterapeuta_id`, `data`, `turno`) impede duplicata. Carrega `valor_turno_snapshot` congelado pelo trigger `aplicar_snapshot_valor_turno` no momento da criação. RPC `copiar_turnos_semana(origem, destino)` duplica a escala de uma semana em um clique.

### HistoricoMudancaTurno (`historico_mudancas_turno`) — implementado (TASK 003)

Trilha append-only de criação/remoção de turnos. Enum `tipo_mudanca_turno`: `criacao`, `remocao`. Escrita exclusiva via trigger `SECURITY DEFINER`. `REVOKE UPDATE, DELETE` para todos roles aplicacionais.

### Availability

Disponibilidade do profissional fora ou dentro de escala remunerada. No MVP, a disponibilidade efetiva é derivada de `turnos_escala`.

### Appointment (`consultas`) — implementado (TASK 002, estendido na TASK 003)

Consulta com `paciente_id`, `servico_id`, `fisioterapeuta_id` (nullable — pode nascer sem fisio), `inicio_em`, `fim_em` (`timestamptz`), `status` (enum `status_consulta`: agendada, confirmada, concluida, cancelada, falta), `observacoes`, `preco_cobrado` (snapshot do preço do serviço no momento do agendamento), `concluida_em`/`cancelada_em` (preenchidos por trigger). Invariantes garantidas pelo banco: `fim_em > inicio_em`, concluída exige fisio, EXCLUDE constraint impede sobreposição do mesmo fisio em status não terminal.

Campos de repasse (TASK 003): `modalidade_repasse` (enum `modalidade_repasse`: `turno` | `percentual` | NULL) e `percentual_snapshot` (preenchido quando `modalidade=percentual`, nulo caso contrário). Trigger `validar_modalidade_turno` bloqueia `modalidade=turno` sem turno escalado correspondente. Default inteligente aplicado pela action: fisio escalado no turno → `turno`; fora → `percentual`.

### AppointmentStatusHistory (`historico_mudancas_consulta`) — implementado (TASK 002, estendido na TASK 003)

Trilha append-only de mudanças em consultas. Enum `tipo_mudanca_consulta`: `criacao`, `status`, `remarcacao`, `atribuicao_fisio`, `modalidade_repasse` (adicionado na TASK 003). Escrita exclusivamente via trigger `SECURITY DEFINER`. `REVOKE UPDATE, DELETE` para todos roles aplicacionais.

## Pacotes

### SessionPackage (`pacotes_sessao`) — implementado (TASK 004)

Agrupador de N consultas para o mesmo paciente + serviço. Campos: `quantidade_total`, `preco_por_sessao` (snapshot do serviço no momento da criação), `fisioterapeuta_id` opcional (padrão para todas as sessões), `observacao`. Imutável após criação — nenhum UPDATE permitido via RLS; nunca deletado (ON DELETE RESTRICT). Vínculo com consultas via `consultas.pacote_id` (nullable). Triggers garantem: `vinculadas (status não terminal) ≤ quantidade_total`, `preco_cobrado = preco_por_sessao` no insert, bloqueio de edição de preço em consulta vinculada.

Status derivado via função pura `calcularStatusPacote` (TS, não SQL): `ativo` enquanto há vinculadas em andamento, `concluido` quando todas as `quantidade_total` sessões foram concluídas, `encerrado` quando todas vinculadas terminais sem completar o total.

### PackageSessionAllocation — descontinuado

A tabela separada foi descartada em favor de link direto via `consultas.pacote_id`. Consumo é derivado de `status = 'concluida'`; não há tabela de alocação explícita.

## Financeiro

### Charge (`cobrancas`) — implementado (TASK 005)

Obrigação financeira criada automaticamente ao inserir consulta (trigger `trg_criar_cobranca_na_consulta`). Carrega `valor` snapshot do `preco_cobrado` da consulta. Status derivado via função `status_da_cobranca(id)`: `aberta`, `parcial`, `quitada`, `cancelada`. UNIQUE por `consulta_id` (1 consulta ↔ 1 cobrança). Cancelamento espelha-se via `cancelada_em`.

### Payment (`pagamentos`) — implementado (TASK 005)

Entrada financeira. Campos: `paciente_id`, `valor_total`, `meio` (`pix`|`cartao`), `recebido_em`, `observacao`, `status` (`ativo`|`estornado`). Registrada manualmente pela recepção. Pode ser antecipada, posterior ou simultânea à consulta.

### PaymentAllocation (`alocacoes_pagamento`) — implementado (TASK 005)

Vínculo N:M entre pagamentos e cobranças com `valor_alocado`. UNIQUE(pagamento_id, cobranca_id). Triggers garantem: soma(alocações do pagamento) ≤ valor_total; soma(alocações da cobrança) ≤ valor da cobrança; não aloca pagamento estornado nem cobrança cancelada.

### Refund (`estornos_pagamento`) — implementado (TASK 005)

Reversão de pagamento. Append-only (`REVOKE UPDATE, DELETE`). UNIQUE por `pagamento_id`. Trigger ao inserir estorno marca pagamento como `estornado`.

### FinancialAudit (`historico_mudancas_financeiro`) — implementado (TASK 005)

Trilha append-only de criação de cobranças, pagamentos, alocações e estornos. Trigger `SECURITY DEFINER`. `REVOKE UPDATE, DELETE` para todos roles aplicacionais.

### PayoutAccrual

Valor devido ao fisioterapeuta e sua origem: turno, consulta percentual ou ajuste.

### PayoutClosing

Fechamento mensal por profissional, com totais, itens e estado.

## Clínico e fiscal

### MedicalRecord (`prontuarios`) — implementado (TASK 006)

Prontuário longitudinal do paciente. 1:1 paciente_id (UNIQUE). Corpo em Markdown texto livre (max 50.000 chars). Nasce automaticamente vazio ao inserir paciente (trigger `criar_prontuario_na_insercao_paciente`). Imutável no sentido "nunca deletado" (ON DELETE RESTRICT + RLS DELETE negada). Edição livre com histórico append-only em `historico_mudancas_prontuario`.

### ClinicalNote (`evolucoes`) — implementado (TASK 006)

Evolução por consulta concluída. 1:1 consulta_id (UNIQUE). Nasce automaticamente vazia quando consulta vira `concluida` (trigger idempotente). Soft-delete via `removido_em` + motivo. Edição livre pelo autor (ou gestor/admin) com histórico append-only (`historico_mudancas_evolucao` com `acao` = editou/removeu/restaurou).

### MedicalReadAudit (`eventos_leitura_prontuario`) — implementado (TASK 006)

Trilha LGPD de leitura. Toda server query de leitura do prontuário insere row (`prontuario_id`, `leitor_id`, `lido_em`). Append-only (REVOKE UPDATE, DELETE). Preparação pra TASK futura "relatório LGPD de acesso".

## Repasse mensal — implementado (TASK 007)

### PayoutConfig (`configuracoes_repasse`)

Alíquotas e valor de turno vigentes a partir de uma data. `vigente_desde` UNIQUE. Nova vigência = novo registro (REVOKE UPDATE, DELETE). Seed inicial: `valor_turno_default=70, imposto_pct=14.33, taxa_cartao_pct=7.50`.

### PayoutClosing (`fechamentos_repasse`)

Fechamento mensal por fisio. `UNIQUE(fisioterapeuta_id, mes, ano)`. Status: `aberto` → `fechado` (one-way). Totais calculados pela RPC `calcular_fechamento_repasse`. INSERT/UPDATE/DELETE revogado para authenticated — mutação só via RPC SECURITY DEFINER.

### PayoutItem (`itens_repasse`)

Linhas do fechamento. Tipo `turno` (origem_turno_id) ou `percentual` (origem_consulta_id). Snapshot: `imposto_pct_snap`, `taxa_cartao_pct_snap`, `percentual_master_snap`. Append-only (REVOKE UPDATE, DELETE). Alíquota usada = vigente na data `concluida_em` da consulta.

### PayoutAdjustment (`ajustes_fechamento`)

Correções pós-fechamento, nunca editam fechamento. Valor positivo (ajuste a maior) ou negativo (estorno). Motivo obrigatório. Append-only (REVOKE UPDATE, DELETE).

### Dono do paciente — colunas em `pacientes` (TASK 007 + renomeado em TASK 008)

- `fisioterapeuta_dono_id` (uuid, nullable até preenchimento retroativo completo via importação da TASK 008; depois vira NOT NULL). FK ON DELETE RESTRICT. **Nome antigo em TASK 007**: `fisioterapeuta_master_id` — renomeado em TASK 008 porque o dono do paciente pode ser qualquer fisio (sócio ou não), não só um "master".
- `percentual_dono` (numeric(5,2), default 60.00, 0–100). Configurável no cadastro do paciente. **Nome antigo**: `percentual_master`.

Snapshot é feito pela função `fechamento_do_mes` **na leitura** (TASK 008), substituindo a lógica anterior de persistir snapshot em `itens_repasse`.

## Papéis em um ciclo clínico (TASK 008)

Três papéis distintos, representados por três campos diferentes — nunca um só campo pra representar tudo:

| Papel | Significado | Campo |
|---|---|---|
| **Dono comercial** | Fisio responsável pelo paciente; recebe o percentual | `pacientes.fisioterapeuta_dono_id` |
| **Atendente** | Fisio que efetivamente realizou a consulta | `consultas.fisioterapeuta_id` |
| **Fisio de turno** | Fisio escalado no turno; recebe fixo por presença | `turnos_escala.fisioterapeuta_id` |

Um fisio pode acumular os três papéis ao mesmo tempo numa mesma consulta (atende seu próprio paciente no seu próprio turno) — recebe pelos três motivos independentes.

### InvoiceRecord

Controle da nota fiscal emitida externamente.

### ReimbursementReport

Registro da geração de relatório para reembolso.

## Auditoria

### AuditEvent

Ator, ação, entidade, instante, correlação e metadados minimizados.

## Invariantes iniciais

- Uma consulta concluída possui um e somente um fisioterapeuta.
- Um horário não pode produzir conflito para o mesmo fisioterapeuta.
- Uma consulta não pode consumir mais de uma unidade de pacote.
- Consulta não concluída não consome pacote.
- Total alocado de um pagamento não pode superar seu valor disponível.
- Repasse percentual não pode superar a base recebida elegível.
- Presença de turno não pode gerar dois repasses para a mesma alocação.
- Fechamento não pode perder os itens e parâmetros usados no cálculo.
- Registros financeiros e clínicos não são removidos para corrigir histórico; usam reversão ou nova versão.
- Alocação de pagamento não excede valor_total do pagamento nem valor da cobrança (trigger).
- Pagamento estornado não aceita novas alocações (trigger).
- Edição de `preco_cobrado` da consulta é bloqueada se há alocação ativa (trigger).
- Preço de consulta vinculada a pacote vem do snapshot do pacote; não é editável (trigger).
- Pacote nunca é editado nem deletado (imutabilidade garantida por RLS + ON DELETE RESTRICT).
- Vinculadas em status não terminal nunca excedem `quantidade_total` do pacote (trigger).
- Prontuário e evolução nunca são deletados; soft-delete e histórico garantem rastreabilidade clínica.
- Edição de prontuário/evolução sempre carimba corpo anterior em histórico append-only.
- Fisioterapeuta só acessa prontuário de paciente com quem tem/teve consulta.
