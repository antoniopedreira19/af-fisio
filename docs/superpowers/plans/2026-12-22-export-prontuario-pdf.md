# Export de prontuário em PDF — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que fisioterapeuta, gestor e admin exportem em PDF o prontuário de um paciente (dados + avaliação + evoluções) com identidade visual da clínica, auditado via `eventos_leitura_prontuario` e baixado em um clique.

**Architecture:** Geração server-side com `@react-pdf/renderer` (Node puro, sem Chromium). Nova tabela singleton `configuracao_clinica` + bucket público `branding` guardam identidade. API route `POST /api/pacientes/[id]/prontuario/pdf` valida acesso → busca prontuário → insere auditoria `motivo='export_pdf'` → carrega config + logo → renderiza buffer → stream. UI: botão no topo da página de prontuário abre modal com filtros (avaliação, evoluções, período, cadastro completo/resumido).

**Tech Stack:** Next.js 16 (App Router) + React 19 + TypeScript strict + Supabase (Postgres + RLS + Storage) + `@react-pdf/renderer` + `react-markdown` + Zod + react-hook-form + sonner + Tailwind v4 + shadcn/ui + vitest. Padrões: `ResultadoAcao<T>`, concorrência otimista via `atualizado_em`, triggers/policies por `tem_papel`.

**Spec:** `docs/superpowers/specs/2026-12-22-export-prontuario-pdf-design.md`

## Global Constraints

- Nomes físicos em PT-BR, snake_case, sem acentos.
- `configuracao_clinica` é singleton seeded na migration; INSERT e DELETE negados; só UPDATE.
- `id` da singleton: `'00000000-0000-0000-0000-000000000001'` (CHECK no banco).
- Campos obrigatórios pra permitir export: `nome_fantasia`, `responsavel_tecnico_nome`, `responsavel_tecnico_crefito`.
- Coluna nova `motivo` em `eventos_leitura_prontuario`: `not null default 'leitura_tela'`, CHECK IN `('leitura_tela', 'export_pdf')`.
- Bucket Storage `branding`: SELECT público, INSERT/UPDATE/DELETE só gestor/admin.
- Layout PDF: A4 retrato, margens 20mm, cabeçalho e rodapé repetidos em toda página, numeração "Página X de Y", marca d'água leve "Documento confidencial — LGPD · dados pessoais sensíveis".
- **Evoluções ordenadas em ordem crescente** (mais antiga → mais recente), coerente com commit `0354427`.
- API route: `POST` (não `GET`), `export const runtime = 'nodejs'`.
- Ordem na API route: sessão → `temAcessoAoProntuario` → `SELECT prontuario_id` → `INSERT eventos_leitura_prontuario motivo='export_pdf'` → carregar config + logo → render.
- Nome do arquivo: `prontuario-{slug-paciente}-{YYYYMMDD}.pdf`.
- Markdown sanitizado no editor; PDF ignora HTML cru no corpo.
- Capacidades novas: `prontuarios.exportar.vinculados` (fisio), `prontuarios.exportar.todos` (gestor, admin), `clinica.configurar` (gestor, admin).

## Review Focus

Entradas que a spec implica mas podem morder — cada uma tem teste no task indicado:

1. **Fisio sem vínculo chama a API direto por URL** — API retorna 403 `sem_acesso` e **não** insere linha em `eventos_leitura_prontuario`. Teste na Task 7.
2. **Clínica com um dos 3 campos obrigatórios vazio** (ex.: `nome_fantasia` em branco) — API retorna 500 `clinica_nao_configurada`, nenhum PDF servido. Teste na Task 6.
3. **Logo deletada do Storage depois do path salvo na config** — PDF gera sem logo, sem erro 500. Teste na Task 6.
4. **Filtros vazios** (`incluir_avaliacao=false && incluir_evolucoes=false`) — Zod rejeita antes de chegar no servidor. Teste na Task 2.
5. **Período invertido** (`ate < de`) — Zod rejeita. Teste na Task 2.

---

## Task 1: Migration — config da clínica, Storage, motivo em auditoria, capacidades

**Files:**
- Create: `supabase/migrations/20261222100000_configuracao_clinica_e_motivo_leitura.sql`
- Modify: `src/lib/supabase/database.types.ts` (regenerar após `supabase db push`)
- Modify: `src/modules/identity/domain/capacidades.ts`
- Modify: `tests/unit/capacidades.test.ts`
- Modify: `src/modules/clinical/server/prontuario-queries.ts` (passar `motivo: 'leitura_tela'` explícito)

**Interfaces:**
- Produces:
  - Tabela `public.configuracao_clinica` com linha singleton seeded (id fixo, campos nulos).
  - Coluna `motivo` em `eventos_leitura_prontuario` com CHECK.
  - Bucket `branding` com policies.
  - Capacidades: `prontuarios.exportar.vinculados`, `prontuarios.exportar.todos`, `clinica.configurar`.

- [ ] **Step 1: Escrever a migration**

