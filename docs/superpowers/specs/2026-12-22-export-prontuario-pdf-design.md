# TASK — Exportação de prontuário em PDF com identidade da clínica

Data: 2026-12-22
Autor: brainstorming com responsável do produto
Status: aprovada (pendente revisão humana do arquivo)

## Objetivo

Permitir que fisioterapeuta, gestor e admin exportem em PDF o prontuário completo de um paciente (dados cadastrais + avaliação/plano + evoluções por consulta), com identidade visual da clínica (logo, nome, CNPJ, responsável técnico), assinatura do profissional que exportou (nome + CREFITO) e marca de confidencialidade LGPD em todas as páginas.

Substitui o antigo "prontuário Excel" (ver `MODELO PRONTUARIO PDF.pdf` como referência de dados que precisam aparecer) por uma saída profissional, derivada do modelo real do sistema. O PDF é gerado server-side, auditado via `eventos_leitura_prontuario` antes de ser servido, e baixado em um clique.

## Fora de escopo

- Envio automático do PDF por e-mail ou WhatsApp — download manual apenas.
- Assinatura digital certificada (ICP-Brasil) — assinatura visual com CREFITO basta pro MVP.
- Anexos clínicos (fotos, exames, laudos externos) — herda o escopo da feature prontuário.
- Exportação em lote (vários pacientes de uma vez) — um paciente por vez.
- Export de histórico de edições do prontuário/evolução — só versões correntes.
- Personalização de tema de PDF por clínica (fonte, cores) — identidade padrão AF Fisio no primeiro release.
- Templates/modelos de PDF alternativos (ex.: ficha reduzida pra convênio) — um layout único com filtros.

## Decisões-chave

### D1 — Geração server-side com @react-pdf/renderer
Instalamos `@react-pdf/renderer` (~250kb, Node puro, sem dependência de Chromium). API route `GET /api/pacientes/[id]/prontuario/pdf` renderiza o documento e retorna o binário `application/pdf`. Alternativas descartadas:
- **`window.print()` em HTML**: paginação imprecisa, numeração "X de Y" difícil, auditoria LGPD teria que confiar em evento disparado do cliente, header/footer do sistema varia por navegador.
- **Puppeteer/Playwright**: Chromium pesa ~300MB, exige `@sparticuz/chromium` em Vercel, cold start de 2-5s, custo operacional real.

Trade-off aceito: `@react-pdf/renderer` tem sistema de estilo próprio (`StyleSheet.create`), não Tailwind. Ganhamos em controle de paginação, download direto, auditoria server-side e simplicidade de deploy.

### D2 — Configuração da clínica como entidade de primeira classe
Nova tabela `configuracao_clinica` (linha única, singleton) com nome fantasia, CNPJ, endereço, telefone, e-mail, nome e CRF do responsável técnico, e path da logo no Supabase Storage. Tela `/app/configuracoes/clinica` permite edição por admin_tecnico/gestor.

**Campos obrigatórios pra permitir export** (ausentes = `clinica_nao_configurada` no servidor):
- `nome_fantasia`
- `responsavel_tecnico_nome`
- `responsavel_tecnico_crefito`

Resto (CNPJ, endereço, telefone, e-mail, logo) é opcional — aparece no PDF se preenchido, não bloqueia.

Motivo: PDF sem identidade da clínica e sem responsável técnico com registro não tem sustento profissional nem legal. CNPJ/endereço ajudam em convênio, mas não bloqueiam uso interno. Centraliza identidade pra outras features futuras (recibos, cobranças impressas).

### D3 — Auditoria LGPD com motivo
Adiciona coluna `motivo text not null default 'leitura_tela'` em `eventos_leitura_prontuario` com CHECK restrito a `('leitura_tela', 'export_pdf')`. Linhas existentes recebem `leitura_tela` via default. O insert existente em `buscarProntuarioDoPaciente` é atualizado pra passar `motivo: 'leitura_tela'` explicitamente — fica trivial filtrar por motivo depois, sem depender do default.

