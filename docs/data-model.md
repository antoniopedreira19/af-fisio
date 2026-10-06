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

### Therapist (`fisioterapeutas`) — implementado (TASK 002)

Dados profissionais, registro, e-mail, telefone. Vínculo opcional com usuário do sistema via `user_id` (UNIQUE quando presente). Serviços habilitados — não implementado no MVP (qualquer fisio pode qualquer serviço). Contratos de remuneração virão em TASK 007.

### Service (`servicos`) — implementado (TASK 002)

Tipo de atendimento, duração padrão (`duracao_minutos` 1–480), preço (`NUMERIC(10,2)`), situação (`ativo`). Nome UNIQUE.

### CompensationContract

Regra de remuneração do fisioterapeuta com modalidade, parâmetros e vigência.

## Escala e agenda

### ShiftDefinition

Definição reutilizável opcional de um intervalo de turno.

### DailyShiftAssignment

Alocação de um fisioterapeuta em data e intervalo, com presença e valor aplicável.

### Availability

Disponibilidade do profissional fora ou dentro de escala remunerada.

### Appointment (`consultas`) — implementado (TASK 002)

Consulta com `paciente_id`, `servico_id`, `fisioterapeuta_id` (nullable — pode nascer sem fisio), `inicio_em`, `fim_em` (`timestamptz`), `status` (enum `status_consulta`: agendada, confirmada, concluida, cancelada, falta), `observacoes`, `preco_cobrado` (snapshot do preço do serviço no momento do agendamento), `concluida_em`/`cancelada_em` (preenchidos por trigger). Invariantes garantidas pelo banco: `fim_em > inicio_em`, concluída exige fisio, EXCLUDE constraint impede sobreposição do mesmo fisio em status não terminal.

### AppointmentStatusHistory (`historico_mudancas_consulta`) — implementado (TASK 002)

Trilha append-only de mudanças em consultas. Enum `tipo_mudanca`: criacao, status, remarcacao, atribuicao_fisio. Escrita exclusivamente via trigger `SECURITY DEFINER`. `REVOKE UPDATE, DELETE` para todos roles aplicacionais.

## Pacotes

### SessionPackage

Contratação de sessões para um paciente e serviço, incluindo quantidade e valor negociado.

### PackageSessionAllocation

Vínculo entre uma consulta e uma unidade do pacote. Somente a conclusão efetiva consome a unidade.

## Financeiro

### Charge

Obrigação financeira associada a consulta avulsa ou pacote.

### Payment

Entrada efetivamente recebida por Pix ou cartão.

### PaymentAllocation

Distribuição rastreável de um pagamento entre cobranças e bases de repasse.

### Refund / Reversal

Reversão financeira sem apagamento do lançamento original.

### PayoutAccrual

Valor devido ao fisioterapeuta e sua origem: turno, consulta percentual ou ajuste.

### PayoutClosing

Fechamento mensal por profissional, com totais, itens e estado.

## Clínico e fiscal

### MedicalRecord

Prontuário longitudinal do paciente.

### ClinicalNote

Registro clínico vinculado à consulta e ao fisioterapeuta autor.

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
