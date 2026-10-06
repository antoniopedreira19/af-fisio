# AF Fisio

Sistema operacional e financeiro para uma clínica de fisioterapia particular.

O produto organizará pacientes, fisioterapeutas, escalas, consultas avulsas, pacotes de sessões, pagamentos, prontuários e repasses mensais.

## Estado atual

O projeto está na fase de fundação e especificação. Ainda não existe aplicação executável.

## Documentação inicial

- `docs/product.md`: visão, usuários, MVP e limites.
- `docs/domain-rules.md`: regras de negócio confirmadas e pendências.
- `docs/architecture/overview.md`: direção arquitetural.
- `docs/data-model.md`: modelo conceitual inicial.
- `docs/security/security-context.md`: riscos e controles mínimos.
- `docs/testing.md`: estratégia de validação.
- `docs/critical-flows.md`: fluxos que não podem regredir.
- `tasks/active/001-project-foundation.md`: estado da primeira tarefa.

## Princípio de desenvolvimento

Cada entrega deve formar uma fatia vertical verificável, atravessando interface, regra de negócio, persistência, autorização e testes quando aplicável.
