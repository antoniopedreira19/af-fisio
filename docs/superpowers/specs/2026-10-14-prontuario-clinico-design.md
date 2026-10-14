# TASK 006 — Prontuário clínico e evoluções

Data: 2026-10-14
Autor: brainstorming com responsável do produto
Status: aprovada (pendente revisão humana do arquivo)

## Objetivo

Dar ao fisioterapeuta um lugar oficial no AF Fisio para registrar a **avaliação inicial** do paciente (prontuário longitudinal) e a **evolução por sessão** (anotação de cada consulta concluída). Garantir sigilo (LGPD) via acesso condicionado a vínculo legítimo + auditoria. Converte o AF Fisio de "sistema de agenda e dinheiro" em "sistema clínico completo".

## Fora de escopo

- Anexos (fotos, PDF de laudo) — fica pra TASK futura.
- Campos estruturados obrigatórios (queixa, exame físico, diagnóstico, plano) — texto livre no MVP.
- Dashboard de "evoluções pendentes" com notificação — pode vir depois.
- Prontuário multiusuário editado simultaneamente (concorrência operada por `atualizado_em` padrão).
- Relatório LGPD "quem acessou meu prontuário" — infraestrutura (`eventos_leitura_prontuario`) nasce aqui, UI de relatório fica pra TASK posterior.
- Modelos/templates de evolução — texto livre direto.
- Assinatura digital/CRF carimbado — fica pra pré-produção.

## Decisões-chave

### D1 — Vínculo automático via consulta
Fisioterapeuta tem acesso ao prontuário dos pacientes com quem tem/teve pelo menos uma consulta (`agendada`/`confirmada`/`concluida`/`cancelada`/`falta`). Não há "autorização manual" — atribuir fisio na agenda já carrega a intenção clínica. Simplifica fluxo e evita fricção da secretária.

### D2 — Acesso permanente após 1 atendimento
Fisio que atendeu uma vez continua enxergando o prontuário mesmo sem consulta futura marcada. Perda de acesso só acontece quando o papel `fisioterapeuta` é removido do usuário (ex: fisio deixa a clínica). Minimiza fricção; respeita sigilo profissional.

### D3 — Texto livre em Markdown
Prontuário e evolução são campos de texto único (Markdown simples: negrito, itálico, listas, headers). Zero campo estruturado obrigatório. Padronização virá depois quando a prática mostrar o que importa.

### D4 — Edição livre pelo autor com histórico
Autor edita a qualquer momento; cada edição carimba histórico com corpo anterior + autor + timestamp. Soft-delete com motivo (não apaga do banco). Gestor/admin podem editar qualquer evolução (ADR-0010), virando autores da edição no histórico.

### D5 — Auto-criação por trigger
- Prontuário vazio nasce via trigger ao inserir paciente.
- Evolução vazia nasce via trigger quando consulta vira `concluida`.
- Zero clique "criar prontuário/evolução" na UI; fisio só preenche.

### D6 — Auditoria LGPD de leitura via server action
Toda leitura de prontuário via server action grava linha em `eventos_leitura_prontuario`. Lacuna aceita: acesso via API REST direto ao Supabase não registra (fica pra pré-produção).

## Modelo de dados

```
prontuarios
├── id uuid PK
├── paciente_id uuid FK → pacientes UNIQUE (1 por paciente)
├── corpo text  (markdown; nasce "")
├── criado_em, atualizado_em
├── atualizado_por uuid FK → auth.users

evolucoes
├── id uuid PK
├── consulta_id uuid FK → consultas UNIQUE (1 por consulta)
├── autor_id uuid FK → fisioterapeutas
├── corpo text  (markdown; nasce "")
├── removido_em timestamptz NULL
├── removido_por uuid FK → auth.users NULL
├── motivo_remocao text NULL
├── criado_em, atualizado_em

historico_mudancas_prontuario (append-only)
├── id, prontuario_id, autor_id
├── corpo_anterior text
├── alterado_em timestamptz default now()
└── REVOKE UPDATE, DELETE

historico_mudancas_evolucao (append-only)
├── id, evolucao_id, autor_id
├── corpo_anterior text
├── acao text CHECK IN ('editou','removeu','restaurou')
├── alterado_em timestamptz default now()
└── REVOKE UPDATE, DELETE

eventos_leitura_prontuario (append-only, LGPD)
├── id, prontuario_id, leitor_id
├── lido_em timestamptz default now()
└── REVOKE UPDATE, DELETE
```

### Invariantes garantidas no banco

