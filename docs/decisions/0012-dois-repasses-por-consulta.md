# ADR-0012 — Dois repasses por consulta concluída (supera ADR-0007)

## Status

Aceito em 2026-10-19.

## Contexto

ADR-0007 descreveu "modalidade de repasse por consulta" como `turno` **ou** `percentual` — assumindo que o pagamento ao fisio por uma consulta é mutuamente exclusivo. Conversa com o responsável em 2026-10-19 revelou que a realidade da clínica é diferente:

- Cada paciente tem um **fisioterapeuta master** (dono) que recebe uma porcentagem (tipicamente 60%; 50% em caso de indicação) sobre o líquido de **todas** as consultas desse paciente, independente de quem atender.
- Cada **turno escalado** paga um valor fixo (R$ 70 default) a quem está escalado, independente de atender ou não.

Ou seja: toda consulta concluída gera **dois repasses independentes e simultâneos** — pagam por motivos diferentes (ser dono do paciente × estar disponível no turno). Mesmo quando o master atende o próprio paciente no próprio turno, ele acumula os dois pagamentos.

Além disso, o repasse master é calculado sobre o **líquido** da consulta, descontados impostos (14,33%) e taxa de cartão (7,5%).

## Decisão

Cada consulta concluída gera dois tipos de item de repasse ao fechar o mês:

- **Item `turno`**: para quem estava escalado no turno em que a consulta ocorreu. Valor = `turnos_escala.valor_turno_snapshot`. Pago uma vez por turno escalado, independente de quantas consultas rolaram.
- **Item `percentual`**: para `pacientes.fisioterapeuta_master_id`. Valor = `preco_cobrado × (1 − imposto_pct/100 − taxa_cartao_pct/100) × percentual_master/100`.

Alíquotas vivem em `configuracoes_repasse` com vigência; a alíquota usada é a vigente **na data de conclusão da consulta**. O percentual do master é o `pacientes.percentual_master` no momento do recálculo (v1 — não há snapshot por consulta ainda).

## Alternativas rejeitadas

- **Manter ADR-0007** (modalidade por consulta como OR): não bate com a prática — o master merece o percentual mesmo quando outro fisio atende, e o escalado merece o turno mesmo sem consultas.
- **Soma simultânea sem master** (fisio escalado sempre recebe turno + % de tudo que atende): não cobre indicação entre fisios, e paga percentual ao atendente em vez do dono do paciente.
- **Modalidade no fisio** (fisio é "turno" OU "percentual"): mesma falha da ADR-0007 em casos de atendimento por indicação.

## Consequências

- `pacientes` ganha `fisioterapeuta_master_id` (NOT NULL após preenchimento) e `percentual_master` (default 60).
- `configuracoes_repasse` guarda alíquotas por vigência.
- `fechamentos_repasse` é imutável; `itens_repasse` append-only; ajustes posteriores viram `ajustes_fechamento`.
- `consultas.modalidade_repasse` e `consultas.percentual_snapshot` ficam como colunas legadas — não são lidas no cálculo do fechamento. Podem ser removidas numa limpeza pré-produção.
- `fisioterapeutas.percentual_consulta` perde função operacional (substituído por `pacientes.percentual_master`). Mantido como referência histórica.
- v1 limitação: mudança de master no meio do mês afeta recálculo (o master vigente no momento do cálculo recebe tudo). v2 virá com `consultas.master_id_na_conclusao` snapshotada por trigger.
- TASK 007 implementa a mudança completa (migrations, RPC, UI).
