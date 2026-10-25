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

- Todo paciente possui um **dono comercial** (`pacientes.fisioterapeuta_dono_id`) — pode ser qualquer fisio, não só sócio.
- Cada consulta concluída gera dois tipos de repasse independentes:
  - **Dono do paciente**: percentual configurado no cadastro (`pacientes.percentual_dono`) × valor **efetivamente recebido** da consulta, descontando imposto e taxa de cartão. Default 60% (ex.: fisio sócio), 50% comum para fisio normal que trouxe o paciente — mas é digitável no cadastro.
  - **Fisio escalado no turno**: valor fixo por turno trabalhado (default R$ 70), independente de quantas consultas rolaram. Nasce da presença escalada.
- O **atendente** da consulta (`consultas.fisioterapeuta_id`) pode ser diferente do dono do paciente — a remuneração dele vem do turno em que estava escalado, não da consulta em si.
- Base de cálculo = **valor recebido** (soma das alocações ativas de pagamento à cobrança da consulta), não o `preco_cobrado` teórico. Se cobrou R$ 200 e recebeu R$ 150 por desconto, calcula sobre 150.
- Taxa de cartão aplicada **proporcionalmente** ao valor recebido em cartão (zero se foi PIX).
- Imposto 14,33% sobre o valor recebido total (todos os meios de pagamento).
- Fechamento mensal é uma **visualização dinâmica**: lista as consultas feitas no mês com status operacional (feita/não feita) e financeiro (paga/não paga). Repasses são calculados on-the-fly a partir do estado atual. Não há "fechar mês".
- Consulta feita em outubro paga em novembro aparece no fechamento de **outubro** (mês da realização). Se nunca é paga, aparece listada mas sem valor de repasse.
- Correções são feitas na origem (edita o valor pago da consulta, estorna o pagamento, etc.) — não há tabela de "ajustes manuais".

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

Estas decisões ainda estão em aberto:

1. Campos clínicos obrigatórios do prontuário.
2. Conteúdo e formato final do relatório de reembolso.

Decisões **resolvidas** em 25/10/2026:
- Percentual = sobre o valor líquido (bruto − imposto 14,33% − taxa cartão proporcional).
- Taxa de cartão incide **só sobre a parte paga em cartão** (proporcional).
- Imposto 14,33% incide em tudo que entrou.
- Repasse ao dono absorve os descontos proporcionalmente.
- Pacote: cada sessão gera repasse no mês em que foi concluída, se paga.
