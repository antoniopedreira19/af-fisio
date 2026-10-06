# ADR-0003 — Autorização deny-by-default com papéis resolvidos no servidor

## Status

Aceito.

## Contexto

O AF Fisio manipula dados pessoais sensíveis de saúde, informações financeiras e operações auditáveis. A autorização precisa ser previsível, testável e insuscetível a manipulação pelo cliente. O Supabase expõe o esquema diretamente via PostgREST e armazena `user_metadata` editável; qualquer decisão baseada apenas em claims do token é insegura.

Alternativas consideradas:

1. Decisão de autorização usando `user_metadata` do Supabase Auth. Rejeitada porque esse campo é editável pelo usuário.
2. Autorização apenas por RLS do PostgreSQL. Rejeitada como mecanismo único porque mensagens, códigos e UX não ficam adequadamente controlados; além disso, rotas Next.js precisam decidir redirecionamento antes de qualquer consulta.
3. Autorização apenas na camada de aplicação. Rejeitada porque uma falha de código exporia dados diretamente via PostgREST.

## Decisão

- **Fonte autoritativa dos papéis**: tabela interna `usuarios_papeis` no esquema da aplicação. Nunca `user_metadata`, `app_metadata` ou claims arbitrárias do token.
- **Nomenclatura**: identificadores de domínio (papéis, tabelas, colunas, tipos de evento) em PT-BR snake_case sem acentos nem cedilha. Funções e APIs internas de infra (p.ex. `requireCapability`, `AuthContext`) permanecem em inglês para reduzir atrito com Next.js, Supabase e bibliotecas.
- **Resolução por request**: toda rota protegida executa, no servidor, uma função `requireCapability` que valida a sessão (via cliente SSR do Supabase) e carrega os papéis diretamente do banco.
- **Deny-by-default**: capacidades são explicitamente mapeadas a partir dos papéis. Qualquer capacidade não listada é negada, sem exceções silenciosas.
- **Defesa em profundidade**: RLS do PostgreSQL aplica a mesma matriz, de forma que uma falha na camada aplicacional não resulte em exposição total. A camada aplicacional continua autoritativa para UX, auditoria e códigos de erro.
- **União de papéis**: um usuário com múltiplos papéis acumula as capacidades correspondentes.
- **Auditoria**: tentativas de acesso recusadas, logins com sucesso, falhas e logouts são registrados em `eventos_auditoria_acesso` sem conteúdo sensível.
- **Sem claims customizadas no cliente**: nenhuma função cliente infere ou invalida permissões; a UI apenas reage a estados que o servidor já aprovou.

## Consequências

- Toda nova rota protegida exige declarar a capacidade requerida.
- Toda nova tabela sensível exige política RLS específica, nunca "usuário autenticado".
- Toda alteração da matriz exige mudança sincronizada em código, RLS e documentação, com testes positivos e negativos.
- A sessão não é derivada apenas de cookies brutos; o cliente SSR é obrigatório.
- Testes de integração precisam cobrir também os caminhos negativos.

## Verificação

- Suite de testes de integração cobre acesso autenticado, não autenticado, autenticado sem papel e autenticado com papel insuficiente para cada rota protegida relevante.
- Teste automatizado valida que o mapa papel → capacidades em código bate com a matriz documental.
- RLS é testada por consultas diretas em teste de integração, não apenas inferida.

## Pendências

- Procedimento operacional para rotação de credenciais privilegiadas (fora do MVP).
- Especificação dos eventos de auditoria avançada para operações financeiras e clínicas, a ser detalhada quando os módulos forem implementados.
