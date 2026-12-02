# Painéis de detalhe — paciente, fisioterapeuta, serviço

Data: 2026-12-02

## Intenção

Transformar as três páginas de detalhe (`/app/pacientes/[id]`, `/app/fisioterapeutas/[id]`, `/app/servicos/[id]`) em painéis ricos com todas as informações disponíveis para a entidade, organizadas em abas e com KPIs de resumo. Hoje a página de fisio e serviço mostram só os campos diretos da própria tabela; a de paciente já é rica mas pode ser melhor organizada.

## Por que agora

As três listas foram convertidas de cards para tabelas (commit `2911b31`). A próxima dor é a página de detalhe: o usuário clica numa linha esperando ver "tudo o que importa sobre essa pessoa/esse serviço" e recebe um card raso. Dados existem no banco (consultas, repasses, pacotes, pagamentos, turnos escalados), só não estão sendo apresentados.

## Goals

- Mostrar em cada página de detalhe tudo o que o banco oferece sobre a entidade, incluindo históricos e valores agregados.
- Organização em abas, com nome e ações no header, abas logo abaixo do nome, e KPIs dentro da aba "Visão geral".
- Deep-link: aba ativa persiste na URL (`?tab=`), para que o botão voltar funcione e links possam apontar direto para uma aba.
- Respeitar as permissões já existentes (`cobrancas.ler`, `repasses.ler`, prontuário por vínculo).
- Carga sob demanda: só busca os dados da aba ativa.

## Non-goals

- Edição inline a partir do painel (continua via rota `/editar`).
- Prontuário clínico embutido — continua como subrota separada (gate de permissão já implementado).
- Gráficos com biblioteca — tendência mensal usa mini-barras CSS. Se um caso real pedir mais, decide-se depois.
- Reorganizar a navegação lateral ou a listagem.
- Export/impressão do painel.

## Anti-goals

- Painel que vira página longa com scroll infinito.
- KPIs exibidos globalmente em todas as abas (ruído quando o usuário já está procurando um detalhe específico).
- Nova página para cada visão (só multiplica rotas e redireciona o usuário para longe).
- Fisio enxergando financeiro/repasse de colega sem a capability.

## Constraints

- Server components por padrão (SSR). Tabs são shadcn `Tabs`; a aba ativa vem do `searchParams.tab` no server, não de estado client. Troca de aba = navegação (`Link`), não click handler — mantém a página server-renderizada.
- Queries novas por aba vão em `src/modules/<dominio>/server/*.ts`. Sem lógica pesada no componente de página.
- `TanStack Query` não é usado no projeto; manter padrão de Supabase server client via `createSupabaseServerClient`.
- Permissões continuam checadas via `autorizar(...)` + `sessao.capacidades.has(...)`. Cada aba verifica sua própria capability antes de buscar dados.
- Mobile: tabs em linha horizontal com scroll quando não couberem; KPIs em grid 2×2 no celular.

## Abordagens consideradas

**A — Painel enxuto.** KPIs no topo + o que já existe. Prós: rápido. Contras: não atende "ver todas as informações, históricos", que é o pedido explícito.

**B — Painel + abas (escolhido).** Header com identificação e ações; abas logo abaixo; KPIs dentro da aba "Visão geral". Prós: tudo acessível na mesma página, cada aba carrega sob demanda, deep-link funciona, sem explosão de URLs. Contras: um pouco mais de complexidade — gerenciar `?tab=` e estado de URL.

**C — Página longa única.** Tudo empilhado. Prós: vê tudo de uma vez; Ctrl+F funciona. Contras: scroll pesado, lento, pior para usuário de baixa alfabetização (que é o público-alvo).

Escolhida **B** porque o produto já segue o padrão de subrota para dados sensíveis (prontuário) por permissão — manter as demais seções na mesma página via abas respeita esse padrão sem multiplicar URLs, e o paciente hoje está no limite de página longa confortável.

## Layout comum

