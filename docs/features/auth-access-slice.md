# Feature — Fatia vertical de acesso (autenticação e autorização)

## Objetivo

Entregar a menor fatia vertical, de ponta a ponta, que prova o controle de acesso do sistema: login seguro, sessão validada no servidor, rota protegida, usuário associado a um ou mais papéis, autorização deny-by-default, teste positivo e negativo de acesso, logout e registro das decisões relevantes.

Esta fatia é condição necessária para qualquer outra feature. Nenhum fluxo clínico, de agenda, financeiro ou de prontuário pode ser implementado antes dela ser validada.

## Não escopo

- Recuperação de senha, verificação por e-mail, SSO e MFA.
- Convite de usuário por link.
- Autoatendimento para alteração de senha.
- Interface de administração de papéis.
- Fluxo clínico, financeiro ou de agenda.

Esses itens serão tratados em features posteriores com suas próprias specs.

## Papéis envolvidos

Papéis do MVP conforme `docs/security/permissions-matrix.md`:

- `recepcao`
- `fisioterapeuta`
- `gestor`
- `admin_tecnico`

Um usuário possui zero ou mais papéis. Sem papel, o usuário autentica mas não acessa nenhuma rota protegida — vê apenas a página "sem permissão".

Convenção de nomenclatura adotada: identificadores de domínio (papéis, tabelas, colunas, tipos de evento) em PT-BR snake_case sem acentos; APIs e funções internas de infra (`requireCapability`, `AuthContext`, cliente SSR) permanecem em inglês para reduzir atrito com o framework e bibliotecas.

## Fluxos cobertos

### F1 — Login

1. Usuário acessa `/login`.
2. Informa e-mail e senha.
3. O servidor valida credenciais contra Supabase Auth.
4. O servidor cria a sessão (cookies seguros, HttpOnly, SameSite restrito).
5. O servidor registra evento de auditoria `auth.login.succeeded` com `user_id`, instante e origem minimizada.
6. Em caso de falha, a resposta é genérica (não revela se o e-mail existe) e registra `auth.login.failed` sem o segredo.

### F2 — Sessão validada no servidor

1. Toda rota protegida resolve a sessão no servidor em cada request.
2. A resolução usa o cliente server-side do Supabase, nunca apenas o cookie bruto.
3. Os papéis do usuário são carregados a partir da tabela interna `usuarios_papeis` — nunca de metadata editável.
4. A resolução é memoizada por request, não por processo.

### F3 — Rota protegida com autorização

1. A rota protegida mínima nesta fatia é `/app`.
2. O servidor exige sessão válida e pelo menos um papel do MVP.
3. Caso o usuário não tenha papel, é redirecionado para `/app/sem-permissao` com código 403 em respostas JSON equivalentes.
4. A capacidade requerida é declarada no servidor, não inferida pelo cliente.

### F4 — Logout

1. Usuário aciona logout em qualquer rota protegida.
2. O servidor invalida a sessão (revoga tokens, limpa cookies).
3. O servidor registra `auth.logout` com `user_id` e instante.
4. O usuário é redirecionado para `/login` com mensagem neutra.

### F5 — Negações cobertas

| Situação | Resposta |
| --- | --- |
| Sem sessão em rota protegida | Redirect para `/login` em páginas; `401` em APIs. |
| Sessão válida sem papel | Página `sem-permissao` em páginas; `403` em APIs. |
| Sessão válida com papel insuficiente para a capacidade | `403` com mensagem genérica. |
| Papel passado pelo cliente | Ignorado; servidor usa somente a tabela `usuarios_papeis`. |

## Modelo de dados mínimo

### `usuarios_papeis`

| Campo | Tipo | Observação |
| --- | --- | --- |
| `usuario_id` | `uuid` | Chave estrangeira para `auth.users`. |
| `papel` | `text` | Enum restrito: `recepcao`, `fisioterapeuta`, `gestor`, `admin_tecnico`. |
| `concedido_em` | `timestamptz` | Padrão `now()`. |
| `concedido_por` | `uuid` | FK para `auth.users`. Pode ser `null` apenas na seed inicial do `admin_tecnico`. |

Chave primária composta `(usuario_id, papel)`. Row Level Security habilitada. Políticas:

