# ADR-0009 — Pacote como modo de criação de consultas

## Status

Aceita em 2026-10-08.

## Contexto

TASK 004 introduz pacotes de sessão. Precisávamos decidir se pacote seria:

- Entidade de UI própria (link no sidebar, página /app/pacotes).
- Modo de criação de consultas (toggle em /app/agenda/nova).

## Decisão

Pacote é modo de criação. Toggle "Avulsa | Pacote" aparece em `/app/agenda/nova`. Não existe listagem standalone de pacotes nem link no sidebar. Visualização e pagamento acontecem no detalhe do paciente.

A tabela `pacotes_sessao` serve como agrupador: calcula saldo, permite "pagar pacote inteiro" com 1 clique, e permite auditoria futura (quais consultas vieram do mesmo tratamento).

## Alternativas descartadas

- Entidade standalone com página própria: mais código, nav polui, não reflete modelo mental da secretária ("estou agendando o tratamento do paciente").
- Pacote sem tabela, só uma lista de consultas: perde a possibilidade de pagar tudo de uma vez e dificulta reconciliação de saldo.

## Consequências

- Capacidade única `pacotes.gerenciar` (leitura implícita em `pacientes.ler`).
- Pacote é imutável (quantidade e preço snapshotados; nunca editado).
- Pacote nunca é "cancelado" — cada consulta é cancelada individualmente; pacote vira "encerrado" por derivação.
- `preco_cobrado` da consulta vinculada é forçado por trigger ao preço do pacote.
- Prepara TASK 007 (repasse mensal) para calcular rateio por sessão concluída.
