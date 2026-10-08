# TASK 004 — Pacotes de sessão

Data: 2026-10-08
Autor: brainstorming com responsável do produto
Status: aprovada (pendente revisão humana do arquivo)

## Objetivo

Permitir que a recepção crie **várias consultas de uma vez** para o mesmo paciente agrupadas sob um pacote, com preço fixo por sessão (snapshot do serviço). Pacote é um agrupador — não uma seção de UI própria. Fluxo de criação vive em `/app/agenda/nova` com toggle **"Avulsa | Pacote"**. Visualização e pagamento acontecem no detalhe do paciente.

## Fora de escopo

- Desconto por volume (sem desconto no MVP).
- Validade do pacote (sem expiração).
- Reembolso de saldo não utilizado (sem reembolso).
- Pacote vazio como abstração (não existe; pacote nasce com N consultas já marcadas).
- Página standalone de listagem de pacotes.
- Link "Pacotes" no sidebar.
- Transferência de sessão entre pacotes.

## Decisões-chave

### D1 — Pacote é modo de criação de consultas, não seção de UI própria

**Motivo:** o modelo mental da secretária é "paciente comprou tratamento, vou marcar as sessões". Pacote é um agrupador que permite calcular saldo e pagar tudo de uma vez, mas não merece navegação própria. O toggle em "Nova consulta" (Avulsa | Pacote) expressa isso diretamente.

### D2 — Bulk schedule obrigatório, com gerador por recorrência + edição individual

**Motivo:** 90% dos pacotes seguem padrão fixo (`[ter, qui] às 15h × 5`), mas sempre tem o paciente que precisa ajustar uma data específica. Gerador recorrente resolve o padrão; cada linha gerada fica editável antes de confirmar.

### D3 — Fisioterapeuta opcional no pacote

**Motivo:** quando o paciente já tem fisio de referência, secretária preenche uma vez e as N sessões herdam. Quando o fisio ainda será definido (comum em primeira avaliação), ela deixa vazio e atribui depois sessão a sessão. Mesmo campo, dois cenários sem fricção.

### D4 — Preço snapshotado no pacote; consulta herda via trigger

**Motivo:** alterar `servico.preco` depois não pode afetar pacote em andamento. Trigger força `consulta.preco_cobrado = pacote.preco_por_sessao` no insert. Impede divergência silenciosa.

### D5 — Pagamento separado da criação

**Motivo:** criar o pacote e cobrar são decisões diferentes. Criação só cria pacote + N consultas (TASK 005 já cria N cobranças automaticamente via trigger). Pagamento acontece via botão **"Pagar pacote inteiro"** no detalhe do paciente, que pré-preenche o dialog existente de `registrarPagamento` com todas as cobranças abertas do pacote.

### D6 — Cancelamento é por consulta, não por pacote

**Motivo:** pacote nunca é cancelado inteiro. Secretária cancela sessão a sessão (fluxo TASK 005 já cobre cancelamento com pagamento). Pacote vira "encerrado" por derivação quando todas as vinculadas estão em status terminal sem completar o total.

## Modelo de dados

```
pacotes_sessao
├── id uuid PK
├── paciente_id uuid FK → pacientes ON DELETE RESTRICT
├── servico_id uuid FK → servicos ON DELETE RESTRICT
├── fisioterapeuta_id uuid FK → fisioterapeutas NULL (opcional)
├── quantidade_total int CHECK > 0
├── preco_por_sessao numeric(10,2) CHECK > 0
├── observacao text NULL
├── criado_em, atualizado_em
├── criado_por, atualizado_por

consultas (TABELA EXISTENTE — adicionar coluna)
├── ...campos existentes
├── pacote_id uuid FK → pacotes_sessao NULL (ON DELETE RESTRICT)
```

### Invariantes garantidas no banco

| Invariante | Mecanismo |
|---|---|
| `quantidade_total > 0`, `preco_por_sessao > 0` | CHECK |
| `vinculadas (status não terminal) ≤ quantidade_total` | Trigger `validar_capacidade_pacote` BEFORE INSERT OR UPDATE em consultas |
| `consulta.preco_cobrado = pacote.preco_por_sessao` quando `pacote_id` preenchido | Trigger `aplicar_preco_pacote` BEFORE INSERT em consultas |
| Edição de `preco_cobrado` em consulta vinculada bloqueada | Trigger `bloquear_edicao_preco_pacote` BEFORE UPDATE em consultas |
| Deleção de pacote com consultas vinculadas | ON DELETE RESTRICT + RLS DELETE negado |
| Pacote nunca é editado após criação (quantidade e preço imutáveis) | RLS UPDATE negado |