Em `supabase/migrations/20261222100000_configuracao_clinica_e_motivo_leitura.sql`:

```sql
-- Singleton de configuração da clínica
create table public.configuracao_clinica (
  id uuid primary key check (id = '00000000-0000-0000-0000-000000000001'),
  nome_fantasia text,
  cnpj text,
  endereco_logradouro text,
  endereco_numero text,
  endereco_complemento text,
  endereco_bairro text,
  endereco_cidade text,
  endereco_uf text,
  endereco_cep text,
  telefone text,
  email text,
  responsavel_tecnico_nome text,
  responsavel_tecnico_crefito text,
  logo_storage_path text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users(id)
);

insert into public.configuracao_clinica (id) values ('00000000-0000-0000-0000-000000000001');

alter table public.configuracao_clinica enable row level security;

create policy config_select on public.configuracao_clinica for select
  using (auth.role() = 'authenticated');

create policy config_update on public.configuracao_clinica for update
  using (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'));

revoke insert, delete on public.configuracao_clinica from anon, authenticated;

-- Motivo em eventos de leitura
alter table public.eventos_leitura_prontuario
  add column motivo text not null default 'leitura_tela'
  check (motivo in ('leitura_tela', 'export_pdf'));

-- Bucket Storage
insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do nothing;

create policy "branding_select_public" on storage.objects for select
  using (bucket_id = 'branding');

create policy "branding_write_admin" on storage.objects for insert
  with check (
    bucket_id = 'branding'
    and (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  );

create policy "branding_update_admin" on storage.objects for update
  using (
    bucket_id = 'branding'
    and (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  );

create policy "branding_delete_admin" on storage.objects for delete
  using (
    bucket_id = 'branding'
    and (public.tem_papel('gestor') or public.tem_papel('admin_tecnico'))
  );
```

- [ ] **Step 2: Aplicar e regerar types**

Run: `npx supabase db push` seguido de `npx supabase gen types typescript --local > src/lib/supabase/database.types.ts`

- [ ] **Step 3: Adicionar capacidades novas em `capacidades.ts`**

Adicionar `'prontuarios.exportar.vinculados'`, `'prontuarios.exportar.todos'`, `'clinica.configurar'` ao array `CAPACIDADES` e ao mapa `PAPEIS_POR_CAPACIDADE`:
- `prontuarios.exportar.vinculados` → `["fisioterapeuta"]`
- `prontuarios.exportar.todos` → `["gestor", "admin_tecnico"]`
- `clinica.configurar` → `["gestor", "admin_tecnico"]`

- [ ] **Step 4: Atualizar `buscarProntuarioDoPaciente` pra passar motivo explícito**

Em `src/modules/clinical/server/prontuario-queries.ts`, substituir o insert por:
```ts
await supabase.from("eventos_leitura_prontuario").insert({
  prontuario_id: data.id,
  leitor_id: user.id,
  motivo: 'leitura_tela',
});
```

- [ ] **Step 5: Ampliar `tests/unit/capacidades.test.ts`**

Adicionar asserções pra as 3 capacidades novas × 4 papéis = 12 casos. Casos positivos (fisio tem exportar.vinculados; gestor+admin têm exportar.todos e clinica.configurar) e negativos (recepção não tem nenhuma das 3; fisio não tem exportar.todos nem clinica.configurar).

- [ ] **Step 6: Rodar validação**

Run: `npm run test -- capacidades && npm run typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20261222100000_configuracao_clinica_e_motivo_leitura.sql \
        src/lib/supabase/database.types.ts \
        src/modules/identity/domain/capacidades.ts \
        src/modules/clinical/server/prontuario-queries.ts \
        tests/unit/capacidades.test.ts
git commit -m "feat(export-pdf): migration de configuracao_clinica, motivo em auditoria e capacidades"
```

---

## Task 2: Domain — Zod schemas, tipos e helpers puros

**Files:**
- Create: `src/modules/clinic-config/domain/configuracao-types.ts`
- Create: `src/modules/clinic-config/domain/configuracao-schema.ts`
- Create: `src/modules/clinic-config/domain/configuracao-validacao.ts`
- Create: `src/modules/clinical/domain/export-pdf-schema.ts`
- Create: `src/modules/clinical/domain/slugify-paciente.ts`
- Create: `tests/unit/configuracao-validacao.test.ts`
- Create: `tests/unit/export-pdf-schema.test.ts`
- Create: `tests/unit/slugify-paciente.test.ts`

**Interfaces:**
- Consumes: tipos `configuracao_clinica` do Task 1.
- Produces:
  - `ConfiguracaoClinica` (type) e `AtualizarConfiguracaoClinicaInput` (Zod schema).
  - `OpcoesExportPdf` (Zod schema + type inferido).
  - `camposObrigatoriosPresentes(config: ConfiguracaoClinica): boolean`.
  - `slugifyPaciente(nome: string): string` — ASCII, lowercase, hífens.

- [ ] **Step 1: Escrever testes de `configuracao-validacao.ts`**

