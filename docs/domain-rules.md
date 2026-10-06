# Regras de domínio

## Consultas

- Cada consulta possui exatamente um fisioterapeuta responsável antes de ser concluída.
- Uma consulta pode ser avulsa ou vinculada a uma sessão de pacote.
- Uma consulta pode ser agendada sem fisioterapeuta e atribuída posteriormente pela secretária.
- Uma consulta pode nascer vinculada a um fisioterapeuta específico.
- O mesmo fisioterapeuta não pode atender duas consultas simultâneas.
- Status operacionais: agendada, confirmada, concluída, cancelada, falta. Remarcar é mudança de data registrada no histórico, não um status.
- Cancelamento e falta não geram cobrança automática.

## Escala e turnos

- A secretária monta a escala por data.
- Os horários dos profissionais podem mudar diariamente.
- A escala registra turno planejado, presença, ausência ou cancelamento.
- Profissionais remunerados por turno recebem pela presença confirmada, independentemente da quantidade de consultas.
- Consultas sem profissional devem mostrar candidatos presentes no turno, habilitados e livres no horário.
- Um profissional remunerado por percentual pode ter consultas previamente marcadas sem integrar um turno remunerado.

## Pacotes

- Pacotes podem ter qualquer quantidade de sessões acordada.
- Pacotes não possuem validade no MVP.
- Pacotes não possuem reembolso de saldo não utilizado no MVP.
- Cancelamento, falta e remarcação não consomem sessão.
- Somente uma consulta concluída consome uma sessão.
- Uma sessão pode ser transferida para outro fisioterapeuta.
- O pacote pertence ao paciente e ao serviço; cada consulta registra quem realizou a sessão.

## Cobranças e pagamentos

- O atendimento é somente particular.
- Uma cobrança pode receber vários pagamentos.
- Meios aceitos no MVP: Pix e cartão.
- O mesmo débito pode ser dividido entre Pix e cartão.
- Pagamentos podem ocorrer antecipadamente, parcialmente ou após o atendimento.
- Status financeiros devem ser derivados dos lançamentos, não digitados livremente.
- Estornos e correções devem preservar histórico.

## Remuneração e repasses

- O contrato vigente define a remuneração aplicável na data.
- Modalidades confirmadas: valor por turno e percentual sobre recebido.
- Repasse por turno nasce da presença confirmada.
- Repasse percentual depende de valor recebido e consulta concluída.
- Pacotes antecipados geram repasse conforme as sessões são concluídas.
- O fechamento de repasses é mensal.
- Fechamentos concluídos não devem ser reescritos silenciosamente; diferenças posteriores viram ajustes rastreáveis.

## Prontuário

- O fisioterapeuta tem acesso ao prontuário dos pacientes autorizados.
- Cada evolução identifica consulta, profissional, data e hora.
- Alterações clínicas relevantes devem ser rastreáveis.
- A secretária não recebe acesso clínico irrestrito apenas por operar a agenda.

## Fiscal e reembolso

- A clínica emite nota fiscal fora do sistema.
- O sistema registra situação, número, data, valor e anexo opcional da nota.
- O sistema gera relatório de atendimentos e pagamentos para pedido de reembolso.

## Decisões ainda abertas

Estas decisões bloqueiam apenas a implementação financeira definitiva:

1. Percentual calculado sobre o valor bruto recebido ou após taxa do cartão.
2. Possibilidade futura de contrato combinado: turno mais percentual.
3. Fórmula definitiva de alocação de pagamentos parciais entre sessões de um pacote.
4. Campos clínicos obrigatórios do prontuário.
5. Conteúdo e formato final do relatório de reembolso.
