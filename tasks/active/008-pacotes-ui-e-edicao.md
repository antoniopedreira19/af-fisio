# TASK 008 — Pacotes: visão agrupada em Consultas + edição de preço

## Status

Entregue — aguarda smoke manual do responsável no navegador.

## Ajuste de regra descoberto durante implementação

**Toda consulta não-cancelada gera cobrança automaticamente** (trigger `trg_criar_cobranca_na_consulta`). Logo, todo pacote nasce com N cobranças. A regra "editável enquanto não houver cobrança" ficaria vazia.

Regra efetiva: **editável enquanto nenhuma cobrança do pacote tiver pagamento alocado**. Essa regra já é garantida pelo trigger `trg_bloquear_edicao_preco_com_alocacao` em `consultas` (migration de billing). A RPC `editar_preco_pacote` propaga `preco_cobrado` para cada consulta vinculada; se alguma tiver alocação ativa, o trigger aborta e a transação volta inteira.

Trigger `trg_bloquear_edicao_preco_pacote` foi flexibilizado: agora permite update quando `consultas.preco_cobrado` espelha `pacotes_sessao.preco_por_sessao`. Qualquer divergência continua bloqueada.

## Contexto

Hoje a visão agrupada do pacote (card com saldo + sessões numeradas + botão "Pagar pacote") vive na aba **Financeiro** do detalhe do paciente ([seccao-pacotes.tsx](src/app/app/pacientes/[id]/seccao-pacotes.tsx), consumida por [aba-financeiro.tsx](src/app/app/pacientes/[id]/aba-financeiro.tsx)). A aba **Consultas** lista as sessões soltas em tabela ([aba-consultas.tsx](src/app/app/pacientes/[id]/aba-consultas.tsx)), sem indicar que N delas pertencem ao mesmo pacote.

Pacote é um agrupamento operacional de consultas — o lugar natural para a visualização agrupada é a aba Consultas.