```ts
describe("camposObrigatoriosPresentes", () => {
  it("retorna true quando os 3 obrigatorios estao preenchidos", () => {...})
  it("retorna false quando nome_fantasia e null", () => {...})
  it("retorna false quando nome_fantasia e string vazia", () => {...})
  it("retorna false quando nome_fantasia e so espaco em branco", () => {...})
  it("retorna false quando responsavel_tecnico_crefito e null", () => {...})
})
```

- [ ] **Step 2: Rodar — espera FAIL**

Run: `npm run test -- configuracao-validacao`
Expected: FAIL (função não existe).

- [ ] **Step 3: Implementar `camposObrigatoriosPresentes` e tipo `ConfiguracaoClinica`**

Em `configuracao-types.ts`: re-export do `Database["public"]["Tables"]["configuracao_clinica"]["Row"]`.
Em `configuracao-validacao.ts`: função pura que checa `['nome_fantasia','responsavel_tecnico_nome','responsavel_tecnico_crefito']` via `typeof v === 'string' && v.trim().length > 0`.

- [ ] **Step 4: Rodar — espera PASS**

Run: `npm run test -- configuracao-validacao`
Expected: PASS.

- [ ] **Step 5: Escrever testes de `export-pdf-schema.ts`** (cobre Review Focus 4 e 5)

```ts
describe("OpcoesExportPdf", () => {
  it("aceita opcoes default (avaliacao=true, evolucoes=true, cadastro=completo)", () => {...})
  it("rejeita quando avaliacao=false e evolucoes=false", () => {
    // Review Focus 4
  })
  it("rejeita quando ate < de", () => {
    // Review Focus 5
  })
  it("aceita periodo valido (de <= ate)", () => {...})
  it("rejeita cadastro=invalido", () => {...})
  it("rejeita datas em formato errado", () => {...})
})
```

- [ ] **Step 6: Implementar Zod `OpcoesExportPdf` em `export-pdf-schema.ts`**

Schema com `incluir_avaliacao: z.boolean()`, `incluir_evolucoes: z.boolean()`, `de: z.string().date().optional()`, `ate: z.string().date().optional()`, `cadastro: z.enum(['completo','resumido'])`. Refine: pelo menos um dos dois `incluir_*` deve ser true; se `de` e `ate` presentes, `de <= ate`.

- [ ] **Step 7: Rodar — espera PASS**

Run: `npm run test -- export-pdf-schema`
Expected: PASS.

- [ ] **Step 8: Escrever testes de `slugifyPaciente`**

```ts
describe("slugifyPaciente", () => {
  it("transforma acentos em ASCII", () => expect(slugifyPaciente("João Silva")).toBe("joao-silva"))
  it("remove caracteres especiais", () => expect(slugifyPaciente("Maria (Mãe)")).toBe("maria-mae"))
  it("colapsa espacos multiplos", () => expect(slugifyPaciente("Ana  Souza")).toBe("ana-souza"))
  it("lowercase", () => expect(slugifyPaciente("PEDRO")).toBe("pedro"))
  it("vazio vira 'paciente'", () => expect(slugifyPaciente("")).toBe("paciente"))
})
```

- [ ] **Step 9: Implementar `slugifyPaciente`**

Em `src/modules/clinical/domain/slugify-paciente.ts`. Use `.normalize('NFD').replace(/[̀-ͯ]/g,'')` pra remover acentos.

- [ ] **Step 10: Rodar — espera PASS**

Run: `npm run test -- slugify-paciente`
Expected: PASS.

- [ ] **Step 11: Commit**

```bash
git add src/modules/clinic-config/domain src/modules/clinical/domain/export-pdf-schema.ts src/modules/clinical/domain/slugify-paciente.ts tests/unit/configuracao-validacao.test.ts tests/unit/export-pdf-schema.test.ts tests/unit/slugify-paciente.test.ts
git commit -m "feat(export-pdf): schemas e helpers puros do dominio"
```

---

## Task 3: Server — queries e action da configuração da clínica

**Files:**
- Create: `src/modules/clinic-config/server/configuracao-queries.ts`
- Create: `src/modules/clinic-config/server/configuracao-actions.ts`
- Create: `src/modules/clinic-config/server/carregar-logo-clinica.ts`

**Interfaces:**
- Consumes: Task 2 (`ConfiguracaoClinica`, `camposObrigatoriosPresentes`).
- Produces:
  - `buscarConfiguracaoClinica(): Promise<ConfiguracaoClinica>` — sempre retorna a linha singleton.
  - `atualizarConfiguracaoClinica(fd: FormData): Promise<ResultadoAcao<ConfiguracaoClinica>>` — Zod + UPDATE + upload opcional da logo em `branding/clinica/logo.{ext}`.
  - `carregarLogoClinica(path: string | null): Promise<ArrayBuffer | null>` — fetch da URL pública do Storage; retorna `null` se path vazio ou fetch 404.

