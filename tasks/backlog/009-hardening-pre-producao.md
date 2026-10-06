# TASK 009 — Hardening pré-produção

## Status

Backlog. Não começar antes das TASKs 002–008 estarem concluídas e o sistema estar operacionalmente completo. Pré-requisito **obrigatório** antes de qualquer deploy público.

## Objetivo

Elevar o nível de observabilidade, segurança e resiliência do AF Fisio ao padrão aceitável para operar com dados reais de pacientes em produção. Esta é a última TASK antes do GA (general availability).

## Itens herdados de TASKs anteriores

### Da TASK 002 (agenda mínima)

- **Logger estruturado** substituindo `console.error`. Candidatos: `pino` com transport para stdout → coletor da hospedagem. Toda log line deve ter `request_id`, `user_id` (quando houver), `level`, `event`, `timestamp` ISO.
- **Rate limiting** por `user_id` em todas as rotas de mutação. Implementação candidata: tabela `rate_limits (user_id, janela, contador)` com janela deslizante curta (ex: 30 req/min por usuário). Alternativa: Upstash Redis via edge functions.
- **CSP headers** restritivos (`default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'`). Valor exato precisa testar contra Next.js runtime.
- **Headers de segurança adicionais**: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` com allowlist mínima.
- **Habilitar Leaked Password Protection** no Supabase Auth (advisor que já aparece desde a TASK 001).
- **Rotacionar `SUPABASE_ACCESS_TOKEN`** e mover para variável de ambiente em `.env.local` com referência `${SUPABASE_ACCESS_TOKEN}` em `.mcp.json`.
- **Mitigar advisor pré-existente** `public.rls_auto_enable()` SECURITY DEFINER executável por anon/authenticated (fazer REVOKE EXECUTE ou converter para SECURITY INVOKER).
- **Mitigar advisors introduzidos pela migration `fundacao_agenda`**:
  - `function_search_path_mutable` em `atualizar_atualizado_em` e `aplicar_timestamps_status_consulta` (adicionar `SET search_path = public`).
  - `extension_in_public` para `btree_gist` (mover para schema `extensions`).
  - `multiple_permissive_policies` em `consultas` para SELECT (`select_amplo` + `select_proprias`) e UPDATE (`update_recepcao` + `update_status_proprio_fisio`) — consolidar policies num único match por action.
  - 11 FKs sem índice coberto (criado_por, atualizado_por, servico_id em várias tabelas) — adicionar índices.
- **Suíte E2E Playwright** (adiada da TASK 002):
  - Setup Playwright + helper de login.
  - Smoke: login + chegada em /app.
  - CF-01: recepção cria paciente/serviço/fisio/consulta → confirma → conclui.
  - CF-04: cancelar, falta, remarcar — verifica histórico e que nenhum consome pacote.
  - Conflito: duas consultas sobrepostas para mesmo fisio bloqueadas com mensagem.
  - Isolamento fisio: fisio logado vê só suas, 403 em cross-fisio.

### Da TASK 006 (prontuário — ainda a planejar)

- **Auditoria de leitura** de dados clínicos sensíveis. Toda consulta ao prontuário gera entrada em `eventos_auditoria_acesso_clinico (usuario_id, paciente_id, consulta_id, ocorrido_em, ip, user_agent_minimizado)`.
- Garantir que leitura via view agregadora também é auditada.

## Itens próprios do hardening

### Observabilidade

- Métricas básicas: contadores de erro por tipo, latência P50/P95/P99 das Server Actions, taxa de login falha.
- Dashboard operacional (mesmo que simples, em Supabase Logs ou Grafana Cloud free).
- Alertas: pico de `login.falha` (brute force), erro 5xx acima do esperado, auditoria sem escrita por X minutos (sinal de problema).

### Backup e recuperação

- Rotina de backup automática do Supabase documentada e **testada** (restaurar em projeto temporário).
- Procedimento de recuperação de desastre escrito, com RTO/RPO alvo.
- Snapshot pré-migration automatizado quando migration é aplicada.

### Threat model

- Threat model completo (STRIDE ou equivalente) revisado.
- Pentest leve interno ou externo nos fluxos críticos: login, prontuário, repasses.

### Compliance e LGPD

- Política de privacidade escrita.
- Processo de solicitação de exclusão de dados pelo titular.
- Documentação de bases legais para processamento (saúde, consentimento).
- Período de retenção de logs e dados definido.
- Minimização verificada: nenhum campo coletado sem uso justificado.

### Qualidade de código

- Cobertura de testes mínima declarada e enforce no CI (ex: 70% em `src/modules/`).
- Lint rules adicionais: `eslint-plugin-security`, regras de `no-console` fora de pontos permitidos.
- Dependency scan (`npm audit`, `snyk` ou GitHub Dependabot).
- SBOM gerado no build.

### Infraestrutura

- Decisão final de hospedagem (Vercel vs outro).
- Configuração de ambientes efêmeros (preview deployments) se aplicável.
- Secrets no cofre do provedor, nunca em git.
- Health check endpoint estendido (status do banco, status Supabase).

### Performance

- Benchmark dos fluxos críticos (abertura da agenda do dia, busca de paciente, fechamento mensal — quando existir) com meta de latência explícita.
- Índices do banco revisados contra query plans reais com dados representativos.

## Definição de pronto

- Todos os itens acima têm status explícito (✅ aplicado, ⚠️ deferido com justificativa, ❌ não aplicável).
- Threat model aprovado por responsável.
- Backup testado nos últimos 30 dias.
- Nenhum advisor `WARN` ou `ERROR` do Supabase sem decisão registrada.
- Nenhum secret em código ou histórico de git.
- CI roda security advisors a cada PR.
- `npm run validate` continua passando.

## Observações

Este arquivo é **vivo**: cada TASK intermediária (003–008) deve adicionar aqui seus itens de hardening deferidos para que nada se perca.