- `SELECT` permitido apenas para `admin_tecnico` ou para o próprio `usuario_id` ler os próprios papéis.
- `INSERT`, `UPDATE`, `DELETE` apenas para `admin_tecnico`.

### `eventos_auditoria_acesso`

| Campo | Tipo |
| --- | --- |
| `id` | `uuid` default `gen_random_uuid()` |
| `ocorrido_em` | `timestamptz` default `now()` |
| `tipo_evento` | `text` restrito a `login.sucesso`, `login.falha`, `logout`, `acesso.negado` |
| `usuario_id` | `uuid` nullable |
| `metadados` | `jsonb` minimizado (não armazena senha, token ou PII desnecessária) |

RLS: `SELECT` apenas para `gestor` ou `admin_tecnico`. Nenhum papel pode fazer `UPDATE` ou `DELETE`.

## Contratos técnicos

### Função de autorização no servidor

```ts
type Capability =
  | "access.app" // ter ao menos um papel do MVP
  | "users.manage" // admin_tecnico
  // outras capacidades serão adicionadas conforme a matriz evolui
  ;

async function requireCapability(req, cap: Capability): Promise<AuthContext>
```

- Resolve sessão.
- Carrega papéis.
- Calcula capacidades a partir dos papéis.
- Lança erro de autorização estruturado se faltar.

### Mapa papel → capacidades

Fonte única no servidor, derivada de `docs/security/permissions-matrix.md`. Nenhuma capacidade é concedida sem entrada explícita.

Nesta fatia, apenas duas capacidades são declaradas:

- `access.app` → `recepcao`, `fisioterapeuta`, `gestor`, `admin_tecnico`.
- `users.manage` → `admin_tecnico`.

## Critérios de aceite

- É possível autenticar com credenciais válidas e acessar `/app`.
- Tentativa com credenciais inválidas retorna mensagem genérica e não autentica.
- Usuário autenticado sem papel é levado a `/app/sem-permissao`.
- Rota `/app` sem sessão redireciona para `/login`.
- `GET /api/me` sem sessão responde `401`.
- `GET /api/me` com sessão responde com `usuario_id` e lista de papéis resolvidos no servidor.
- `POST /api/admin/ping` (capacidade `users.manage`) responde `200` para `admin_tecnico` e `403` para os demais.
- Logout invalida a sessão e impede acesso subsequente a `/app` sem novo login.
- Nenhuma decisão de autorização usa `user_metadata` ou valores vindos do cliente.
- Eventos `login.sucesso`, `login.falha`, `logout` e `acesso.negado` são registrados em `eventos_auditoria_acesso`.

## Testes requeridos

### Unitários

- Mapa de capacidades: cada papel concede exatamente as capacidades listadas.
- Negação por default para capacidades não listadas.
- União de papéis quando o usuário possui mais de um.

### Integração

- Rota protegida sem sessão → redirect/401.
- Rota protegida com sessão sem papel → 403 e evento `acesso.negado`.
- Rota protegida com papel correto → 200.
- Rota de capacidade elevada (`users.manage`) → 403 para papéis não autorizados.
- Logout invalida sessão subsequente.

### Segurança

- Papel enviado pelo cliente não é aceito.
- Alteração de `user_metadata` não concede acesso.
- Logs não contêm senha, token ou e-mail completo em texto livre.

## Definição de pronto adicional

Além do checklist geral em `docs/definition-of-done.md`:

- Matriz de permissões referenciada e sincronizada com o código.
- Políticas RLS criadas e testadas para `usuarios_papeis` e `eventos_auditoria_acesso`.
- Variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` documentadas; chave privilegiada **nunca** no cliente.
- CI executa o mesmo contrato de `npm run validate` em ambiente limpo.

## Riscos conhecidos

- Divergência entre a matriz documental e o mapa de capacidades em código. Mitigação: teste que compara ambos a partir de uma única fonte estrutural.
- Confiar em claims do token sem revalidação. Mitigação: sempre consultar `usuarios_papeis` no servidor por request.
- Vazamento de token em logs. Mitigação: logger com allowlist de campos.

## Dependências

- Projeto Supabase ativo com Auth habilitado.
- Chave publicável e URL configuradas em ambiente local.
- Decisão sobre hosting ainda pode ser adiada; o contrato de validação roda localmente e no CI.