- [ ] **Step 1: Implementar `buscarConfiguracaoClinica`**

Em `configuracao-queries.ts`: query `select *` filtrando pelo id singleton. Marcado `"server-only"`.

- [ ] **Step 2: Implementar `atualizarConfiguracaoClinica`**

Em `configuracao-actions.ts` (`"use server"`). Valida sessão + capacidade `clinica.configurar`. Zod em `AtualizarConfiguracaoClinicaInput` (todos os campos opcionais, incluindo `logo` como `File | undefined`). Se `logo` presente: upload em `branding/clinica/logo.{ext}` via supabase-js, grava `logo_storage_path`. UPDATE onde `id = singleton`. Retorna `ResultadoAcao<ConfiguracaoClinica>`.

- [ ] **Step 3: Implementar `carregarLogoClinica`**

Em `carregar-logo-clinica.ts`: recebe path, monta `supabase.storage.from('branding').getPublicUrl(path).data.publicUrl`, faz `fetch`, retorna `await res.arrayBuffer()` se OK, `null` em erro/404. Marcado `"server-only"`.

- [ ] **Step 4: Rodar typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/clinic-config/server
git commit -m "feat(export-pdf): queries e action da configuracao da clinica"
```

---

## Task 4: UI — página `/app/configuracoes/clinica` com upload de logo

**Files:**
- Create: `src/app/app/configuracoes/layout.tsx` (só se ainda não existir index de configurações)
- Create: `src/app/app/configuracoes/clinica/page.tsx`
- Create: `src/app/app/configuracoes/clinica/formulario-clinica.tsx`
- Modify: layout principal do app pra adicionar link "Configurações > Clínica" no menu (visível só pra quem tem capacidade `clinica.configurar`)

**Interfaces:**
- Consumes: Task 3 (`buscarConfiguracaoClinica`, `atualizarConfiguracaoClinica`).
- Produces: nenhuma dependência jusante.

- [ ] **Step 1: Página server component**

`page.tsx`: `carregarSessaoAtual()`, bloqueia sem capacidade `clinica.configurar` (redirect `/app/sem-permissao`), chama `buscarConfiguracaoClinica()`, renderiza `<Topbar>` + `<FormularioClinica config={...} />`.

- [ ] **Step 2: Formulário client component**

`formulario-clinica.tsx`: `"use client"` com react-hook-form + Zod resolver + shadcn Form/Input/Label. Seções: Identidade (nome, CNPJ), Endereço, Contato (telefone, email), Responsável técnico (nome, CRFITO), Logo (drag-and-drop input `type=file` aceita png/jpg/webp até 1MB com preview). Botão "Salvar" dispara `atualizarConfiguracaoClinica` + toast de sucesso/erro.

- [ ] **Step 3: Link no menu**

No layout/sidebar principal do app (`src/components/shell/...` ou equivalente), adicionar link "Configurações > Clínica" apontando pra `/app/configuracoes/clinica`, visível só se `sessao.capacidades.has('clinica.configurar')`.

- [ ] **Step 4: Smoke local**

Rodar `npm run dev`, logar como gestor, navegar pra `/app/configuracoes/clinica`, preencher nome + CRF + responsável + upload de logo, verificar que `configuracao_clinica` foi atualizada no banco.

- [ ] **Step 5: Commit**

```bash
git add src/app/app/configuracoes src/components/shell
git commit -m "feat(export-pdf): tela de configuracao da clinica com upload de logo"
```

---

## Task 5: PDF — componentes React-PDF

**Files:**
- Create: `src/modules/clinical/pdf/estilos.ts`
- Create: `src/modules/clinical/pdf/markdown-para-pdf.tsx`
- Create: `src/modules/clinical/pdf/secao-cabecalho.tsx`
- Create: `src/modules/clinical/pdf/secao-rodape.tsx`
- Create: `src/modules/clinical/pdf/secao-dados-paciente.tsx`
- Create: `src/modules/clinical/pdf/secao-avaliacao.tsx`
- Create: `src/modules/clinical/pdf/componente-evolucao.tsx`
- Create: `src/modules/clinical/pdf/secao-evolucoes.tsx`
- Create: `src/modules/clinical/pdf/documento-prontuario.tsx`
- Create: `tests/unit/markdown-para-pdf.test.tsx`
- Modify: `package.json` (adicionar `@react-pdf/renderer`, `react-markdown`)

**Interfaces:**
- Consumes: tipos do Task 1 (regen) e Task 2 (`OpcoesExportPdf`).
- Produces:
  - `estilos`: `StyleSheet.create` compartilhado (cores, tipografia A4 margens).
  - `MarkdownParaPdf({ corpo }: { corpo: string })` — React-PDF component.
  - `DocumentoProntuario(props: DocumentoProntuarioProps)` — `<Document>` raíz.

- [ ] **Step 1: Instalar dependências**

Run: `npm install @react-pdf/renderer react-markdown`

- [ ] **Step 2: Escrever teste de `markdown-para-pdf.tsx`** (cobre Review Focus 5)

```tsx
describe("MarkdownParaPdf", () => {
  it("renderiza headings, listas, bold sem lancar", async () => {
    const corpo = "# Titulo\n\n- item 1\n- **item 2**"
    const buffer = await pdf(<Document><Page><MarkdownParaPdf corpo={corpo} /></Page></Document>).toBuffer()
    expect(buffer.toString('ascii', 0, 4)).toBe('%PDF')
  })
  it("ignora HTML cru malicioso (<script>)", async () => {
    // Review Focus 5
    const corpo = "Normal\n\n<script>alert(1)</script>\n\nTexto"
    const buffer = await pdf(<Document><Page><MarkdownParaPdf corpo={corpo} /></Page></Document>).toBuffer()
    expect(buffer.toString('ascii', 0, 4)).toBe('%PDF')
    // Verifica que a string "alert(1)" não aparece como código executável — só como texto literal ou ausente
  })
  it("renderiza corpo vazio sem lancar", async () => {...})
})
```

- [ ] **Step 3: Rodar — espera FAIL**

Run: `npm run test -- markdown-para-pdf`
Expected: FAIL.

- [ ] **Step 4: Implementar `estilos.ts`**

`StyleSheet.create` com tokens: `pagina` (padding 20mm), `cabecalho`, `rodape` (fixed bottom), `h1/h2/h3`, `paragrafo`, `lista`, `bold`, `cardEvolucao`, `dadosGrid`, `marcaDagua`. Fonte Helvetica built-in no MVP.

- [ ] **Step 5: Implementar `markdown-para-pdf.tsx`**

Usa `react-markdown` com `components` mapeando `h1 → <Text style={h1}>`, `p → <Text style={paragrafo}>`, `ul/li → <View style={lista}>`, `strong → <Text style={bold}>`, etc. `skipHtml: true` pra ignorar tags cruas.

- [ ] **Step 6: Rodar — espera PASS**

Run: `npm run test -- markdown-para-pdf`
Expected: PASS.

- [ ] **Step 7: Implementar `secao-cabecalho.tsx`**

Recebe `{ logo: Buffer | null, clinica: ConfiguracaoClinica }`. Logo à esquerda (`<Image src={logo}>` com `max 40x40mm`); se `logo === null`, pula. Direita: `<Text>nome_fantasia</Text>`, CNPJ, endereço formatado, telefone. Linha divisória `<View borderBottom>`.

- [ ] **Step 8: Implementar `secao-rodape.tsx`**

`fixed` bottom. Recebe `{ nomePaciente, exportador: { nome, crefito | null, papel } }`. Linha 1: marca d'água "Documento confidencial — LGPD · dados pessoais sensíveis". Linha 2: "Exportado por {nome}, CREFITO {crefito}, em {new Date().toLocaleString('pt-BR')}" (se sem CREFITO: "por {nome} ({papel})"). Linha 3 com `<Text render={({ pageNumber, totalPages }) => ...}>` — formato: "{slugPaciente} · Página {pageNumber} de {totalPages}".

- [ ] **Step 9: Implementar `secao-dados-paciente.tsx`**

Recebe `{ paciente, cadastro: 'completo' | 'resumido' }`. Grid de 2 colunas. Em `resumido`: só nome, telefone, data_nascimento. Em `completo`: tudo (CPF, data_nascimento, email, endereço completo, responsável). Campo ausente mostra "—".

- [ ] **Step 10: Implementar `secao-avaliacao.tsx`**

Recebe `{ corpo: string }`. Render `<MarkdownParaPdf corpo={corpo}>` se não vazio; senão `<Text style={placeholder}>— sem avaliação registrada —</Text>`.

- [ ] **Step 11: Implementar `componente-evolucao.tsx`**

Recebe `{ evolucao, consulta, autor }`. Card com `break` prop no `<View>` pra evitar quebra feia. Linha 1: `<Text bold>{dataFormatada}</Text>` + "— Dr(a). {autor.nome_completo}". Linha 2+: `<MarkdownParaPdf corpo={evolucao.corpo}>` ou `<Text style={placeholder}>⚠️ pendente de preenchimento</Text>`.

- [ ] **Step 12: Implementar `secao-evolucoes.tsx`**

Recebe `{ evolucoes, consultasPorId, fisiosPorId }`. Filtra as com `removido_em === null`, ordena por `consulta.inicio_em` **ascendente**, mapeia cada uma pra `<ComponenteEvolucao>`. Se lista vazia: `<Text style={placeholder}>— nenhuma evolução no período —</Text>`.

- [ ] **Step 13: Implementar `documento-prontuario.tsx`**

Componente `<Document>` com uma `<Page size="A4" style={pagina}>`. Children: `<SecaoCabecalho>`, `<SecaoRodape>`, `<SecaoDadosPaciente>`, conditional `<SecaoAvaliacao>`, conditional `<SecaoEvolucoes>`. Título do PDF nos metadados: `Prontuário — {paciente.nome_completo}`.

- [ ] **Step 14: Typecheck**

Run: `npm run typecheck && npm run test -- markdown-para-pdf`
Expected: PASS.

- [ ] **Step 15: Commit**

```bash
git add package.json package-lock.json src/modules/clinical/pdf tests/unit/markdown-para-pdf.test.tsx
git commit -m "feat(export-pdf): componentes React-PDF do documento do prontuario"
```

---

## Task 6: Server — função pura `exportarProntuarioPdf`

**Files:**
- Create: `src/modules/clinical/server/export-pdf.ts`
- Create: `tests/unit/export-pdf.test.ts`

**Interfaces:**
- Consumes: Task 2 (`OpcoesExportPdf`, `slugifyPaciente`, `camposObrigatoriosPresentes`), Task 5 (`DocumentoProntuario`).
- Produces:
  - `exportarProntuarioPdf(dados: DadosExportPdf): Promise<Buffer>` — recebe tudo já carregado, não faz IO de banco/Storage. Lança `ErroExportPdf('clinica_nao_configurada')` se config incompleta.
  - `type DadosExportPdf = { paciente, prontuario, evolucoes, consultas, fisios, config, logo: ArrayBuffer | null, opcoes: OpcoesExportPdf, exportador: { nome, crefito, papel } }`.
  - `class ErroExportPdf extends Error { codigo: 'clinica_nao_configurada' }`.

- [ ] **Step 1: Escrever testes** (cobre Review Focus 2 e 3)

```ts
describe("exportarProntuarioPdf", () => {
  it("gera buffer com %PDF no cabecalho quando tudo preenchido", async () => {...})
  it("lanca ErroExportPdf clinica_nao_configurada quando nome_fantasia vazio", async () => {
    // Review Focus 2
  })
  it("lanca clinica_nao_configurada quando responsavel_tecnico_crefito vazio", async () => {...})
  it("gera PDF sem logo quando logo=null (Review Focus 3)", async () => {
    // Review Focus 3 - logo foi deletada do Storage
    const dados = { ...dadosBase, logo: null }
    const buffer = await exportarProntuarioPdf(dados)
    expect(buffer.toString('ascii',0,4)).toBe('%PDF')
  })
  it("filtra evolucoes por periodo (de/ate)", async () => {...})
  it("ordena evolucoes em ordem crescente por consulta.inicio_em", async () => {...})
  it("inclui CPF quando cadastro=completo", async () => {...})
  it("omite CPF quando cadastro=resumido", async () => {...})
  it("renderiza placeholder quando prontuario.corpo vazio e incluir_avaliacao=true", async () => {...})
})
```

- [ ] **Step 2: Rodar — espera FAIL**

Run: `npm run test -- export-pdf`
Expected: FAIL.

- [ ] **Step 3: Implementar `ErroExportPdf` e `exportarProntuarioPdf`**

Em `export-pdf.ts`:
```ts
import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
// ... imports
export class ErroExportPdf extends Error {
  constructor(public codigo: 'clinica_nao_configurada' | 'falha_renderizacao') {
    super(codigo);
  }
}
export async function exportarProntuarioPdf(dados: DadosExportPdf): Promise<Buffer> { ... }
```

A função:
1. `if (!camposObrigatoriosPresentes(dados.config)) throw new ErroExportPdf('clinica_nao_configurada')`.
2. Filtra `dados.evolucoes`: remove `removido_em !== null`; aplica janela `de`/`ate` via `consulta.inicio_em`.
3. Ordena ascendente por `consulta.inicio_em`.
4. Monta `<DocumentoProntuario>` com as props vindas de `dados`.
5. `return await renderToBuffer(<DocumentoProntuario .../>)`.

Para verificar presença/ausência de string no PDF em teste, use `pdf-parse` ou faça `buffer.toString('binary').includes(valor)` — nota: PDFs comprimidos podem esconder texto; fixtures devem usar `renderToBuffer` sem compressão (default ok).

- [ ] **Step 4: Rodar — espera PASS**

Run: `npm run test -- export-pdf`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/clinical/server/export-pdf.ts tests/unit/export-pdf.test.ts
git commit -m "feat(export-pdf): funcao pura exportarProntuarioPdf"
```