| Invariante | Mecanismo |
|---|---|
| `UNIQUE(paciente_id)` em prontuarios | UNIQUE |
| `UNIQUE(consulta_id)` em evolucoes | UNIQUE |
| Evolução só nasce com `consulta.status = concluida` | Trigger impede INSERT direto; só trigger `criar_evolucao_na_conclusao_consulta` cria |
| Prontuário nasce automaticamente com paciente | Trigger `criar_prontuario_na_insercao_paciente` AFTER INSERT em pacientes |
| Deleção direta negada | ON DELETE RESTRICT + RLS DELETE negado |
| Append-only de histórico e auditoria | REVOKE UPDATE, DELETE para todos roles aplicacionais |
| `corpo` max 50.000 chars (prontuário) / 10.000 (evolução) | CHECK no banco + Zod no servidor |

### Status derivado de evolução
- `pendente` — `corpo = ''` e `removido_em is null`.
- `preenchida` — `corpo <> ''` e `removido_em is null`.
- `removida` — `removido_em is not null`.

(Derivado em TypeScript ou view, não armazenado.)

## Permissões

### Capacidades novas

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
|---|---|---|---|---|
| `prontuarios.ler.vinculados` | — | ✅ | — | — |
| `prontuarios.ler.todos` | — | — | ✅ | ✅ |
| `prontuarios.editar.vinculados` | — | ✅ | — | — |
| `prontuarios.editar.todos` | — | — | ✅ | ✅ |
| `evolucoes.gerenciar.proprias` | — | ✅ | — | — |
| `evolucoes.gerenciar.todas` | — | — | ✅ | ✅ |

- **Recepção** fica totalmente fora: nenhuma leitura, nenhuma UI do prontuário.
- **Fisio** vê prontuário dos pacientes vinculados (ao menos 1 consulta); edita evoluções próprias; pode editar o `corpo` do prontuário dos pacientes vinculados.
- **Gestor/admin** veem e editam qualquer coisa (ADR-0010); viram autores em cada edição no histórico.

### RLS por tabela

**prontuarios:**
```sql
-- SELECT
using (
  tem_papel('gestor') or tem_papel('admin_tecnico')
  or (
    tem_papel('fisioterapeuta')
    and exists (
      select 1 from consultas c
      where c.paciente_id = prontuarios.paciente_id
        and c.fisioterapeuta_id = fisioterapeuta_do_usuario_atual()
    )
  )
)
-- UPDATE: mesma condição
-- INSERT: negado (só via trigger SECURITY DEFINER)
-- DELETE: negado
```

**evolucoes:**
```sql
-- SELECT: mesma lógica do prontuário (via consulta.paciente_id)
-- UPDATE:
--   gestor/admin: qualquer
--   fisio: autor_id = fisioterapeuta_do_usuario_atual()
-- INSERT: negado (só via trigger)
-- DELETE: negado (soft-delete via UPDATE)
```

**historico_mudancas_* / eventos_leitura_prontuario:**
- SELECT por gestor/admin; fisio só do próprio escopo de leitura.
- REVOKE UPDATE, DELETE pra todos.

## Fluxo de UI

### Aba "Prontuário" no detalhe do paciente
Rota nova: `/app/pacientes/[id]/prontuario`.

Layout: 2 colunas em desktop, empilhado em mobile.

**Coluna esquerda — Avaliação / Plano**
- Editor Markdown simples (textarea + preview opcional).
- Botão "Salvar" aparece quando há alterações.
- "Última edição: Dr. Silva, 15/10 10:30" + link "Ver histórico".
- Dialog de histórico lista versões anteriores com data/autor/diff.

**Coluna direita — Evoluções (timeline)**
- Cards em ordem decrescente por `consulta.inicio_em`.
- Cada card mostra: data, fisio autor, trecho (ou "⚠️ pendente" se `corpo = ''`).
- Evolução removida aparece riscada com "removida pelo autor em DD/MM".
- Clica no card → abre dialog de edição (se autor logado ou gestor); senão só leitura.

### Card "Evolução" no detalhe da consulta
Em `/app/agenda/[id]`, quando `status = concluida` E usuário tem permissão de evolução:
- Novo card lateral.
- Fisio autor OU gestor: editor direto.
- Outro fisio com vínculo: só leitura.
- Botão "Remover" (soft-delete) com motivo opcional.
- Botão "Restaurar" se removida.

### Visibilidade
- Fisio sem vínculo: aba e card nem renderizam.
- Recepção: nunca vê prontuário/evolução.
- Gestor/admin: tudo visível em todos os pacientes.

### Server actions (`src/modules/clinical/server/`)
```ts
atualizarProntuario({ paciente_id, corpo, atualizado_em }): ResultadoAcao<Prontuario>
atualizarEvolucao({ evolucao_id, corpo, atualizado_em }): ResultadoAcao<Evolucao>
removerEvolucao({ evolucao_id, motivo?, atualizado_em }): ResultadoAcao<Evolucao>
restaurarEvolucao({ evolucao_id, atualizado_em }): ResultadoAcao<Evolucao>
```

