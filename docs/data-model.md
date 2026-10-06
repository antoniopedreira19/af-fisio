# Modelo de dados conceitual

Este documento descreve entidades e invariantes. Nomes físicos e detalhes de implementação serão definidos no schema.

## Identidade

### User

Conta autenticada e seu estado.

### Role / Permission

Capacidades administrativas, clínicas, financeiras e técnicas atribuídas ao usuário.

## Pessoas e serviços

### Patient

Dados cadastrais, contato, documentos e situação do paciente.

### Therapist

Dados profissionais, registro, serviços habilitados e vínculo com usuário.

### Service

Tipo de atendimento, duração padrão, preço avulso e situação.

### CompensationContract

Regra de remuneração do fisioterapeuta com modalidade, parâmetros e vigência.

## Escala e agenda

### ShiftDefinition

Definição reutilizável opcional de um intervalo de turno.

### DailyShiftAssignment

Alocação de um fisioterapeuta em data e intervalo, com presença e valor aplicável.

### Availability

Disponibilidade do profissional fora ou dentro de escala remunerada.

### Appointment

Consulta com paciente, serviço, início, fim, profissional responsável, origem e status.

### AppointmentStatusHistory

Histórico imutável das transições relevantes da consulta.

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