---

## Task 7: API route `POST /api/pacientes/[id]/prontuario/pdf`

**Files:**
- Create: `src/app/api/pacientes/[id]/prontuario/pdf/route.ts`
- Create: `tests/integration/api-export-prontuario-pdf.test.ts`

**Interfaces:**
- Consumes: Task 2 (`OpcoesExportPdf`), Task 3 (`buscarConfiguracaoClinica`, `carregarLogoClinica`), Task 6 (`exportarProntuarioPdf`, `ErroExportPdf`), funções existentes de `patients`, `scheduling`, `clinical`, `therapists`, `identity`.
- Produces: endpoint HTTP consumido pelo botão do Task 8.

- [ ] **Step 1: Escrever testes de integração** (cobre Review Focus 1)

```ts
describe("POST /api/pacientes/[id]/prontuario/pdf", () => {
  it("fisio com vinculo baixa PDF e evento export_pdf e registrado", async () => {
    // ... expect 200, Content-Type application/pdf, 1 linha nova em eventos_leitura_prontuario com motivo='export_pdf'
  })
  it("fisio SEM vinculo retorna 403 sem_acesso e NAO insere evento (Review Focus 1)", async () => {
    // Review Focus 1
    const antes = await contarEventosLeitura()
    const res = await POST(...)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ codigo: 'sem_acesso' })
    expect(await contarEventosLeitura()).toBe(antes)  // nao cresceu
  })
  it("gestor baixa PDF de qualquer paciente", async () => {...})
  it("retorna 500 clinica_nao_configurada quando nome_fantasia vazio", async () => {...})
  it("retorna 404 paciente_nao_encontrado quando id inexistente", async () => {...})
  it("rejeita body invalido com 400", async () => {...})
  it("Content-Disposition inclui slug do paciente e data", async () => {...})
})
```