```
┌──────────────────────────────────────────────────────────┐
│ ← Voltar    NOME                      [Editar][Arquivar] │
│             status · metainfo                             │
├──────────────────────────────────────────────────────────┤
│ [ Visão geral ] [ Aba B ] [ Aba C ] [ Aba D ]            │
├──────────────────────────────────────────────────────────┤
│  KPIs (quando a aba for "Visão geral")                    │
│  ┌───┐ ┌───┐ ┌───┐ ┌───┐                                  │
│                                                           │
│  Conteúdo da aba ativa                                    │
└──────────────────────────────────────────────────────────┘
```

Tabs: shadcn `Tabs` em modo controlado pela URL (cada `TabsTrigger` é um `<Link>` para a mesma rota com `?tab=…`). Conteúdo da aba é SSR e vem direto do server component.

## Abas e dados por entidade

### Paciente — `/app/pacientes/[id]`

**Abas**
- **Visão geral** (padrão) — dados pessoais · endereço · observações · fisio responsável (dono) com link · próxima consulta em destaque
- **Consultas** — tabela com filtro por status, histórico completo (hoje já existe, migra para aba)
- **Financeiro** — cobranças em aberto, pagamentos, créditos, pacotes (hoje existe em seções, vira aba; requer `cobrancas.ler`)

**KPIs (aba Visão geral)**
- Total pago (soma `pagamentos` do paciente)
- Saldo em aberto (soma `cobrancas` não quitadas via `alocacoes_pagamento`)
- Consultas realizadas (consultas com status `concluida`)
- Taxa de comparecimento (realizadas ÷ (realizadas + faltas + canceladas))

Prontuário permanece como subrota separada, acessado pelo botão existente na topbar (gate de permissão intacto).

### Fisioterapeuta — `/app/fisioterapeutas/[id]`

**Abas**
- **Visão geral** (padrão) — contato · CREFITO · repasse vigente (`percentual_consulta` + `valor_turno`) · estado do login · total de pacientes em que é "dono"
- **Agenda** — próximas consultas + turnos escalados nas próximas 4 semanas
- **Pacientes** — lista de pacientes em que ele é dono (`fisioterapeuta_dono_id`), com frequência de atendimento
- **Repasses** — fechamentos históricos + histórico de `configuracoes_repasse` (requer `repasses.ler`; se o próprio fisio, ele vê os próprios)

**KPIs (aba Visão geral)**
- Consultas no mês (consultas atendidas no mês corrente)
- Taxa de comparecimento (realizadas ÷ (realizadas + faltas + canceladas) nos últimos 90 dias)
- A receber no fechamento aberto (quando a capability permite)
- Turnos escalados no mês

### Serviço — `/app/servicos/[id]`

**Abas**
- **Visão geral** (padrão) — descrição · duração · preço · tendência mensal (mini-barras CSS, últimos 12 meses)
- **Consultas** — histórico de consultas desse serviço + próximas
- **Pacotes** — pacotes ativos/consumidos com esse serviço (sessões vendidas × usadas)

**KPIs (aba Visão geral)**
- Consultas no mês
- Receita no mês (soma `preco_cobrado` de consultas concluídas no mês)
- Ticket médio (`receita / nº de consultas concluídas` no mês)
- Taxa de conclusão (concluídas ÷ (concluídas + faltas + canceladas) nos últimos 90 dias)

## O que fica para o builder

- Decidir nomes finais de componentes e de arquivos de query seguindo o padrão `src/modules/<dominio>/server/*-queries.ts`.
- Escolher corte de dados exato para "este mês" (começo do mês corrente America/Sao_Paulo) e "últimos 90 dias" nos KPIs.
- Decidir se a tabela "próximas consultas" na aba Agenda do fisio limita a 10 ou mostra tudo com scroll.
- Verificar/adicionar o componente shadcn `Tabs` se ainda não estiver instalado.
- Adotar `const TABS = {...}` tipado como union para a aba na URL e cair em `visao-geral` quando o valor for inválido.