### Status derivado do pacote (query, não coluna)

| Status | Condição |
|---|---|
| `ativo` | ≥ 1 consulta vinculada em status não terminal |
| `concluido` | `vinculadas = quantidade_total` E todas concluídas |
| `encerrado` | `vinculadas < quantidade_total` E todas vinculadas em status terminal |

### Saldo do pacote (query)

```
vinculadas = count consultas com pacote_id = X e status NOT IN ('cancelada', 'falta')
disponivel = quantidade_total − vinculadas
concluidas = count consultas com pacote_id = X e status = 'concluida'
```

## Fluxo de criação (bulk schedule)

Nova consulta `/app/agenda/nova` ganha toggle no topo:

```
[ Avulsa ] [ Pacote ]
```

### Modo Avulsa
Formulário atual. Nenhuma mudança.

### Modo Pacote
Formulário expande em 4 seções:

**1. Dados básicos**
- Paciente (select com busca)
- Serviço (snapshotam `preco_por_sessao`)
- Fisioterapeuta (opcional)
- Quantidade de sessões (int)

**2. Gerador de datas**
- Dias da semana (checkboxes seg/ter/qua/qui/sex/sáb)
- Horário (um só)
- Data de início
- Botão **"Gerar datas"** → preenche a seção 3

**3. Lista de sessões (editável)**
- Linha por sessão com data e hora individualmente editáveis
- + / X pra adicionar/remover linhas
- Total de linhas tem que bater com `quantidade_total`
- Validação em tempo real:
  - Data no passado → aviso amarelo "data retroativa" (permite)
  - Conflito com outra consulta do mesmo fisio → aviso vermelho (bloqueia)

**4. Resumo**
- "N sessões × R$ X = R$ Y"
- Botão primário **"Criar pacote e sessões"**
- Botão secundário **"Cancelar"**

### Transação no servidor
1. Insert em `pacotes_sessao` → `pacote_id`.
2. Insert N linhas em `consultas` com `pacote_id = X`, `preco_cobrado = preco_por_sessao`, demais campos preenchidos.
3. Triggers TASK 005 criam N cobranças automaticamente.
4. Rollback na primeira falha (conflito EXCLUDE). Mensagem clara "Sessão N conflitou — ajuste e tente de novo".
5. Idempotency key previne dupla criação.
6. Após sucesso: toast "N sessões criadas" + redireciona pra agenda do dia da primeira sessão.

## Visualização

### Agenda — ícone de pacote
- Lista e calendário: ícone `Package` do lucide, pequeno, no bloco da consulta, quando `pacote_id` preenchido.
- Hover: "Sessão M/N do pacote de [serviço]".

### Detalhe do paciente — nova seção "Pacotes em andamento"
Posição: abaixo de "Histórico de consultas".

Card por pacote:
- Serviço, fisio padrão (ou "variados"), saldo (`3/5 restantes`), valor total, valor pago, status.
- Lista das sessões vinculadas (clicáveis → detalhe da consulta).
- Botão primário **"Pagar pacote inteiro"**:
  - Abre o `DialogRegistrarPagamento` existente (TASK 005).
  - Pré-preenche `valor_total = soma(cobranças abertas do pacote)`.
  - Pré-preenche `alocacoes` com uma linha por cobrança aberta.
  - Secretária só confirma meio/data e clica Registrar.
  - Com 1 clique quita o pacote inteiro.

### Zero página de pacote standalone
- Sem `/app/pacotes/[id]`.
- Sem `/app/pacotes/novo`.
- Sem link no sidebar.
- Visualização só via detalhe do paciente.

## Permissões

| Capacidade | recepcao | fisio | gestor | admin_tecnico |
|---|---|---|---|---|
| `pacotes.gerenciar` | ✅ | — | — | ✅ |

- Leitura de pacote implícita em `pacientes.ler`.
- Fisio sem acesso visual a "pacote" como entidade; vê apenas as consultas atribuídas.

### RLS em `pacotes_sessao`
- SELECT: mesmas condições de `pacientes.ler` (recepcao, fisioterapeuta, gestor, admin_tecnico).
- INSERT: `tem_papel('recepcao') or tem_papel('admin_tecnico')`.
- UPDATE: negado (imutável).
- DELETE: negado (nunca deleta).

