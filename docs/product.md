# Produto

## Visão

O AF Fisio será o sistema central de operação de uma clínica de fisioterapia particular. A principal operadora será a secretária, responsável por organizar escalas, pacientes, agenda, consultas, pagamentos e pendências. Fisioterapeutas acessarão sua operação e os prontuários permitidos. A gestão acompanhará repasses e resultado operacional.

## Problema

A clínica precisa relacionar corretamente:

- disponibilidade e presença dos fisioterapeutas;
- consultas avulsas e sessões de pacotes;
- recebimentos parciais e por múltiplos meios;
- remuneração por turno ou percentual;
- registros clínicos e administrativos;
- fechamento mensal e rastreabilidade.

## Usuários do MVP

### Administradora operacional

Inicialmente exercida pela secretária. Pode administrar pacientes, profissionais, serviços, escalas, agenda, cobranças, pagamentos e rotinas operacionais.

### Fisioterapeuta

Pode consultar sua agenda, acessar os prontuários autorizados e registrar a evolução dos atendimentos sob sua responsabilidade.

### Gestor

Pode consultar operação, recebimentos, repasses, fechamentos e relatórios gerenciais.

### Administrador técnico

Gerencia usuários, permissões e configurações sensíveis. Uma pessoa pode acumular papéis, mas as capacidades permanecem separadas.

## Escopo do MVP

- Autenticação e autorização por papéis.
- Cadastro de pacientes e fisioterapeutas.
- Cadastro de serviços, preços e duração.
- Contratos de remuneração com vigência.
- Escala diária por turnos variáveis.
- Presença do fisioterapeuta no turno.
- Agenda diária e semanal.
- Consultas avulsas.
- Pacotes de sessões sem validade.
- Pagamentos via Pix, cartão ou combinação dos dois.
- Pagamentos antecipados, parciais ou posteriores.
- Prontuário e evolução por consulta.
- Controle manual de nota fiscal emitida fora do sistema.
- Relatório para pedido de reembolso do paciente.
- Repasse por turno ou percentual.
- Fechamento mensal de repasses.
- Painel operacional e financeiro.
- Histórico de alterações críticas.

## Fora do MVP

- Inteligência artificial em runtime.
- WhatsApp e mensagens automáticas.
- Convênios.
- Múltiplas unidades ou salas.
- Emissão automática de nota fiscal.
- Integração bancária ou com adquirentes.
- Aplicativo móvel nativo.
- Portal do paciente.
- Controle de despesas além dos repasses.

## Resultado financeiro inicial

No MVP, o resultado gerencial será:

```text
valor recebido dos pacientes - repasses aos fisioterapeutas
```

Taxas, impostos e demais despesas não serão controlados nesta fase.

## Critérios de sucesso do MVP

- A secretária consegue operar um dia completo sem planilha paralela.
- Não existem conflitos silenciosos de agenda.
- Uma consulta nunca possui mais de um fisioterapeuta responsável.
- Sessões não concluídas não reduzem o saldo de pacotes.
- Pagamentos e repasses são rastreáveis até sua origem.
- O fechamento mensal pode ser reproduzido e auditado.
- Fisioterapeutas acessam somente os dados clínicos autorizados.