Além disso, o preço do pacote não é editável depois de criado. Pior: hoje a action [criarPacote](src/modules/packages/server/pacote-actions.ts) ignora o `preco_por_sessao` informado pelo usuário e sobrescreve com `servico.preco` ([pacote-actions.ts:100](src/modules/packages/server/pacote-actions.ts#L100)), então o campo no formulário é cosmético.

## Decisões

1. **Visão agrupada em Consultas.** A aba Consultas passa a mostrar, no topo, os pacotes do paciente como cards agrupando suas sessões. Abaixo, uma seção "Consultas avulsas" lista só as consultas sem `pacote_id`. A aba Financeiro deixa de exibir pacotes — passa a mostrar estritamente cobranças, pagamentos e créditos.
2. **Botão "Pagar pacote inteiro" migra para o card do pacote em Consultas.** Mantém a ação financeira perto da entidade; a aba Financeiro cuida só do pós-emissão (cobranças/pagamentos/créditos).
3. **Preço do pacote editável enquanto não houver cobrança emitida** para nenhuma consulta do pacote. Depois da primeira cobrança, preço vira verdade financeira e fica imutável.
4. **Edição propaga para `consultas.preco_cobrado`** de todas as sessões vinculadas (append do histórico via trigger existente de histórico de consulta). Sem essa propagação, o snapshot nas consultas ficaria defasado.
5. **`criarPacote` passa a respeitar o `preco_por_sessao` informado** no formulário em vez de sobrescrever com `servico.preco`. O preço do serviço vira sugestão (pré-preenchimento), não lei.

## Fora de escopo

- Editar `quantidade_total` (mexe com sessões já agendadas; discutir em task separada).
- Editar `fisioterapeuta_id`, `servico_id` ou `observacao` do pacote (sem demanda atual).
- Permitir edição depois da primeira cobrança (seria política diferente: recalcular cobranças abertas vs. bloquear). Fica para quando aparecer.

## Passos

### 1. Mover visão agrupada para Consultas

- [ ] Em [page.tsx](src/app/app/pacientes/[id]/page.tsx), carregar `listarPacotesDoPaciente(id)` também quando `aba === "consultas"` (hoje só carrega para `financeiro`).
- [ ] Renomear/dividir [seccao-pacotes.tsx](src/app/app/pacientes/[id]/seccao-pacotes.tsx) para um componente reutilizável (ex.: `CardPacote`) ou manter `SeccaoPacotes` e consumi-lo das duas abas durante a transição.
- [ ] Em [aba-consultas.tsx](src/app/app/pacientes/[id]/aba-consultas.tsx):
  - Receber `pacotes: PacoteExpandido[]` como prop.
  - Renderizar `SeccaoPacotes` no topo.
  - Filtrar a tabela de consultas para mostrar só `c.pacote_id === null` sob o rótulo "Consultas avulsas". Se vazio, EmptyState adequado.
- [ ] Remover `SeccaoPacotes` de [aba-financeiro.tsx](src/app/app/pacientes/[id]/aba-financeiro.tsx) e remover a carga de `pacotes` do branch `aba === "financeiro"` em `page.tsx`.
- [ ] Ajustar `AbaFinanceiroProps` (remover `pacotes`, `podePagar` se não usado mais lá).

### 2. Mover botão "Pagar pacote" junto

- [ ] Botão já vive dentro de `SeccaoPacotes` ([seccao-pacotes.tsx:90-92](src/app/app/pacientes/[id]/seccao-pacotes.tsx#L90-L92)) → vai de carona ao mover. Verificar que `podePagar` (capacidade `pagamentos.gerenciar`) continua sendo passado pela aba Consultas.

### 3. Habilitar edição de `preco_por_sessao`

- [ ] **Backend — RPC `editar_preco_pacote(p_pacote_id, p_novo_preco)`** em migration nova:
  - Guard: capacidade `pacotes.gerenciar` (via `tem_papel` ou check de JWT).
  - Validar que não existe cobrança em nenhuma consulta do pacote (`select 1 from cobrancas c join consultas co on co.id = c.consulta_id where co.pacote_id = p_pacote_id`).
  - Se existir → `raise exception 'pacote_com_cobranca'`.
  - Atualizar `pacotes_sessao.preco_por_sessao`.
  - Atualizar `consultas.preco_cobrado` para todas as `consultas` com `pacote_id = p_pacote_id`.
  - Ajustar o trigger `trg_bloquear_edicao_preco_pacote` ([migration 20261008200000](supabase/migrations/20261008200000_pacotes_sessao.sql#L115-L128)) para **permitir** a edição quando o novo `preco_cobrado` é igual ao `preco_por_sessao` corrente do pacote (verdade do pacote = verdade da consulta vinculada). Alternativa: `set local session_replication_role = replica` dentro da RPC, se o trigger for mais complexo de ajustar.
  - Trigger de histórico de consulta captura naturalmente a mudança.
- [ ] **Action `editarPrecoPacote`** em [pacote-actions.ts](src/modules/packages/server/pacote-actions.ts): autorizar `pacotes.gerenciar`, validar Zod (`z.number().positive()`), chamar RPC, mapear erro `pacote_com_cobranca` para `estado_invalido` com mensagem amigável, `revalidatePath` do detalhe do paciente.
- [ ] **Fix do `criarPacote`**: substituir `p_preco_por_sessao: servico.preco` ([pacote-actions.ts:100](src/modules/packages/server/pacote-actions.ts#L100)) por `p_preco_por_sessao: dados.preco_por_sessao`. Garantir que o schema Zod já exige `preco_por_sessao` positivo (verificar [pacote-schema.ts](src/modules/packages/domain/pacote-schema.ts)).
- [ ] **UI — Dialog "Editar preço do pacote"** no card em Consultas, ao lado de "Pagar pacote inteiro":
  - Só aparece se `podeGerenciar` (capacidade `pacotes.gerenciar`) **E** `p.sessoes` não tem nenhuma cobrança associada.
  - Como a presença de cobrança não está em `PacoteExpandido` hoje, expor `tem_cobranca: boolean` no `expandir()` de [pacote-queries.ts](src/modules/packages/server/pacote-queries.ts) (adicionar `cobrancas:cobrancas!cobrancas_consulta_id_fkey (id)` no select das sessões ou query separada).
  - Form: input de preço (pré-preenchido com o atual), botão "Salvar". Sonner no sucesso. Mensagem clara no erro `pacote_com_cobranca`.

### 4. Validação

- [ ] `npm run validate` (lint, typecheck, testes, build).
- [ ] Teste unitário para a regra "editável sem cobrança" no domain (função pura `podeEditarPrecoPacote({ temCobranca })`).
- [ ] Advisors Supabase pós-migration: zero ERROR novo.
- [ ] Smoke manual (responsável):
  - Criar pacote de 5 sessões com preço customizado (diferente do serviço) → verifica que `preco_por_sessao` salvo é o informado, não o do serviço.
  - Editar preço do pacote antes de emitir cobrança → preço no card e nas consultas atualiza.
  - Emitir cobrança em uma consulta do pacote → tentar editar preço → erro amigável.
  - Abrir aba Consultas → cards de pacote no topo com saldo e sessões; tabela abaixo só com avulsas.
  - Abrir aba Financeiro → não aparece mais nada de pacote; só cobranças/pagamentos/créditos.
  - Fisio sem `pacotes.gerenciar` → não vê botão "Editar preço".

## DoD

- Ver Consultas do paciente mostra pacotes agrupados no topo e consultas avulsas abaixo.
- Financeiro não mostra mais pacotes.
- `criarPacote` respeita o preço do formulário.
- `editarPrecoPacote` funciona enquanto não houver cobrança; bloqueia depois com mensagem clara.
- Trigger de histórico de consulta captura as mudanças de `preco_cobrado` causadas pela edição do pacote.
- `docs/features/pacotes-de-sessao.md` atualizado (regra de edição, local da visão agrupada).
- `docs/data-model.md` sem mudança (apenas semântica de trigger muda; mencionar no feature doc).
- ADR novo **só se** o trigger `trg_bloquear_edicao_preco_pacote` tiver sua regra flexibilizada (decisão de produto: preço do pacote é mutável até a 1ª cobrança).

## Riscos

- **Trigger de bloqueio**: ajustar errado pode permitir mudança de `preco_cobrado` fora da RPC. Mitigar: a nova condição do trigger exige que o valor novo coincida com `pacotes_sessao.preco_por_sessao` do mesmo pacote no momento do update — qualquer outro caminho continua bloqueado.
- **Cobrança parcial**: hoje só checamos existência. Se amanhã existir cobrança zerada/cancelada, a regra pode ser confusa. Decidir: "cobrança existente" significa qualquer registro em `cobrancas` com consulta do pacote, independente de status. Simples e conservador.
- **Aba Consultas vira pesada**: carregar pacotes + consultas numa aba só. Hoje `listarPacotesDoPaciente` já roda com `SELECT_EXPANDED` denso; verificar tempo em pacientes com muitos pacotes.

## Próxima ação

Aprovação do responsável → implementar passos 1 → 2 → 3 → 4 em ordem.