## Casos de borda tratados

| Caso | Comportamento |
|---|---|
| Gerador produz data em conflito com fisio | UI mostra alerta vermelho na linha; bloqueia salvar |
| Fisio vazio no pacote | Sem conflitos possíveis; sessões nascem sem fisio |
| Data retroativa | Avisa amarelo, permite |
| `quantidade` ≠ número de linhas | Bloqueia: "quantidade informada e número de datas não batem" |
| Editar `preco_cobrado` de consulta vinculada | Trigger bloqueia |
| Cancelar 1 consulta do pacote | Cobrança daquela cancelada ou cai no dialog estornar/crédito (TASK 005); pacote fica com saldo liberado |
| Cancelar todas as consultas | Pacote vira `encerrado` por derivação |
| Tentar vincular 6ª consulta num pacote de 5 | Trigger `validar_capacidade_pacote` bloqueia |
| Deletar pacote direto no banco | ON DELETE RESTRICT + RLS DELETE negado |
| 2 secretárias criando pacotes simultâneos no mesmo horário | EXCLUDE constraint das consultas resolve |

### Mensagens de erro (códigos novos)
- `pacote_esgotado` — tentativa de vincular acima de quantidade_total
- `preco_pacote_imutavel` — tentativa de editar preco_cobrado em consulta de pacote
- `quantidade_divergente` — número de linhas != quantidade

## Testes

### Unitários (vitest)
- Gerador de datas por recorrência: 3 casos (padrão simples, com fim de semana, pulando feriados — feriados ficam pra TASK futura; só suporta ignorar datas que a secretária remova manualmente).
- Cálculo de saldo: 4 casos (zerado, meio, cheio, com canceladas).
- Status derivado: 4 casos (`ativo`, `concluido`, `encerrado`, caso-limite).

### Integração (banco real + RLS)
- Trigger `validar_capacidade_pacote` bloqueia 6ª consulta num pacote de 5.
- Trigger `aplicar_preco_pacote` força preço mesmo quando action envia valor diferente.
- Trigger `bloquear_edicao_preco_pacote` bloqueia update de preco_cobrado.
- RLS: fisio não lê pacotes de outros pacientes.
- Deleção de pacote negada.

### Smoke manual (checklist no STATE)
1. Criar pacote de 5 sessões `[ter, qui] 15h` com Dr. Silva → 5 consultas na agenda com ícone 📦.
2. Criar pacote sem fisio → 5 consultas sem fisio; atribui depois uma por uma.
3. Tentar criar 6ª consulta no mesmo pacote via truque → trigger bloqueia.
4. Cancelar 1 consulta do pacote → cobrança daquela cancelada; saldo passa a 4/5.
5. Pagar pacote inteiro → dialog pré-preenchido → 1 clique quita tudo.
6. Fisio logado vê só suas consultas sem distinguir avulsas de pacote.
7. Detalhe do paciente mostra card "Pacotes em andamento" com saldo correto.
8. Gestor acessa paciente → vê pacotes (via `pacientes.ler`); não pode criar.

## Dependências e ordem

- Depende: TASK 001, 002, 003, 005 (todas Done).
- Desbloqueia: TASK 007 (repasse mensal — usa pacotes como base para calcular repasse por sessão concluída).

## Arquivos principais

- **Banco:** `supabase/migrations/<ts>_pacotes_sessao.sql` (tabela + triggers + RLS).
- **Domínio:** `src/modules/packages/domain/` (types, Zod, gerador de datas puro, status derivado).
- **Server:** `src/modules/packages/server/` (queries, action `criarPacote`).
- **UI:** modificações em `src/app/app/agenda/nova/` (toggle + formulário expandido) e `src/app/app/pacientes/[id]/` (seção pacotes).
- **Capacidades:** extensão de `src/modules/identity/domain/capacidades.ts`.

## Referências

- `docs/domain-rules.md` — seção "Pacotes" (regras: sem validade, sem reembolso, consome na conclusão).
- `docs/data-model.md` — entidade `SessionPackage` (será expandida).
- `docs/features/cobrancas-e-pagamentos.md` — fluxo de pagamento reutilizado.
- `docs/superpowers/specs/2026-10-08-cobrancas-e-pagamentos-design.md` — TASK 005.