- [ ] **Step 2: Rodar — espera FAIL**

Run: `npm run test -- api-export-prontuario-pdf`
Expected: FAIL.

- [ ] **Step 3: Implementar a route**

Em `route.ts`:
```ts
export const runtime = 'nodejs';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) return Response.json({ codigo: 'sem_acesso' }, { status: 403 });

  const { id: pacienteId } = await params;
  if (!ehUuid(pacienteId)) return Response.json({ codigo: 'paciente_nao_encontrado' }, { status: 404 });

  const body = OpcoesExportPdfSchema.safeParse(await request.json());
  if (!body.success) return Response.json({ codigo: 'invalido', erros: body.error.format() }, { status: 400 });

  // 1. acesso
  const paciente = await buscarPacientePorId(pacienteId);
  if (!paciente) return Response.json({ codigo: 'paciente_nao_encontrado' }, { status: 404 });

  const fisio = await buscarFisioterapeutaDoUsuario(sessao.usuarioId);
  const consultasDoPaciente = await listarConsultasDoPaciente(pacienteId, 500);
  const temAcesso = temAcessoAoProntuario({ papeis: [...sessao.papeis], fisioId: fisio?.id ?? null, consultasDoPaciente });
  if (!temAcesso) return Response.json({ codigo: 'sem_acesso' }, { status: 403 });

  // 2. busca prontuario_id
  const prontuario = await buscarProntuarioDoPaciente(pacienteId); // já audita leitura_tela via query existente — ok
  if (!prontuario) return Response.json({ codigo: 'paciente_nao_encontrado' }, { status: 404 });

  // 3. registra auditoria de export
  const supabase = await createSupabaseServerClient();
  const auditResult = await supabase.from('eventos_leitura_prontuario').insert({
    prontuario_id: prontuario.id,
    leitor_id: sessao.usuarioId,
    motivo: 'export_pdf',
  });
  if (auditResult.error) return Response.json({ codigo: 'sem_acesso' }, { status: 403 });

  // 4. config + logo
  const config = await buscarConfiguracaoClinica();
  if (!camposObrigatoriosPresentes(config)) return Response.json({ codigo: 'clinica_nao_configurada' }, { status: 500 });
  const logo = await carregarLogoClinica(config.logo_storage_path);

  // 5. evolucoes + fisios
  const evolucoes = await listarEvolucoesDoPaciente(pacienteId);
  // fisios para mapear autor_id → nome
  const fisios = await listarFisiosDosAutores(evolucoes.map(e => e.autor_id));

  // 6. exportador
  const exportador = {
    nome: fisio?.nome_completo ?? sessao.nome ?? 'Usuário',
    crefito: fisio?.registro_profissional ?? null,
    papel: sessao.papeis[0],
  };

  // 7. render
  try {
    const buffer = await exportarProntuarioPdf({
      paciente, prontuario, evolucoes,
      consultas: consultasDoPaciente, fisios,
      config, logo, opcoes: body.data, exportador,
    });
    const slug = slugifyPaciente(paciente.nome_completo);
    const data = new Date().toISOString().slice(0,10).replace(/-/g,'');
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="prontuario-${slug}-${data}.pdf"`,
      },
    });
  } catch (err) {
    if (err instanceof ErroExportPdf) return Response.json({ codigo: err.codigo }, { status: 500 });
    console.error('[export-pdf] falha de renderizacao', err);
    return Response.json({ codigo: 'falha_renderizacao' }, { status: 500 });
  }
}
```

- [ ] **Step 4: Rodar testes**

Run: `npm run test -- api-export-prontuario-pdf`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/api/pacientes tests/integration/api-export-prontuario-pdf.test.ts
git commit -m "feat(export-pdf): API route POST /pacientes/[id]/prontuario/pdf com auditoria"
```