A exportação registra evento `export_pdf` **depois** da validação de acesso e **antes** da renderização do PDF: ordem exata é (1) `temAcessoAoProntuario` → (2) `SELECT prontuario_id` → (3) `INSERT eventos_leitura_prontuario motivo='export_pdf'` → (4) render. Se qualquer passo falha, retorna 403/500 e nenhum PDF é servido. Previne auditar tentativas inválidas de export.

Fecha parcialmente a lacuna conhecida do MVP: export via UI oficial fica rastreável por motivo distinto; leitura via REST direto continua lacuna aberta (TASK 009).

### D4 — Assinatura do exportador, não do autor
O rodapé exibe "Exportado por **{nome do fisio logado}**, CREFITO {registro_profissional}, em {data/hora local}". Não é assinatura do autor de cada evolução (isso já consta em cada card). É rastreabilidade de quem gerou o documento físico.

Usa `fisioterapeutas.registro_profissional` que já existe. Se o usuário logado for gestor/admin sem registro, assina como "**{nome}**, {papel}" sem CREFITO.

### D5 — Filtros de escopo via query string
Um único botão "Exportar PDF" no topo de `/app/pacientes/[id]/prontuario` abre modal shadcn com opções:
- **Incluir avaliação/plano** (prontuário) — default ligado.
- **Incluir evoluções** — default ligado.
- **Período das evoluções** — default "todas"; seletor opcional `de`/`até` baseado em `consulta.inicio_em`.
- **Dados cadastrais** — rádio: `completo` (CPF, endereço, responsável) ou `resumido` (nome, telefone, data de nascimento). Default `completo`.

Opções viram query string da API route; servidor filtra e monta.

### D6 — Markdown convertido pra componentes React-PDF
Prontuário e evoluções são Markdown. Uso `react-markdown` com `components` mapeando `h1/h2/h3`, `p`, `ul/ol/li`, `strong`, `em`, `code`, `blockquote`, `a`, `table` pra componentes `<Text>`/`<View>` do React-PDF com styles definidos. Tags HTML cruas são ignoradas (já sanitizadas no editor). Tabelas Markdown viram `<View>` com linhas/células.

### D7 — Layout A4 retrato, margem 20mm, header e footer repetidos
- Cabeçalho (toda página): logo da clínica à esquerda (max 40×40mm), nome fantasia + CNPJ + endereço + telefone à direita, linha divisória.
- Corpo: seções na ordem — dados do paciente → avaliação/plano → evoluções (do mais recente pro mais antigo).
- Rodapé (toda página): marca d'água leve "Documento confidencial — LGPD · dados pessoais sensíveis", assinatura do exportador, nome do paciente, "Página X de Y", timestamp ISO curto.
- Quebra de página automática entre cada evolução se ultrapassar espaço; títulos de seção não ficam órfãos.
- **Evoluções em ordem crescente** (da mais antiga pra mais recente), coerente com a listagem da tela de consultas (commit 0354427). PDF vira um diário cronológico do tratamento.

## Modelo de dados

```
configuracao_clinica                 (singleton — só 1 linha, seeded na migration)
├── id uuid PK = '00000000-0000-0000-0000-000000000001'
├── nome_fantasia text            (nullable; vazio = "não configurada")
├── cnpj text                     (nullable; formato validado 00.000.000/0000-00 no cliente)
├── endereco_logradouro, endereco_numero, endereco_complemento,
│   endereco_bairro, endereco_cidade, endereco_uf, endereco_cep  text (nullable)
├── telefone text                 (nullable)
├── email text                    (nullable)
├── responsavel_tecnico_nome text (nullable)
├── responsavel_tecnico_crefito text (nullable)
├── logo_storage_path text        (nullable)
├── criado_em timestamptz default now()
├── atualizado_em timestamptz default now()
├── atualizado_por uuid references auth.users
└── CHECK (id = '00000000-0000-0000-0000-000000000001')  -- força singleton

eventos_leitura_prontuario
└── + motivo text not null default 'leitura_tela'
    CHECK (motivo in ('leitura_tela', 'export_pdf'))
```