Queries servidor registram leitura em `eventos_leitura_prontuario`:
```ts
buscarProntuarioDoPaciente(paciente_id) // insere linha de leitura ao retornar
```

## Casos de borda tratados

| Caso | Comportamento |
|---|---|
| Paciente criado | Trigger cria prontuário vazio |
| Consulta vira `concluida` | Trigger cria evolução vazia idempotente |
| Status reverte de `concluida` | Evolução já criada permanece (não some) |
| Consulta cancelada/falta | Nenhuma evolução criada |
| Fisio sem vínculo acessa prontuário via URL | RLS bloqueia; UI nem mostra aba |
| Fisio tenta UPDATE evolução de outra consulta | RLS bloqueia |
| Gestor edita evolução | OK; autor_id da edição = user_id do gestor |
| Fisio deleta evolução | Soft-delete; linha fica riscada |
| Fisio restaura evolução removida | OK; histórico registra ambas ações |
| Paciente arquivado | Prontuário continua acessível |
| Fisio perde papel `fisioterapeuta` | Perde acesso automaticamente (RLS usa papel atual) |
| Duas evoluções pra mesma consulta | UNIQUE bloqueia |
| Prontuário deletado via SQL | ON DELETE RESTRICT + policy nega |
| Leitura via REST direto Supabase | RLS permite; auditoria NÃO registra (lacuna conhecida) |
| XSS/HTML malicioso no corpo | Markdown sanitizado no render |
| Corpo >50k chars (prontuário) ou >10k (evolução) | CHECK + Zod rejeitam |

### Códigos de erro
- `vinculo_ausente` — fisio tenta ler/editar sem vínculo.
- `nao_autor` — fisio tenta editar evolução que não é dele.
- `evolucao_removida` — tenta editar evolução soft-deletada (precisa restaurar primeiro).
- `consulta_nao_concluida` — tenta criar evolução em consulta não concluída (não deveria acontecer via UI, mas defensivo).

## Testes

### Unitários (vitest)
- `temAcessoAoProntuario(papeis, fisio_id, consultas[])` — 5 casos (gestor, admin, fisio-com-vinculo, fisio-sem-vinculo, recepcao).
- Capacidades: 6 novas × 4 papéis = 24 asserções.
- Sanitização Markdown: `<script>`, `<iframe>`, `javascript:` href.
- Status derivado da evolução: 3 casos.

### Integração (banco real + RLS)
- Trigger `criar_prontuario_na_insercao_paciente` dispara.
- Trigger `criar_evolucao_na_conclusao_consulta` dispara + idempotência.
- Trigger bloqueia INSERT direto de evolução em consulta não concluída.
- RLS prontuarios SELECT: fisio sem vínculo bloqueado.
- RLS evolucoes UPDATE: fisio só edita próprias; gestor edita qualquer.
- Append-only em histórico e eventos de leitura.

### Smoke manual (checklist no STATE)
1. Criar paciente → prontuário vazio nasce.
2. Fisio A conclui 2 consultas de X → 2 evoluções vazias.
3. Fisio A escreve avaliação + 1ª evolução → história salva ambas versões.
4. Fisio B sem vínculo não vê aba Prontuário no paciente X.
5. Fisio A soft-deleta evolução com motivo → aparece riscada.
6. Fisio A restaura → volta visível.
7. Gestor edita evolução do Fisio A → autor da edição = gestor.
8. Recepção não vê prontuário em lugar nenhum.
9. Leitura do prontuário cria row em `eventos_leitura_prontuario`.
10. Fisio A perde papel `fisioterapeuta` → login seguinte não vê mais prontuário.

## Dependências e ordem

- Depende: TASK 001-005 (todas Done); ADR-0010 (gestor acesso total).
- Desbloqueia: fisioterapeuta como usuário efetivo do sistema; TASK 008 (relatório de reembolso pode usar evoluções).

## Arquivos principais

- **Banco:** `supabase/migrations/<ts>_prontuario_clinico.sql`.
- **Domínio:** `src/modules/clinical/domain/` (types, Zod, status derivado, sanitização).
- **Server:** `src/modules/clinical/server/` (queries com auditoria, actions).
- **UI:** `src/app/app/pacientes/[id]/prontuario/`, `src/app/app/agenda/[id]/card-evolucao.tsx`.
- **Capacidades:** extensão de `src/modules/identity/domain/capacidades.ts`.

## Referências

- `docs/domain-rules.md` — regras clínicas (sigilo, rastreabilidade).
- `docs/data-model.md` — entidades `MedicalRecord` e `ClinicalNote` (serão expandidas).
- `docs/security/permissions-matrix.md` — seção clínica (será expandida).
- `docs/decisions/0010-gestor-acesso-total.md` — base pro acesso total do gestor ao clínico.
