# ADR-0001 — Monólito modular full-stack

## Status

Aceito.

## Contexto

O MVP possui regras transacionais fortemente relacionadas: agenda, pacote, pagamento, prontuário e repasse. Separar serviços precocemente aumentaria as fronteiras, a latência e a complexidade operacional.

## Decisão

Começar com uma aplicação full-stack organizada como monólito modular e banco PostgreSQL.

## Consequências

- Entrega inicial mais rápida e consistente.
- Transações e testes de integração mais simples.
- Menor risco de divergência entre contratos de front-end e back-end.
- Módulos precisam manter limites explícitos para evitar acoplamento descontrolado.
- Serviços poderão ser extraídos futuramente apenas com evidência de necessidade.

## Pendência

Escolher e registrar framework web, autenticação, acesso ao banco, hospedagem e observabilidade.