A migration **faz seed da linha singleton** com todos os campos nulos. Isso simplifica o form `/app/configuracoes/clinica` — sempre faz UPDATE, nunca INSERT. A detecção de `clinica_nao_configurada` fica no servidor, baseada em lista de campos obrigatórios da configuração (ver D2 e código de erro `clinica_nao_configurada`).

### Invariantes garantidas no banco

| Invariante | Mecanismo |
|---|---|
| `configuracao_clinica` é singleton | CHECK em id fixo + UNIQUE |
| `motivo` em evento de leitura é válido | CHECK constraint |
| Bucket `branding` só aceita admin_tecnico/gestor em INSERT/UPDATE/DELETE | Storage policy |
| Leitura da logo é pública (anon) | Storage policy SELECT |
| Nenhum CPF vai pra log/erro em caso de falha no PDF | Logger sanitizado; validação Zod antes de montar |

### Storage

Bucket público `branding` (RLS: leitura por anon/authenticated, escrita por admin_tecnico/gestor). Upload via tela de configuração grava em `clinica/logo.{png|jpg|webp}` e salva o path em `configuracao_clinica.logo_storage_path`. API route do PDF baixa o binário via wrapper `carregarLogoClinica()` — hoje `fetch` da URL pública, encapsulado pra trocar pra signed URL sem mexer na renderização. Pre-fetch como `ArrayBuffer` antes de montar o `<Document>` porque React-PDF bloqueia na I/O de `<Image src>`.

## Permissões

### Capacidades novas

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
|---|---|---|---|---|
| `prontuarios.exportar.vinculados` | — | ✅ | — | — |
| `prontuarios.exportar.todos` | — | — | ✅ | ✅ |
| `clinica.configurar` | — | — | ✅ | ✅ |

Export de prontuário reusa a regra de leitura (`temAcessoAoProntuario`): quem já pode ler, pode exportar. As duas capacidades acima são *derivadas* da leitura, só existem pra possibilitar restrição futura sem mudança estrutural.

### RLS

**configuracao_clinica:**
```sql
-- SELECT: todos autenticados (precisam ler pra montar PDF)
create policy config_select on public.configuracao_clinica for select
  using (auth.role() = 'authenticated');

-- UPDATE: só gestor/admin
create policy config_update on public.configuracao_clinica for update
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

-- INSERT e DELETE: negados (linha é seeded na migration e é singleton permanente).
```

**eventos_leitura_prontuario (atualização):**
Policy `eventos_leitura_insert` já aceita insert de fisio/gestor/admin; `motivo` fica validado pelo CHECK.

## Fluxo de UI

### Botão "Exportar PDF" na página do prontuário
Topo de `/app/pacientes/[id]/prontuario`, à direita do título. Aparece só se usuário tem capacidade `prontuarios.ler.*` (quem lê, exporta).

Clique abre modal shadcn com os filtros descritos em D5. Botão "Gerar PDF" chama `POST /api/pacientes/[id]/prontuario/pdf` com as opções no body, faz download via `URL.createObjectURL(blob)`.

Estado de loading: spinner no botão + "Gerando PDF..." (gera em <3s pra prontuários normais).

Estado de erro: toast com mensagem curta (`"Clínica não configurada — configure em Configurações > Clínica"` ou `"Sem permissão pra exportar"` ou `"Falha ao gerar — tente de novo"`).

### Tela `/app/configuracoes/clinica`
Nova seção. Formulário único com todos os campos de `configuracao_clinica` + uploader de logo (drag-and-drop shadcn, aceita PNG/JPG/WEBP até 1MB, preview inline). Botão "Salvar" só pra gestor/admin; outros papéis não enxergam o link no menu lateral.

CNPJ validado por regex e checksum simples (opcional no MVP: só formato).