---

## Task 8: UI — botão "Exportar PDF" + modal de opções na página do prontuário

**Files:**
- Create: `src/app/app/pacientes/[id]/prontuario/botao-exportar-pdf.tsx`
- Modify: `src/app/app/pacientes/[id]/prontuario/page.tsx`

**Interfaces:**
- Consumes: endpoint do Task 7, tipo `OpcoesExportPdf` do Task 2.
- Produces: UX final do download.

- [ ] **Step 1: Implementar `BotaoExportarPdf` client**

`"use client"`. Props: `{ pacienteId: string, nomePaciente: string }`. Render: `<Button>Exportar PDF</Button>` + `<Dialog>` shadcn com formulário.

Campos:
- Checkbox "Incluir avaliação" (default true)
- Checkbox "Incluir evoluções" (default true)
- Date inputs opcionais "De" e "Até" (só se evoluções)
- Radio "Dados cadastrais": "Completo" / "Resumido"

Botão "Gerar PDF" chama:
```ts
const res = await fetch(`/api/pacientes/${pacienteId}/prontuario/pdf`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(opcoes),
});
if (!res.ok) {
  const { codigo } = await res.json();
  toast.error(mapCodigoParaMensagem(codigo));
  return;
}
const blob = await res.blob();
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = `prontuario-${slug}-${YYYYMMDD}.pdf`;  // ou pegar do Content-Disposition
document.body.appendChild(a);
a.click();
a.remove();
URL.revokeObjectURL(url);
```

