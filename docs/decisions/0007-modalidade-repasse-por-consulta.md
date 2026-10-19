# ADR-0007 — Modalidade de repasse por consulta

## Status

Superada por ADR-0012 em 2026-10-19.

## Contexto

Clínicas de fisioterapia misturam dois modelos de remuneração: fisios recebem R$ fixo por turno escalado, OU percentual sobre o valor pago na consulta, OU ambos. O caso "ambos" era inicialmente modelado como soma simultânea (fisio ganha turno + % de toda consulta), mas isso não reflete a realidade: quando o fisio está no turno, as consultas que ele faz naquele turno já estão contempladas pelo pagamento do turno — pagar % por cima seria duplicar.

## Decisão

Cada consulta carrega `modalidade_repasse` (enum `turno` | `percentual`), decidindo como aquela consulta específica paga o fisio:

- `turno`: nenhum repasse extra por essa consulta; está coberta pelo turno escalado do fisio.
- `percentual`: fisio recebe `percentual_snapshot` × `valor_pago` dessa consulta.

Default inteligente ao atribuir: se o fisio está escalado no turno que cobre o horário da consulta → `turno`; senão → `percentual`. Secretaria pode trocar manualmente, mas validação de banco impede `turno` sem turno escalado existente.

Fisio "híbrido" = fisio cujas consultas misturam `turno` e `percentual` ao longo do mês. Não existe campo "é híbrido" no fisio — é uma propriedade emergente das consultas dele.

## Alternativas rejeitadas

- **Soma simultânea** (fisio sempre recebe turno + % em tudo): duplica pagamento quando o fisio está no turno; não bate com a prática.
- **Modalidade no fisio** (fisio é "turno" OU "percentual" OU "híbrido"): não cobre caso real de "fisio escalado mas atendeu paciente fora do turno dele por favor".

## Consequências

- `fisioterapeutas` carrega apenas valores de referência (`valor_turno`, `percentual_consulta`); não há campo "modalidade atual".
- `consultas` ganha `modalidade_repasse` e `percentual_snapshot`.
- Default inteligente reduz cliques: na maioria dos casos a modalidade já vem certa.
- Validação de trigger impede `modalidade=turno` sem turno escalado — garante que fechamento mensal não vira zero por engano.
- Snapshots congelam preços: alterar `valor_turno` do fisio não afeta turnos passados; alterar `percentual_consulta` não afeta consultas passadas.
- TASK 007 (repasses) calcula: `COUNT(turnos escalados do mês)` × `valor_turno_snapshot` + `soma(consultas percentuais × percentual_snapshot × valor_pago)`.