### API route
```
POST /api/pacientes/[id]/prontuario/pdf
  body: { incluir_avaliacao, incluir_evolucoes, de?, ate?, cadastro }

200 application/pdf (stream)
403 { codigo: 'sem_acesso' | 'sem_capacidade' }
404 { codigo: 'paciente_nao_encontrado' }
500 { codigo: 'clinica_nao_configurada' | 'falha_renderizacao' }
```

`POST` (não `GET`) por três motivos: evita que F5 ou prefetch do navegador gere linha espúria em `eventos_leitura_prontuario`; corpo com Zod é mais limpo que query string; não polui histórico do navegador com URL que dispara side-effect.

Runtime explícito: `export const runtime = 'nodejs'` no route handler — `@react-pdf/renderer` usa `Buffer`/streams Node, incompatível com Edge.

Ordem de operações na route:
1. `carregarSessaoAtual()` + valida papel.
2. `temAcessoAoProntuario({ papeis, fisioId, consultasDoPaciente })` — mesma função da tela. Falha = 403 `sem_acesso`.
3. `SELECT prontuarios.id WHERE paciente_id = ?` — resultado vazio = 404.
4. `INSERT eventos_leitura_prontuario { prontuario_id, leitor_id, motivo: 'export_pdf' }`. Falha = 403.
5. Carrega `configuracao_clinica` (linha singleton seeded) — campos obrigatórios ausentes = 500 `clinica_nao_configurada`.
6. Baixa logo via wrapper `carregarLogoClinica()` como `ArrayBuffer` (hoje fetch da URL pública; wrapper permite trocar pra signed URL depois).
7. Monta `<Document>` React-PDF.
8. `renderToBuffer()` → retorna com `Content-Disposition: attachment; filename="prontuario-{paciente_slug}-{YYYYMMDD}.pdf"`.

### Componentes React-PDF

Em `src/modules/clinical/pdf/`:

```
documento-prontuario.tsx      <Document> raíz com <Page>
secao-cabecalho.tsx           logo + identidade da clínica (fixed top)
secao-rodape.tsx              assinatura + marca LGPD + Página X/Y (fixed bottom)
secao-dados-paciente.tsx      bloco cadastral (completo|resumido)
secao-avaliacao.tsx           prontuário.corpo via markdown-react-pdf
secao-evolucoes.tsx           lista de evoluções ordenadas
componente-evolucao.tsx       card por consulta: data, fisio autor, corpo
markdown-para-pdf.tsx         mapeamento Markdown → Text/View
estilos.ts                    StyleSheet.create compartilhado
```

### Server (`src/modules/clinical/server/export-pdf.ts`)

```ts
exportarProntuarioPdf({
  pacienteId: string,
  opcoes: OpcoesExportPdf,
  sessao: SessaoAtual,
}): Promise<Buffer>
```

Puro, testável. Recebe dados já carregados (sessão, paciente, prontuário, evoluções filtradas, configuração da clínica, logo). Retorna buffer. A API route faz o trabalho de IO.

## Casos de borda tratados

| Caso | Comportamento |
|---|---|
| Clínica sem configuração | 500 `clinica_nao_configurada`; botão no front orienta pra tela |
| Logo ausente | PDF sai sem logo, só com dados textuais da clínica |
| Logo corrompida ou >1MB | Upload rejeita; fallback do PDF ignora e segue sem logo |
| Paciente sem CPF/endereço | Campos vazios aparecem como "—"; não falha |
| Prontuário vazio (`corpo = ''`) | Seção aparece com "— sem avaliação registrada —" |
| Nenhuma evolução no período | Seção aparece com "— nenhuma evolução no período —" |
| Evolução removida | Não aparece no PDF (default); nota de rodapé opcional em v2 |
| Evolução pendente (vazia) | Aparece com "⚠️ pendente de preenchimento" |
| Fisio sem vínculo tenta exportar | RLS bloqueia leitura do prontuário; API retorna 403 |
| Export dispara `insert` em `eventos_leitura_prontuario` mas RLS nega | API retorna 403, nenhum PDF servido |
| Fisio logado sem CREFITO preenchido | Rodapé mostra nome + "(CREFITO não informado)" |
| Prontuário com 500 páginas de Markdown | Renderização pode estourar memória; limite de 50k chars já existe no banco |
| PDF solicitado durante edição concorrente | Usa estado persistido; edição em andamento só aparece após salvar |
| Caracteres especiais / emoji no Markdown | React-PDF usa fontes com cobertura Unicode; emoji pode cair pra tofu — aceito |
| Markdown malicioso | Já sanitizado no editor; render de PDF ignora HTML cru |
| Nome de arquivo com caracteres do paciente | Slugify: ASCII, `-` separador, lowercase |