Mapeamento de códigos:
- `sem_acesso` → "Você não tem acesso ao prontuário deste paciente."
- `clinica_nao_configurada` → "Configure a clínica em Configurações > Clínica antes de exportar."
- `falha_renderizacao` → "Falha ao gerar o PDF. Tente novamente."

Estado: `const [gerando, setGerando] = useState(false)` desabilita o botão durante a request.

- [ ] **Step 2: Integrar na página do prontuário**

Em `src/app/app/pacientes/[id]/prontuario/page.tsx`, no `<Topbar>` ou logo abaixo, adicionar o botão. Condição: usuário tem `prontuarios.ler.vinculados` **ou** `prontuarios.ler.todos` (quem lê, exporta).

- [ ] **Step 3: Smoke local**

Rodar `npm run dev`, logar como fisio vinculado, acessar a página, clicar "Exportar PDF", abrir modal, alterar opções, gerar, verificar download e conteúdo.

- [ ] **Step 4: Validação final**

Run: `npm run validate`
Expected: PASS em lint + typecheck + test + build.

- [ ] **Step 5: Atualizar `docs/features/prontuario-clinico.md`**

Adicionar seção "Export PDF" apontando pra nova feature e dependência de `configuracao_clinica`. Atualizar "Limitações" removendo "assinatura digital/CRF" se aplicável (continua pendente — ICP-Brasil).

- [ ] **Step 6: Criar `docs/features/export-pdf-prontuario.md`**

Documenta a feature permanente em prosa curta (padrão do projeto): o que permite, garantias, limitações, arquivos principais, referências ao design doc e ao plano.

- [ ] **Step 7: Atualizar `docs/security/permissions-matrix.md`**

Adicionar as 3 capacidades novas na matriz.

- [ ] **Step 8: Commit final**

```bash
git add src/app/app/pacientes/[id]/prontuario docs/features/prontuario-clinico.md docs/features/export-pdf-prontuario.md docs/security/permissions-matrix.md
git commit -m "feat(export-pdf): botao e modal de exportacao na pagina do prontuario"
```

---

## Smoke manual final (checklist)

Antes de marcar a task como Done em `tasks/active/`:

1. Admin acessa `/app/configuracoes/clinica`, preenche os 3 obrigatórios + logo, salva.
2. Fisio A (vinculado a X) exporta prontuário de X com defaults — PDF baixa; logo correta; cabeçalho ok; evoluções em ordem crescente; rodapé com nome + CREFITO.
3. Query `select motivo, count(*) from eventos_leitura_prontuario where prontuario_id = ... group by motivo` mostra `export_pdf` incrementado em 1.
4. Fisio A exporta com `cadastro=resumido` + período últimos 30 dias — PDF sai sem CPF/endereço e só com evoluções da janela.
5. Fisio B sem vínculo chama `curl -X POST /api/pacientes/X/prontuario/pdf -H 'Cookie: ...'` — recebe 403 `sem_acesso` e **nenhuma** linha nova em `eventos_leitura_prontuario` com `motivo='export_pdf'`.
6. Admin limpa `nome_fantasia`, fisio tenta exportar — toast `"Configure a clínica em Configurações > Clínica..."`.
7. Admin apaga o arquivo `clinica/logo.png` no Storage via dashboard, exporta — PDF sai sem logo, sem erro.
8. Recepção não vê botão "Exportar PDF" nem link "Configurações > Clínica".
9. Fisio tenta body vazio ou `incluir_avaliacao=false && incluir_evolucoes=false` — 400.
10. Gestor exporta de paciente sem evoluções no período — PDF mostra "— nenhuma evolução no período —".
