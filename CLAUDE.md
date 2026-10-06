# AF Fisio — Instruções para agentes

Este arquivo é um mapa. A verdade permanente do produto está em `docs/`.

## Sincronização obrigatória

- `AGENTS.md` e `CLAUDE.md` devem permanecer idênticos.
- Qualquer alteração em um deles deve ser aplicada ao outro na mesma mudança.
- Execute `npm run check:agent-docs` para verificar a sincronização.
- O comando `npm run validate` também executa essa verificação.

## Ordem de leitura

1. `docs/product.md`
2. `docs/domain-rules.md`
3. `docs/architecture/overview.md`
4. `docs/data-model.md`
5. A especificação relevante em `docs/features/`
6. O plano e o estado da tarefa em `tasks/active/`

## Método de trabalho

- Trabalhar em unidades pequenas e verificáveis.
- Não inventar regras de negócio. Dúvidas materiais devem ser registradas.
- Regras financeiras, permissões e consumo de sessões devem ser determinísticos.
- Interface não é fonte de verdade para cálculos ou autorização.
- Atualizar documentação permanente quando uma decisão mudar a verdade do sistema.
- Manter o estado da tarefa atualizado antes de interromper trabalho relevante.
- Não marcar tarefa como concluída sem evidências da Definition of Done.

## Segurança

- Dados de saúde são dados pessoais sensíveis.
- Aplicar menor privilégio e autorização no servidor e no banco.
- Nunca registrar prontuários, documentos, tokens ou dados pessoais completos em logs.
- Ações financeiras, clínicas e administrativas relevantes exigem auditoria.
- Produção, migrations destrutivas, secrets e exclusões materiais exigem aprovação humana.

## Validação

Quando o código existir, o projeto deverá oferecer um comando único `npm run validate`.
Ele deve reunir, no mínimo, lint, typecheck, testes e build.

Leia `docs/definition-of-done.md` antes de concluir qualquer tarefa relevante.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