### Códigos de erro

- `sem_acesso` — fisio tenta exportar sem vínculo.
- `sem_capacidade` — papel não tem capacidade de leitura.
- `paciente_nao_encontrado` — ID inválido ou RLS negou SELECT.
- `clinica_nao_configurada` — `configuracao_clinica` vazia ou sem campos obrigatórios.
- `falha_renderizacao` — erro genérico do React-PDF; log server-side detalhado, cliente recebe só o código.

## Testes

### Unitários (vitest)

- `exportarProntuarioPdf` com paciente completo + 3 evoluções preenchidas: buffer não vazio, começa com `%PDF-`.
- Mesmo com prontuário vazio: inclui seção "— sem avaliação registrada —".
- Filtro de período: evoluções fora do range excluídas.
- Filtro `cadastro=resumido`: CPF e endereço não aparecem no buffer (verificação textual).
- Markdown com headings/listas/bold: renderização não lança.
- `slugify` do nome do paciente: casos com acento, caractere especial, nome composto.
- Validação Zod de `OpcoesExportPdf`: datas inválidas, combinação `incluir_avaliacao=0 && incluir_evolucoes=0` rejeitada.
- Capacidades novas: 3 novas × 4 papéis = 12 asserções.

### Integração (banco real + RLS)

- Config singleton: insert com ID diferente bloqueado por CHECK.
- Insert de `eventos_leitura_prontuario` com `motivo='export_pdf'` registrado.
- Insert com `motivo='qualquer'` bloqueado por CHECK.
- Storage `branding/clinica/logo.png`: upload por admin OK, por fisio bloqueado.
- SELECT em `configuracao_clinica` permitido pra `authenticated`, bloqueado pra `anon`.

### Smoke manual (checklist no STATE)

1. Admin preenche `/app/configuracoes/clinica` com nome, CNPJ, endereço, telefone, responsável técnico, CRF e faz upload da logo.
2. Fisio A (vinculado a paciente X) acessa `/app/pacientes/X/prontuario`, clica em "Exportar PDF", default options, baixa arquivo.
3. Abre PDF: logo correta, dados da clínica corretos, dados do paciente X, avaliação, 3 evoluções mais recentes primeiro, rodapé com "Fisio A, CREFITO 12345-F, 22/12/2026 14:35".
4. Nova linha em `eventos_leitura_prontuario` com `motivo='export_pdf'`.
5. Fisio B (sem vínculo) tenta `GET /api/pacientes/X/prontuario/pdf` direto — recebe 403.
6. Fisio A escolhe `cadastro=resumido` + período últimos 30 dias — PDF sai sem CPF e só com evoluções do período.
7. Recepção não vê botão "Exportar PDF" nem link pra `/app/configuracoes/clinica`.
8. Admin apaga a logo no Storage e exporta — PDF sai sem logo, sem erro.
9. Admin limpa um dos campos obrigatórios da config (ex.: `nome_fantasia`) e exporta — API retorna `clinica_nao_configurada`.
10. Paciente sem evoluções no período escolhido — seção mostra mensagem apropriada.

## Dependências e ordem

