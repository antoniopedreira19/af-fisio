# ADR-0005 — Stack de UI: Tailwind v4 + shadcn/ui + Radix

## Status

Aceito.

## Contexto

A fatia de acesso (TASK 001) foi entregue com CSS puro e CSS variables. Funcionou para 3 páginas estáticas, mas o restante do MVP envolve interações complexas: modais com focus trap, autocomplete de paciente, date pickers, drawers, toasts, tabelas, dropdowns, tooltips — tudo com acessibilidade.

Construir esses componentes do zero custaria dias cada um e provavelmente teriam qualidade inferior à de bibliotecas estabelecidas. Entregar com CSS custom cresceria o débito a cada feature.

## Decisão

Adotar como stack de UI do AF Fisio:

- **Tailwind CSS v4** como engine de estilos utility-first.
- **shadcn/ui** como coleção de componentes copiados ao repositório (não é dependência npm — é geração de código).
- **Radix UI** como primitivos de acessibilidade por baixo do shadcn.
- **lucide-react** para ícones.
- **react-hook-form** + **@hookform/resolvers** para formulários.
- **sonner** para toasts.
- **date-fns** + **date-fns-tz** para datas em PT-BR.
- Font **Geist** via `next/font/google`.

Linguagem visual inspirada no projeto SimpliFin do mesmo responsável — sidebar escura à esquerda, cards `rounded-2xl`, OKLCH color space, mas paleta primária em verde clínico (hue ~160) em vez de teal financeiro.

## Consequências

- Novos componentes de UI são sempre shadcn + Tailwind; CSS custom só para casos muito específicos.
- Páginas pré-existentes migradas incrementalmente (realizado nas Tasks 3–4 do plano desta TASK).
- Componentes shadcn vivem em `src/components/ui/`; são código do projeto, podem ser editados.
- Adiciona dependências ao `package.json`, mas Tailwind JIT e tree-shake mantém bundle controlado.
- Acessibilidade (keyboard, focus, ARIA) herdada do Radix sem esforço adicional.
- Consistência de linguagem com SimpliFin reduz re-aprendizado para quem navega entre os produtos.

## Alternativas rejeitadas

- **CSS puro + CSS variables**: adequado para 3 páginas, inviável a longo prazo.
- **Material UI, Chakra, Ant Design**: libs mais pesadas, lock-in maior, visual menos adaptável.
- **Tailwind sem shadcn**: funcionaria mas obrigaria construir cada componente complexo.

## Convenções associadas

- Importa componentes com alias `@/components/ui/<nome>`.
- Compor variantes com `class-variance-authority` quando precisar de variantes custom.
- `cn()` em `@/lib/utils` para merge de classes.
- Dark mode automático via `prefers-color-scheme` + classe `.dark` (toggle manual não implementado nesta TASK).
