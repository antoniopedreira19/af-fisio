# Estratégia de testes

## Objetivo

Provar as regras críticas do domínio e os fluxos usados diariamente pela clínica.

## Camadas

### Unitários

- transições de status;
- consumo de pacote;
- cálculo de repasses;
- alocação de pagamentos;
- períodos e vigência de contratos;
- validações de conflito.

### Integração

- constraints e transações do banco;
- autorização;
- criação e remarcação de consultas;
- pagamentos e alocações;
- geração de itens de repasse;
- fechamento mensal.

### E2E

- login e operação diária da secretária;
- consulta avulsa completa;
- pacote comprado e consumido;
- prontuário pelo fisioterapeuta;
- fechamento mensal pelo gestor.

### Segurança

- acesso sem autenticação;
- acesso por papel incorreto;
- acesso a prontuário não autorizado;
- alteração de IDs e referências no request;
- tentativa de dupla alocação e repetição de mutações;
- ausência de vazamento sensível em erros e logs.

### Performance

- abertura da agenda do dia;
- mudança de data;
- busca de paciente;
- registro de pagamento;
- abertura do fechamento mensal.

## Comando unificado

Quando a aplicação for criada, `npm run validate` deve executar os checks locais obrigatórios. O CI deve executar o mesmo contrato em ambiente limpo.