- Depende: TASK 006 (prontuário clínico) — Done; sistema de capacidades e sessão (`carregarSessaoAtual`); Supabase Storage habilitado.
- Desbloqueia: feature futura de recibos/cobranças com identidade da clínica (reusa `configuracao_clinica`).

Ordem sugerida de execução (a ser detalhada no plano):
1. Migration: `configuracao_clinica` + coluna `motivo` em `eventos_leitura_prontuario` + bucket Storage.
2. Domínio: types + Zod de `OpcoesExportPdf` + `exportarProntuarioPdf`.
3. Tela `/app/configuracoes/clinica` (form + upload).
4. Componentes React-PDF.
5. API route + botão "Exportar PDF" na página do prontuário.
6. Testes unitários + integração + smoke manual.

## Arquivos principais

- **Banco:** `supabase/migrations/<ts>_configuracao_clinica_e_motivo_leitura.sql`.
- **Domínio:** `src/modules/clinic-config/domain/` (types, Zod da config) e `src/modules/clinical/domain/export-pdf-schema.ts`.
- **Server:** `src/modules/clinic-config/server/configuracao-queries.ts`, `src/modules/clinic-config/server/configuracao-actions.ts`, `src/modules/clinical/server/export-pdf.ts`.
- **PDF:** `src/modules/clinical/pdf/` (componentes React-PDF).
- **API route:** `src/app/api/pacientes/[id]/prontuario/pdf/route.ts`.
- **UI:** `src/app/app/configuracoes/clinica/`, botão em `src/app/app/pacientes/[id]/prontuario/botao-exportar-pdf.tsx`.
- **Capacidades:** extensão de `src/modules/identity/domain/capacidades.ts`.

## Referências

- `docs/features/prontuario-clinico.md` — feature base.
- `docs/superpowers/specs/2026-10-14-prontuario-clinico-design.md` — modelo clínico.
- `docs/domain-rules.md` — sigilo, rastreabilidade.
- `docs/security/permissions-matrix.md` — matriz de capacidades (será expandida).
- `docs/decisions/0010-gestor-acesso-total.md` — base pro acesso total do gestor.
- `MODELO PRONTUARIO PDF.pdf` (repo raiz) — referência de dados do prontuário antigo.
- [@react-pdf/renderer docs](https://react-pdf.org/) — biblioteca de renderização.

## O que fica para o builder decidir

- Escolha de fonte do PDF (Helvetica built-in vs. Inter via `Font.register`): aceito a built-in no MVP se latência de carregar fonte custom aumentar tempo de resposta; pode trocar sem afetar design.
- Formato exato da assinatura no rodapé (texto corrido vs. bloco com linha divisória).
- Ícones Lucide no PDF: não suportados nativamente; usar labels textuais em vez de ícone.
- Compressão de imagem da logo antes do render (se logo >500kb, resize em memória).

## Decisões pós-review

Resolvidas após builder-check:

- **D3 ajustado:** linhas existentes de `eventos_leitura_prontuario` ganham `motivo='leitura_tela'` via default; `buscarProntuarioDoPaciente` passa a informar `motivo` explicitamente. Ordem na API route: valida acesso → busca `prontuario_id` → insere evento → renderiza (não insere antes de validar).
- **D5 ajustado:** API route é `POST`, não `GET` — evita reexecução por F5/prefetch e usa Zod no body. Runtime explícito `nodejs`.
- **D7 ajustado:** evoluções em ordem crescente (ver fim de D7).
- **Modelo de dados ajustado:** só `id` é NOT NULL. Linha singleton nasce seeded pela migration com tudo nulo; form só faz UPDATE. INSERT e DELETE da config negados por policy.
- **Logo:** via wrapper `carregarLogoClinica()` que hoje faz `fetch` da URL pública e pre-fetch pra `ArrayBuffer` antes de montar o `<Document>`; permite trocar pra signed URL sem mexer no render.
- **Campos obrigatórios da clínica:** `nome_fantasia`, `responsavel_tecnico_nome`, `responsavel_tecnico_crefito`. Resto é opcional.
