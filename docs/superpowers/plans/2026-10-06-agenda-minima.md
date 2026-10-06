# Agenda mínima — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a primeira fatia operacional do AF Fisio — agenda diária com cadastros de apoio (pacientes, serviços, fisioterapeutas), consultas avulsas com estados e detecção de conflito, sob a nova stack Tailwind + shadcn/ui.

**Architecture:** Monólito modular Next.js (App Router) + Supabase (Postgres + Auth + SSR). Server-first: Server Components + Server Actions. Sem camada de cache cliente. Conflito de agenda garantido por `EXCLUDE` constraint do Postgres. Autorização deny-by-default via mapa papel→capacidade + RLS em todas as tabelas. Harness reforçado com idempotência, concorrência otimista, transações multi-passo via RPC, correlação de erro, auditoria write-only.

**Tech Stack:** Next.js 16 (App Router), TypeScript estrito, React 19, Supabase (@supabase/ssr), Zod, Vitest, Playwright, Tailwind CSS v4, shadcn/ui (radix-nova), lucide-react, react-hook-form, @hookform/resolvers, sonner, date-fns.

**Spec:** [docs/superpowers/specs/2026-10-06-agenda-minima-design.md](../specs/2026-10-06-agenda-minima-design.md)

## Global Constraints

- Nomenclatura: identificadores de domínio em PT-BR snake_case **sem acentos nem cedilha**; infra em inglês.
- Dinheiro: `NUMERIC(10,2)` em Postgres; nome dos campos sem sufixo `_centavos`; nunca `float`.
- Datas: `timestamptz` no banco; formatação com `date-fns` + `date-fns-tz` em `America/Sao_Paulo`.
- Validação Zod + CHECK/UNIQUE/EXCLUDE no banco — paridade obrigatória.
- Autorização: resolvida sempre no servidor; nunca derivada de `user_metadata`.
- RLS: nunca `authenticated` sozinho em policy; sempre expressão de capacidade.
- Secrets: `.env.local` ignorado; `.mcp.json` ignorado; `NEXT_PUBLIC_*` só para publicáveis.
- `AGENTS.md` e `CLAUDE.md` byte-a-byte idênticos; `npm run validate` passa sempre antes de commit.
- Toda mutação é idempotente (chave por request) e tem controle de concorrência otimista (`atualizado_em`).
- Toda operação em 2+ tabelas usa RPC Postgres SECURITY DEFINER com checagem de capacidade no corpo.
- Auditoria é append-only: `REVOKE UPDATE, DELETE` para todos roles aplicacionais.
- UI em PT-BR acessível, acentuação correta, mensagens de erro dizem **o que fazer**.
- Stack visual: Tailwind v4 + shadcn/ui (radix-nova), sidebar escura à esquerda, cards `rounded-2xl`, Font Geist.

## Review Focus

Pontos que a spec implica mas que podem morder o usuário final se não forem explicitamente testados:

1. **CPF normalizado antes de uniqueness**: usuário digita `123.456.789-00` em um cadastro e `12345678900` em outro — a UNIQUE deve bater. Teste coberto na Task 9 (schema de paciente) + Task 15 (ação de criar paciente).
2. **Timezone e DST**: consultas armazenadas em UTC devem exibir em `America/Sao_Paulo` sem drift mesmo em transição de horário de verão. Teste coberto na Task 14 (formatters de data).
3. **Concorrência otimista**: duas abas editam o mesmo paciente simultaneamente — a segunda deve receber `409 conflito_atualizacao` com mensagem clara. Teste coberto na Task 15 (ação de atualizar paciente).
4. **Arquivar fisio/serviço com consultas futuras ativas**: tentativa deve bloquear com mensagem explícita listando as consultas afetadas, não falhar silenciosamente. Teste coberto na Task 17 (ação de arquivar fisio) e Task 16 (serviço).
5. **Textos muito longos em observações / nome / endereço**: UI não deve quebrar layout nem o server deve aceitar além do declarado no Zod. Teste coberto na Task 9/22 (schema + form render com string de 500+ chars).

---

## Task 1: Setup Tailwind v4 + base de UI

**Files:**
- Modify: `package.json`
- Create: `postcss.config.mjs`
- Create: `src/lib/utils.ts`
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx`
- Modify: `tsconfig.json` (confirmar `baseUrl` / `paths` — já existe `@/*`)

**Interfaces:**
- Consumes: nothing new.
- Produces: `cn(...inputs: ClassValue[]): string` em `src/lib/utils.ts`; CSS variables Tailwind + OKLCH disponíveis globalmente; font Geist carregada.

- [ ] **Step 1: Instalar dependências base**

```bash
npm install -D tailwindcss@^4 @tailwindcss/postcss@^4 postcss
npm install class-variance-authority clsx tailwind-merge lucide-react
```

- [ ] **Step 2: Criar `postcss.config.mjs`**

```js
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};
```

- [ ] **Step 3: Criar `src/lib/utils.ts`**

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 4: Reescrever `src/app/globals.css` com theme Tailwind + OKLCH**

Substituir conteúdo atual por:

```css
@import "tailwindcss";

@custom-variant dark (&:is(.dark *));

@theme inline {
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --radius-sm: calc(var(--radius) * 0.7);
  --radius-md: calc(var(--radius) * 0.85);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.4);
}

:root {
  --background: oklch(0.985 0.004 155);
  --foreground: oklch(0.18 0.025 160);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.18 0.025 160);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.18 0.025 160);
  --primary: oklch(0.48 0.11 160);
  --primary-foreground: oklch(0.99 0 0);
  --secondary: oklch(0.96 0.012 155);
  --secondary-foreground: oklch(0.26 0.035 160);
  --muted: oklch(0.965 0.008 155);
  --muted-foreground: oklch(0.51 0.026 160);
  --accent: oklch(0.95 0.035 160);
  --accent-foreground: oklch(0.3 0.07 160);
  --destructive: oklch(0.58 0.21 27);
  --border: oklch(0.91 0.014 160);
  --input: oklch(0.91 0.014 160);
  --ring: oklch(0.56 0.1 160);
  --radius: 0.75rem;
}

.dark {
  --background: oklch(0.14 0.02 160);
  --foreground: oklch(0.96 0.006 155);
  --card: oklch(0.19 0.024 160);
  --card-foreground: oklch(0.96 0.006 155);
  --popover: oklch(0.19 0.024 160);
  --popover-foreground: oklch(0.96 0.006 155);
  --primary: oklch(0.72 0.12 160);
  --primary-foreground: oklch(0.17 0.03 165);
  --secondary: oklch(0.24 0.026 160);
  --secondary-foreground: oklch(0.94 0.008 155);
  --muted: oklch(0.24 0.026 160);
  --muted-foreground: oklch(0.7 0.025 155);
  --accent: oklch(0.28 0.055 160);
  --accent-foreground: oklch(0.92 0.04 160);
  --destructive: oklch(0.7 0.18 24);
  --border: oklch(1 0 0 / 11%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.68 0.1 160);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }

  html {
    @apply font-sans;
  }

  body {
    @apply bg-background text-foreground;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
}
```

Nota: palette verde clínica (hue 155–165) em vez do teal financeiro do SimpliFin (hue 183).

- [ ] **Step 5: Adicionar font Geist ao `src/app/layout.tsx`**

Substituir o layout atual por:

```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AF Fisio",
  description: "Operação clínica e financeira da AF Fisio",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
```

- [ ] **Step 6: Rodar validate e smoke-check**

```bash
npm run validate
```

Esperado: tudo passa. O visual atual de `/`, `/login`, `/app` fica estranho (classes antigas vs Tailwind) — isso é esperado e será corrigido nas Tasks 3 e 4.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json postcss.config.mjs src/lib/utils.ts src/app/globals.css src/app/layout.tsx
git commit -m "chore: adopt Tailwind v4 + base utilities and Geist font"
```

---

## Task 2: Inicializar shadcn/ui e instalar componentes core

**Files:**
- Create: `components.json`
- Create: `src/components/ui/button.tsx`
- Create: `src/components/ui/card.tsx`
- Create: `src/components/ui/input.tsx`
- Create: `src/components/ui/label.tsx`
- Create: `src/components/ui/sheet.tsx`
- Create: `src/components/ui/dialog.tsx`
- Create: `src/components/ui/select.tsx`
- Create: `src/components/ui/form.tsx`
- Create: `src/components/ui/separator.tsx`
- Create: `src/components/ui/tooltip.tsx`
- Create: `src/components/ui/badge.tsx`
- Create: `src/components/ui/table.tsx`
- Create: `src/components/ui/popover.tsx`
- Create: `src/components/ui/calendar.tsx`
- Create: `src/components/ui/sonner.tsx`

**Interfaces:**
- Consumes: `cn` de `@/lib/utils`.
- Produces: todos os componentes shadcn importáveis via `@/components/ui/<name>`.

- [ ] **Step 1: Rodar `shadcn init`**

```bash
npx shadcn@latest init
```

Responder:
- Style: `radix-nova` (ou `default` se radix-nova não aparecer na lista; verificar prompt)
- Base color: `neutral`
- CSS variables: yes
- Confirm paths based on `tsconfig.json`

Isso cria `components.json`.

- [ ] **Step 2: Instalar componentes core**

```bash
npx shadcn@latest add button card input label sheet dialog select form separator tooltip badge table popover calendar sonner
```

- [ ] **Step 3: Instalar deps de formulário e toast**

```bash
npm install react-hook-form @hookform/resolvers sonner date-fns date-fns-tz
```

- [ ] **Step 4: Verificar que `components.json` ficou com `aliases.ui = @/components/ui` e `aliases.utils = @/lib/utils`**

- [ ] **Step 5: Rodar validate**

```bash
npm run validate
```

Esperado: passa. Visual continua quebrado nas páginas antigas.

- [ ] **Step 6: Commit**

```bash
git add components.json src/components/ui/ package.json package-lock.json
git commit -m "chore: install shadcn/ui core components and form libs"
```

---

## Task 3: Migrar `/login` para shadcn

**Files:**
- Modify: `src/app/login/page.tsx`
- Modify: `src/app/login/login-form.tsx`
- Delete: estilos antigos de `.auth-shell`, `.auth-card`, etc. (ficam órfãos; limpar `globals.css` depois ou deixar morto)

**Interfaces:**
- Produces: `/login` com visual shadcn, funcionalidade idêntica.

- [ ] **Step 1: Reescrever `src/app/login/page.tsx`**

```tsx
import { redirect } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

import { FormularioLogin } from "./login-form";

export const metadata = {
  title: "Entrar — AF Fisio",
};

export default async function LoginPage() {
  const sessao = await carregarSessaoAtual();
  if (sessao) {
    redirect("/app");
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <Card className="w-full max-w-sm">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-xs font-black text-primary-foreground">
              AF
            </span>
            <span className="text-base font-semibold tracking-tight">AF Fisio</span>
          </div>
          <CardTitle className="text-2xl">Entrar</CardTitle>
          <CardDescription>
            Acesse o sistema com o e-mail cadastrado pela clínica.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioLogin />
        </CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 2: Reescrever `src/app/login/login-form.tsx` com shadcn + react-hook-form**

```tsx
"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { entrar, type EstadoLogin } from "./actions";

const estadoInicial: EstadoLogin = {};

function BotaoEntrar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
      {pending ? "Entrando..." : "Entrar"}
    </Button>
  );
}

export function FormularioLogin() {
  const [estado, action] = useActionState(entrar, estadoInicial);

  return (
    <form action={action} className="space-y-4" noValidate>
      {estado.erro ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{estado.erro}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="você@clinica.com.br"
          required
          autoFocus
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="senha">Senha</Label>
        <Input
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          placeholder="Sua senha"
          required
        />
      </div>

      <BotaoEntrar />
    </form>
  );
}
```

- [ ] **Step 3: Rodar validate**

```bash
npm run validate
```

- [ ] **Step 4: Dev server + smoke manual**

```bash
PORT=3123 npm run dev
```

Abrir `http://localhost:3123/login`, confirmar visual shadcn, fazer login e verificar que redireciona para `/app` (que ainda está no estilo antigo — ok).

- [ ] **Step 5: Commit**

```bash
git add src/app/login/
git commit -m "feat(ui): migrate /login to shadcn"
```

---

## Task 4: Migrar `/app` dashboard inicial e `/app/sem-permissao` para shadcn

**Files:**
- Modify: `src/app/app/page.tsx`
- Modify: `src/app/app/sem-permissao/page.tsx`
- Modify: `src/app/app/layout.tsx` (interim — shell real vem na Task 20)
- Modify: `src/app/app/botao-sair.tsx`
- Modify: `src/app/page.tsx` (home pública)

**Interfaces:**
- Consumes: shadcn Card, Button, Badge.
- Produces: todas as páginas atuais com estilo shadcn.

- [ ] **Step 1: Reescrever `src/app/app/layout.tsx` (interim, antes do shell completo)**

```tsx
import { redirect } from "next/navigation";

import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

import { BotaoSair } from "./botao-sair";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-6 py-3.5 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
            AF
          </span>
          <span className="text-sm font-semibold tracking-tight">AF Fisio</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {sessao.email ? <span className="text-foreground">{sessao.email}</span> : null}
          <BotaoSair />
        </div>
      </header>
      {children}
    </div>
  );
}
```

- [ ] **Step 2: Reescrever `src/app/app/botao-sair.tsx`**

```tsx
"use client";

import { useTransition } from "react";

import { Button } from "@/components/ui/button";

import { sair } from "./actions";

export function BotaoSair() {
  const [pending, startTransition] = useTransition();

  return (
    <form
      action={() => {
        startTransition(async () => {
          await sair();
        });
      }}
    >
      <Button type="submit" variant="outline" size="sm" disabled={pending} aria-busy={pending}>
        {pending ? "Saindo..." : "Sair"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 3: Reescrever `src/app/app/page.tsx`**

```tsx
import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import type { Papel } from "@/modules/identity/domain/papeis";

const RotuloPapel: Record<Papel, string> = {
  recepcao: "Recepção",
  fisioterapeuta: "Fisioterapeuta",
  gestor: "Gestor",
  admin_tecnico: "Administrador técnico",
};

export const metadata = { title: "Início — AF Fisio" };

export default async function AppHome() {
  const resultado = await autorizar("acesso.app");

  if (!resultado.ok) {
    if (resultado.motivo === "sem_sessao") redirect("/login");
    redirect("/app/sem-permissao");
  }

  const { sessao } = resultado;

  return (
    <main className="mx-auto w-full max-w-6xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Bem-vindo(a) de volta</h1>
        <p className="mt-1 text-muted-foreground">
          Esta é a tela inicial do AF Fisio. Os módulos operacionais aparecem na barra lateral.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Sua conta</CardDescription>
            <CardTitle className="text-lg">{sessao.email ?? "Sem e-mail"}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {sessao.papeis.map((papel) => (
                <Badge key={papel} variant="secondary">
                  {RotuloPapel[papel]}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Capacidades ativas</CardDescription>
            <CardTitle className="text-3xl tabular-nums">{sessao.capacidades.size}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Capacidades concedidas pelos papéis atribuídos à sua conta.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Próximo passo</CardDescription>
            <CardTitle className="text-lg">Agenda</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            O primeiro módulo operacional é a agenda diária da recepção.
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
```

- [ ] **Step 4: Reescrever `src/app/app/sem-permissao/page.tsx`**

```tsx
import { redirect } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { registrarEventoAuditoria } from "@/modules/identity/server/auditoria";

export const metadata = { title: "Sem permissão — AF Fisio" };

export default async function SemPermissaoPage() {
  const sessao = await carregarSessaoAtual();
  if (!sessao) redirect("/login");
  if (sessao.papeis.length > 0) redirect("/app");

  await registrarEventoAuditoria("acesso.negado", sessao.usuarioId, { motivo: "sem_papel" });

  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>Sua conta ainda não tem acesso</CardTitle>
          <CardDescription>
            Você foi autenticado(a), mas ainda não recebeu um papel no sistema.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Procure a administração da clínica para que ela conceda o papel apropriado
            (recepção, fisioterapeuta, gestor ou administrador técnico).
          </p>
          <p>
            Se você acredita que isto é um erro, confira com quem administra os acessos.
            Nada do seu lado precisa ser alterado.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 5: Reescrever `src/app/page.tsx` (home pública)**

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";

const foundations = [
  ["Produto", "Escopo, usuários e regras do MVP documentados."],
  ["Arquitetura", "Monólito modular com fronteiras explícitas."],
  ["Qualidade", "Lint, tipagem, testes e build em um único comando."],
  ["Segurança", "Dados clínicos tratados como sensíveis desde o início."],
] as const;

export default async function Home() {
  const sessao = await carregarSessaoAtual();
  if (sessao) redirect("/app");

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-16">
      <p className="text-sm font-bold uppercase tracking-widest text-primary">
        Fundação do projeto
      </p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">
        Operação clínica simples, segura e rastreável.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        O AF Fisio está sendo construído por fluxos completos: escala, agenda, atendimento,
        recebimento e repasse.
      </p>
      <Button asChild className="mt-6">
        <Link href="/login">Entrar no sistema</Link>
      </Button>

      <section className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {foundations.map(([title, description]) => (
          <Card key={title}>
            <CardContent className="pt-6">
              <CardTitle className="text-base">{title}</CardTitle>
              <p className="mt-2 text-sm text-muted-foreground">{description}</p>
            </CardContent>
          </Card>
        ))}
      </section>
    </main>
  );
}
```

- [ ] **Step 6: Remover CSS legado morto de `src/app/globals.css`**

Verificar que o arquivo resultante contém **só** o conteúdo da Task 1 Step 4 (sem `.auth-shell`, `.app-shell`, `.card-grid`, etc.). Nenhuma classe antiga deve sobrar — se ficar, remover.

- [ ] **Step 7: Validate + smoke manual**

```bash
npm run validate
PORT=3123 npm run dev
```

Testar: `/`, `/login`, `/app`, `/app/sem-permissao`. Visualmente todos com estilo shadcn.

- [ ] **Step 8: Commit**

```bash
git add src/app/
git commit -m "feat(ui): migrate home, /app and /app/sem-permissao to shadcn"
```

---

## Task 5: ADR-0005 — Stack de UI

**Files:**
- Create: `docs/decisions/0005-stack-ui-tailwind-shadcn.md`

**Interfaces:**
- Produces: decisão formal registrada.

- [ ] **Step 1: Escrever o ADR**

```markdown
# ADR-0005 — Stack de UI: Tailwind v4 + shadcn/ui + Radix

## Status

Aceito.

## Contexto

A fatia de acesso (TASK 001) foi entregue com CSS puro e CSS variables. Funcionou para 3 páginas estáticas, mas o restante do MVP envolve interações complexas: modais com focus trap, autocomplete de paciente, date pickers, drawers, toasts, tabelas, dropdowns, tooltips — tudo com acessibilidade.

Construir esses componentes do zero custaria dias cada um e provavelmente teriam qualidade inferior à de bibliotecas estabelecidas. Entregar com CSS custom cresceria o débito a cada feature.

## Decisão

Adotar como stack de UI do AF Fisio:

- **Tailwind CSS v4** como engine de estilos utility-first.
- **shadcn/ui** (style `radix-nova`) como coleção de componentes copiados ao repositório.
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
- Dark mode automático via `prefers-color-scheme` + classe `.dark` (não implementado toggle manual nesta TASK).
```

- [ ] **Step 2: Validate**

```bash
npm run validate
```

- [ ] **Step 3: Commit**

```bash
git add docs/decisions/0005-stack-ui-tailwind-shadcn.md
git commit -m "docs(adr): record UI stack decision (ADR-0005)"
```

---

## Task 6: Migration de fundação da agenda — schema completo

**Files:**
- Create: `supabase/migrations/<ts>_fundacao_agenda.sql`

**Interfaces:**
- Produces: tabelas `pacientes`, `servicos`, `fisioterapeutas`, `consultas`, `historico_mudancas_consulta`, `idempotencia_mutacoes`; enums `status_consulta`, `tipo_mudanca_consulta`; função `fisioterapeuta_do_usuario_atual()`; policies RLS; triggers de histórico e de `concluida_em`/`cancelada_em`.

- [ ] **Step 1: Escrever a migration SQL**

Caminho: `supabase/migrations/20261006190000_fundacao_agenda.sql` (ajuste timestamp para o momento real).

```sql
begin;

-- ============================================================================
-- Extensões
-- ============================================================================

create extension if not exists btree_gist;

-- ============================================================================
-- Enums
-- ============================================================================

create type public.status_consulta as enum (
  'agendada',
  'confirmada',
  'concluida',
  'cancelada',
  'falta'
);

comment on type public.status_consulta is
  'Status operacionais da consulta. Remarcar e mudanca de data, nao status.';

create type public.tipo_mudanca_consulta as enum (
  'criacao',
  'status',
  'remarcacao',
  'atribuicao_fisio'
);

comment on type public.tipo_mudanca_consulta is
  'Classifica o tipo de mudanca no historico de consulta.';

-- ============================================================================
-- Tabela: pacientes
-- ============================================================================

create table public.pacientes (
  id                     uuid         primary key default gen_random_uuid(),
  nome_completo          text         not null check (char_length(nome_completo) between 1 and 200),
  telefone               text         not null check (char_length(telefone) between 1 and 40),
  email                  text         check (email is null or char_length(email) between 3 and 254),
  cpf                    text         check (cpf is null or cpf ~ '^[0-9]{11}$'),
  data_nascimento        date,
  nome_responsavel       text         check (nome_responsavel is null or char_length(nome_responsavel) between 1 and 200),
  telefone_responsavel   text         check (telefone_responsavel is null or char_length(telefone_responsavel) between 1 and 40),
  endereco_logradouro    text,
  endereco_numero        text,
  endereco_complemento   text,
  endereco_bairro        text,
  endereco_cidade        text,
  endereco_uf            char(2),
  endereco_cep           text,
  observacoes            text,
  ativo                  boolean      not null default true,
  criado_em              timestamptz  not null default now(),
  criado_por             uuid         references auth.users(id) on delete set null,
  atualizado_em          timestamptz  not null default now(),
  atualizado_por         uuid         references auth.users(id) on delete set null
);

comment on table public.pacientes is 'Pacientes atendidos pela clinica.';

create unique index pacientes_cpf_unico on public.pacientes (cpf) where cpf is not null;
create index idx_pacientes_nome on public.pacientes using gin (to_tsvector('portuguese', nome_completo));
create index idx_pacientes_telefone on public.pacientes (telefone);
create index idx_pacientes_ativo on public.pacientes (ativo) where ativo = true;

alter table public.pacientes enable row level security;

-- ============================================================================
-- Tabela: servicos
-- ============================================================================

create table public.servicos (
  id                uuid           primary key default gen_random_uuid(),
  nome              text           not null unique check (char_length(nome) between 1 and 100),
  descricao         text,
  duracao_minutos   integer        not null check (duracao_minutos > 0 and duracao_minutos <= 480),
  preco             numeric(10,2)  not null check (preco >= 0),
  ativo             boolean        not null default true,
  criado_em         timestamptz    not null default now(),
  criado_por        uuid           references auth.users(id) on delete set null,
  atualizado_em     timestamptz    not null default now(),
  atualizado_por    uuid           references auth.users(id) on delete set null
);

comment on table public.servicos is 'Tipos de atendimento oferecidos.';

create index idx_servicos_ativo on public.servicos (ativo) where ativo = true;

alter table public.servicos enable row level security;

-- ============================================================================
-- Tabela: fisioterapeutas
-- ============================================================================

create table public.fisioterapeutas (
  id                      uuid         primary key default gen_random_uuid(),
  nome_completo           text         not null check (char_length(nome_completo) between 1 and 200),
  registro_profissional   text,
  email                   text,
  telefone                text,
  user_id                 uuid         references auth.users(id) on delete set null,
  ativo                   boolean      not null default true,
  criado_em               timestamptz  not null default now(),
  criado_por              uuid         references auth.users(id) on delete set null,
  atualizado_em           timestamptz  not null default now(),
  atualizado_por          uuid         references auth.users(id) on delete set null
);

comment on table public.fisioterapeutas is 'Profissionais que atendem na clinica.';

create unique index fisioterapeutas_user_id_unico on public.fisioterapeutas (user_id) where user_id is not null;
create index idx_fisioterapeutas_ativo on public.fisioterapeutas (ativo) where ativo = true;

alter table public.fisioterapeutas enable row level security;

-- ============================================================================
-- Funcao auxiliar: fisioterapeuta_do_usuario_atual
-- ============================================================================

create or replace function public.fisioterapeuta_do_usuario_atual()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.fisioterapeutas
  where user_id = (select auth.uid()) and ativo = true
  limit 1;
$$;

comment on function public.fisioterapeuta_do_usuario_atual() is
  'Retorna o id do fisioterapeuta vinculado ao usuario autenticado, ou null.';

revoke execute on function public.fisioterapeuta_do_usuario_atual() from public;
revoke execute on function public.fisioterapeuta_do_usuario_atual() from anon;
grant  execute on function public.fisioterapeuta_do_usuario_atual() to   authenticated;

-- ============================================================================
-- Tabela: consultas
-- ============================================================================

create table public.consultas (
  id                     uuid                      primary key default gen_random_uuid(),
  paciente_id            uuid                      not null references public.pacientes(id) on delete restrict,
  servico_id             uuid                      not null references public.servicos(id) on delete restrict,
  fisioterapeuta_id      uuid                      references public.fisioterapeutas(id) on delete restrict,
  inicio_em              timestamptz               not null,
  fim_em                 timestamptz               not null,
  status                 public.status_consulta    not null default 'agendada',
  observacoes            text,
  preco_cobrado          numeric(10,2)             not null check (preco_cobrado >= 0),
  concluida_em           timestamptz,
  cancelada_em           timestamptz,
  criado_em              timestamptz               not null default now(),
  criado_por             uuid                      references auth.users(id) on delete set null,
  atualizado_em          timestamptz               not null default now(),
  atualizado_por         uuid                      references auth.users(id) on delete set null,
  constraint consultas_horario_valido check (fim_em > inicio_em),
  constraint consultas_concluida_tem_fisio check (
    status <> 'concluida' or fisioterapeuta_id is not null
  ),
  constraint consultas_sem_sobreposicao exclude using gist (
    fisioterapeuta_id with =,
    tstzrange(inicio_em, fim_em) with &&
  ) where (fisioterapeuta_id is not null and status not in ('cancelada', 'falta'))
);

comment on table public.consultas is
  'Compromissos marcados. Status operacional, nao financeiro.';

create index idx_consultas_inicio on public.consultas (inicio_em);
create index idx_consultas_paciente on public.consultas (paciente_id);
create index idx_consultas_fisioterapeuta on public.consultas (fisioterapeuta_id) where fisioterapeuta_id is not null;
create index idx_consultas_status on public.consultas (status);
create index idx_consultas_dia on public.consultas (date_trunc('day', inicio_em at time zone 'America/Sao_Paulo'));

alter table public.consultas enable row level security;

-- ============================================================================
-- Tabela: historico_mudancas_consulta
-- ============================================================================

create table public.historico_mudancas_consulta (
  id                         uuid                          primary key default gen_random_uuid(),
  consulta_id                uuid                          not null references public.consultas(id) on delete cascade,
  tipo_mudanca               public.tipo_mudanca_consulta  not null,
  status_anterior            public.status_consulta,
  status_novo                public.status_consulta,
  inicio_anterior            timestamptz,
  inicio_novo                timestamptz,
  fim_anterior               timestamptz,
  fim_novo                   timestamptz,
  fisioterapeuta_anterior    uuid,
  fisioterapeuta_novo        uuid,
  motivo                     text,
  alterado_em                timestamptz                   not null default now(),
  alterado_por               uuid                          references auth.users(id) on delete set null
);

comment on table public.historico_mudancas_consulta is
  'Trilha append-only de mudancas em consultas. Escrita apenas via trigger.';

create index idx_historico_consulta on public.historico_mudancas_consulta (consulta_id, alterado_em desc);
create index idx_historico_tipo on public.historico_mudancas_consulta (tipo_mudanca, alterado_em desc);

alter table public.historico_mudancas_consulta enable row level security;

-- ============================================================================
-- Tabela: idempotencia_mutacoes
-- ============================================================================

create table public.idempotencia_mutacoes (
  chave        uuid         primary key,
  usuario_id   uuid         not null references auth.users(id) on delete cascade,
  resultado    jsonb        not null,
  criado_em    timestamptz  not null default now()
);

comment on table public.idempotencia_mutacoes is
  'Deduplicacao de mutacoes por chave. TTL 24h.';

create index idx_idempotencia_criado on public.idempotencia_mutacoes (criado_em);

alter table public.idempotencia_mutacoes enable row level security;

-- ============================================================================
-- Trigger: atualizar_atualizado_em
-- ============================================================================

create or replace function public.atualizar_atualizado_em()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

create trigger pacientes_atualizar_atualizado_em
  before update on public.pacientes
  for each row execute function public.atualizar_atualizado_em();

create trigger servicos_atualizar_atualizado_em
  before update on public.servicos
  for each row execute function public.atualizar_atualizado_em();

create trigger fisioterapeutas_atualizar_atualizado_em
  before update on public.fisioterapeutas
  for each row execute function public.atualizar_atualizado_em();

create trigger consultas_atualizar_atualizado_em
  before update on public.consultas
  for each row execute function public.atualizar_atualizado_em();

-- ============================================================================
-- Trigger: aplicar_timestamps_status_consulta
--   - Seta concluida_em e cancelada_em quando status muda.
--   - Limpa quando status reverte.
-- ============================================================================

create or replace function public.aplicar_timestamps_status_consulta()
returns trigger
language plpgsql
as $$
begin
  if TG_OP = 'INSERT' then
    if new.status = 'concluida' then new.concluida_em = now(); end if;
    if new.status = 'cancelada' then new.cancelada_em = now(); end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'concluida' and old.status <> 'concluida' then
      new.concluida_em = now();
    elsif old.status = 'concluida' and new.status <> 'concluida' then
      new.concluida_em = null;
    end if;

    if new.status = 'cancelada' and old.status <> 'cancelada' then
      new.cancelada_em = now();
    elsif old.status = 'cancelada' and new.status <> 'cancelada' then
      new.cancelada_em = null;
    end if;
  end if;

  return new;
end;
$$;

create trigger consultas_timestamps_status
  before insert or update on public.consultas
  for each row execute function public.aplicar_timestamps_status_consulta();

-- ============================================================================
-- Trigger: registrar_mudanca_consulta
--   Gera historico_mudancas_consulta automaticamente.
-- ============================================================================

create or replace function public.registrar_mudanca_consulta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  autor uuid := (select auth.uid());
begin
  if TG_OP = 'INSERT' then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca, status_novo,
      fisioterapeuta_novo, inicio_novo, fim_novo,
      alterado_por
    ) values (
      new.id, 'criacao', new.status,
      new.fisioterapeuta_id, new.inicio_em, new.fim_em,
      autor
    );
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca, status_anterior, status_novo, alterado_por
    ) values (
      new.id, 'status', old.status, new.status, autor
    );
  end if;

  if (new.inicio_em is distinct from old.inicio_em)
     or (new.fim_em is distinct from old.fim_em) then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca,
      inicio_anterior, inicio_novo, fim_anterior, fim_novo,
      alterado_por
    ) values (
      new.id, 'remarcacao',
      old.inicio_em, new.inicio_em, old.fim_em, new.fim_em,
      autor
    );
  end if;

  if new.fisioterapeuta_id is distinct from old.fisioterapeuta_id then
    insert into public.historico_mudancas_consulta (
      consulta_id, tipo_mudanca,
      fisioterapeuta_anterior, fisioterapeuta_novo,
      alterado_por
    ) values (
      new.id, 'atribuicao_fisio',
      old.fisioterapeuta_id, new.fisioterapeuta_id,
      autor
    );
  end if;

  return new;
end;
$$;

revoke execute on function public.registrar_mudanca_consulta() from public, anon, authenticated;

create trigger consultas_registrar_mudanca
  after insert or update on public.consultas
  for each row execute function public.registrar_mudanca_consulta();

-- ============================================================================
-- Policies RLS
-- ============================================================================

-- pacientes
create policy "pacientes_select" on public.pacientes
  for select to authenticated
  using (
    public.tem_papel('recepcao')
    or public.tem_papel('fisioterapeuta')
    or public.tem_papel('gestor')
  );

create policy "pacientes_insert" on public.pacientes
  for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "pacientes_update" on public.pacientes
  for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "pacientes_delete" on public.pacientes
  for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- servicos
create policy "servicos_select" on public.servicos
  for select to authenticated using (true);

create policy "servicos_insert" on public.servicos
  for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "servicos_update" on public.servicos
  for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "servicos_delete" on public.servicos
  for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- fisioterapeutas
create policy "fisioterapeutas_select" on public.fisioterapeutas
  for select to authenticated using (true);

create policy "fisioterapeutas_insert" on public.fisioterapeutas
  for insert to authenticated
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "fisioterapeutas_update" on public.fisioterapeutas
  for update to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'))
  with check (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

create policy "fisioterapeutas_delete" on public.fisioterapeutas
  for delete to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('admin_tecnico'));

-- consultas
create policy "consultas_select_amplo" on public.consultas
  for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor'));

create policy "consultas_select_proprias" on public.consultas
  for select to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  );

create policy "consultas_insert" on public.consultas
  for insert to authenticated
  with check (public.tem_papel('recepcao'));

create policy "consultas_update_recepcao" on public.consultas
  for update to authenticated
  using (public.tem_papel('recepcao'))
  with check (public.tem_papel('recepcao'));

create policy "consultas_update_status_proprio_fisio" on public.consultas
  for update to authenticated
  using (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  )
  with check (
    public.tem_papel('fisioterapeuta')
    and fisioterapeuta_id = public.fisioterapeuta_do_usuario_atual()
  );

create policy "consultas_delete" on public.consultas
  for delete to authenticated
  using (public.tem_papel('recepcao'));

-- historico_mudancas_consulta — somente leitura por recepcao/gestor; writes bloqueados
create policy "historico_consulta_select" on public.historico_mudancas_consulta
  for select to authenticated
  using (public.tem_papel('recepcao') or public.tem_papel('gestor'));

-- Nenhuma policy INSERT/UPDATE/DELETE para authenticated: writes so via trigger SECURITY DEFINER.

-- idempotencia_mutacoes — cada usuario le/escreve apenas as proprias
create policy "idempotencia_select_proprio" on public.idempotencia_mutacoes
  for select to authenticated
  using (usuario_id = (select auth.uid()));

create policy "idempotencia_insert_proprio" on public.idempotencia_mutacoes
  for insert to authenticated
  with check (usuario_id = (select auth.uid()));

-- ============================================================================
-- Append-only: revogar UPDATE/DELETE em tabelas de auditoria/historico
-- ============================================================================

revoke update, delete on public.historico_mudancas_consulta from anon, authenticated;
revoke update, delete on public.eventos_auditoria_acesso    from anon, authenticated;

commit;
```

- [ ] **Step 2: Aplicar via MCP**

Chamar `mcp__supabase-clinicafisio__apply_migration` com `name = "fundacao_agenda"` e `query` = conteúdo do arquivo. Autorizar quando o Claude Code pedir.

- [ ] **Step 3: Verificar advisors**

Chamar `mcp__supabase-clinicafisio__get_advisors` com `type = "security"` e depois `type = "performance"`. Novos WARNs esperados:
- `authenticated_security_definer_function_executable` para `fisioterapeuta_do_usuario_atual` (intencional, documentado).
- `registrar_mudanca_consulta` é SECURITY DEFINER mas tem EXECUTE revogado de todos — não deve aparecer no advisor.

Se aparecer qualquer coisa fora disso, parar e reportar.

- [ ] **Step 4: Listar migrations para confirmar**

Chamar `mcp__supabase-clinicafisio__list_migrations`. A nova deve aparecer no topo.

- [ ] **Step 5: Validate**

```bash
npm run validate
```

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add agenda foundation schema (patients, services, therapists, consultas, history)"
```

---

## Task 7: Regenerar tipos TS + ADR-0006

**Files:**
- Modify: `src/lib/supabase/database.types.ts` (sobrescrever com output do MCP)
- Create: `docs/decisions/0006-harness-mutacoes-robustas.md`

**Interfaces:**
- Produces: tipos atualizados cobrindo as novas tabelas; ADR do harness reforçado.

- [ ] **Step 1: Regenerar tipos**

Chamar `mcp__supabase-clinicafisio__generate_typescript_types`. Copiar output para `src/lib/supabase/database.types.ts` substituindo o conteúdo atual (preservar o comentário de header "Gerado automaticamente...").

- [ ] **Step 2: Escrever ADR-0006**

Caminho: `docs/decisions/0006-harness-mutacoes-robustas.md`.

```markdown
# ADR-0006 — Harness reforçado para mutações

## Status

Aceito.

## Contexto

A fatia de acesso (TASK 001) tinha harness mínimo. A spec de agenda identificou lacunas que, deixadas pra depois, custariam caro: duplo-clique criando entidades duplicadas, duas abas sobrescrevendo-se silenciosamente, transações multi-passo com estado parcial em caso de falha, erro de usuário sem forma de localizar no log, auditoria mutável.

## Decisão

Toda mutação no AF Fisio, a partir desta TASK, segue seis regras:

1. **Idempotência**: Server Action recebe `idempotency_key` (uuid gerado no form). Dedupe via tabela `idempotencia_mutacoes` com TTL de 24h.
2. **Concorrência otimista**: toda tabela editável tem `atualizado_em`. Form carrega esse valor; UPDATE condiciona em `atualizado_em = ?`. Zero linhas → 409 `conflito_atualizacao`.
3. **Transações multi-passo**: operações que escrevem em 2+ tabelas usam RPC Postgres `SECURITY DEFINER` com checagem de capacidade no corpo.
4. **Correlação de erro**: Server Action gera `request_id` curto; log inclui; UI mostra código em caso de falha.
5. **Auditoria write-only**: `REVOKE UPDATE, DELETE` em `historico_mudancas_consulta` e `eventos_auditoria_acesso` para todos roles aplicacionais.
6. **Paridade Zod ↔ banco**: toda constraint de domínio relevante existe nos dois lugares (Zod no servidor + CHECK/UNIQUE/EXCLUDE no banco).

## Consequências

- Formulários de criar/editar precisam ser pensados com `idempotency_key` e, no caso de edit, `atualizado_em` como hidden fields.
- Operações compostas viram RPC Postgres — autoria da função é mais complexa que uma Server Action pura mas garante atomicidade.
- Developers precisam declarar `request_id` em todo erro logado.
- Tentativa de bypass da auditoria via DELETE/UPDATE falha com erro de permissão explícito.
- Code review verifica paridade Zod ↔ constraint.

## Alternativas rejeitadas

- **Advisory locks** em vez de concorrência otimista: mais travamento, pior UX.
- **UI simples sem idempotency**: dupla submissão vira pedra no sapato.
- **Transações só em Server Actions com try/catch**: Supabase RPC + begin/commit do Postgres é mais robusto.

## Pendências para TASK 009 (hardening)

- Logger estruturado substituindo `console.error`.
- Rate limiting por usuário.
- Dashboard de observabilidade com queries sobre `request_id`.
```

- [ ] **Step 3: Validate**

```bash
npm run validate
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/supabase/database.types.ts docs/decisions/0006-harness-mutacoes-robustas.md
git commit -m "feat(db): regenerate TS types; add ADR-0006 (reinforced mutation harness)"
```

---

## Task 8: Expandir capacidades da fatia

**Files:**
- Modify: `src/modules/identity/domain/capacidades.ts`
- Modify: `tests/unit/capacidades.test.ts`

**Interfaces:**
- Produces: novas capacidades `pacientes.gerenciar`, `pacientes.ler`, `servicos.gerenciar`, `servicos.ler`, `fisioterapeutas.gerenciar`, `fisioterapeutas.ler`, `consultas.gerenciar`, `consultas.ler.todas`, `consultas.ler.proprias`, `consultas.atualizar.status.proprias` disponíveis via `temCapacidade()`.

- [ ] **Step 1: Expandir `src/modules/identity/domain/capacidades.ts`**

```ts
import type { Papel } from "./papeis";

export const CAPACIDADES = [
  "acesso.app",
  "usuarios.gerenciar",
  "pacientes.gerenciar",
  "pacientes.ler",
  "servicos.gerenciar",
  "servicos.ler",
  "fisioterapeutas.gerenciar",
  "fisioterapeutas.ler",
  "consultas.gerenciar",
  "consultas.ler.todas",
  "consultas.ler.proprias",
  "consultas.atualizar.status.proprias",
] as const;

export type Capacidade = (typeof CAPACIDADES)[number];

const PAPEIS_POR_CAPACIDADE: Record<Capacidade, readonly Papel[]> = {
  "acesso.app": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "usuarios.gerenciar": ["admin_tecnico"],
  "pacientes.gerenciar": ["recepcao", "admin_tecnico"],
  "pacientes.ler": ["recepcao", "fisioterapeuta", "gestor"],
  "servicos.gerenciar": ["recepcao", "admin_tecnico"],
  "servicos.ler": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "fisioterapeutas.gerenciar": ["recepcao", "admin_tecnico"],
  "fisioterapeutas.ler": ["recepcao", "fisioterapeuta", "gestor", "admin_tecnico"],
  "consultas.gerenciar": ["recepcao"],
  "consultas.ler.todas": ["recepcao", "gestor"],
  "consultas.ler.proprias": ["fisioterapeuta"],
  "consultas.atualizar.status.proprias": ["fisioterapeuta"],
};

export function capacidadesDePapeis(papeis: readonly Papel[]): Set<Capacidade> {
  const resultado = new Set<Capacidade>();
  for (const capacidade of CAPACIDADES) {
    const conferentes = PAPEIS_POR_CAPACIDADE[capacidade];
    if (papeis.some((papel) => conferentes.includes(papel))) {
      resultado.add(capacidade);
    }
  }
  return resultado;
}

export function temCapacidade(
  papeis: readonly Papel[],
  capacidade: Capacidade,
): boolean {
  return capacidadesDePapeis(papeis).has(capacidade);
}
```

- [ ] **Step 2: Estender `tests/unit/capacidades.test.ts`**

Adicionar ao final do arquivo:

```ts
describe("capacidades da agenda", () => {
  it.each([
    ["pacientes.gerenciar", "recepcao", true],
    ["pacientes.gerenciar", "fisioterapeuta", false],
    ["pacientes.gerenciar", "gestor", false],
    ["pacientes.gerenciar", "admin_tecnico", true],
    ["pacientes.ler", "recepcao", true],
    ["pacientes.ler", "fisioterapeuta", true],
    ["pacientes.ler", "gestor", true],
    ["pacientes.ler", "admin_tecnico", false],
    ["servicos.gerenciar", "recepcao", true],
    ["servicos.ler", "admin_tecnico", true],
    ["fisioterapeutas.gerenciar", "gestor", false],
    ["fisioterapeutas.ler", "admin_tecnico", true],
    ["consultas.gerenciar", "recepcao", true],
    ["consultas.gerenciar", "fisioterapeuta", false],
    ["consultas.gerenciar", "gestor", false],
    ["consultas.ler.todas", "recepcao", true],
    ["consultas.ler.todas", "gestor", true],
    ["consultas.ler.todas", "fisioterapeuta", false],
    ["consultas.ler.proprias", "fisioterapeuta", true],
    ["consultas.ler.proprias", "recepcao", false],
    ["consultas.atualizar.status.proprias", "fisioterapeuta", true],
    ["consultas.atualizar.status.proprias", "recepcao", false],
  ] as const)("%s em %s => %s", (capacidade, papel, esperado) => {
    expect(temCapacidade([papel], capacidade)).toBe(esperado);
  });

  it("gestor so pode LER consultas, nunca gerenciar", () => {
    expect(temCapacidade(["gestor"], "consultas.ler.todas")).toBe(true);
    expect(temCapacidade(["gestor"], "consultas.gerenciar")).toBe(false);
  });

  it("admin_tecnico nao tem consultas.* nem pacientes.ler por default", () => {
    expect(temCapacidade(["admin_tecnico"], "consultas.gerenciar")).toBe(false);
    expect(temCapacidade(["admin_tecnico"], "consultas.ler.todas")).toBe(false);
    expect(temCapacidade(["admin_tecnico"], "pacientes.ler")).toBe(false);
  });
});
```

- [ ] **Step 3: Rodar testes isolados**

```bash
npm run test -- tests/unit/capacidades.test.ts
```

Esperado: todos verdes (anteriores + novos).

- [ ] **Step 4: Validate completo**

```bash
npm run validate
```

- [ ] **Step 5: Commit**

```bash
git add src/modules/identity/domain/capacidades.ts tests/unit/capacidades.test.ts
git commit -m "feat(identity): extend capability map with scheduling module capabilities"
```

---

## Task 9: Domínio de paciente (schema + types + CPF validator)

**Files:**
- Create: `src/modules/patients/domain/cpf.ts`
- Create: `src/modules/patients/domain/paciente-schema.ts`
- Create: `src/modules/patients/domain/paciente-types.ts`
- Create: `tests/unit/cpf.test.ts`
- Create: `tests/unit/paciente-schema.test.ts`

**Interfaces:**
- Produces:
  - `normalizarCpf(valor: string): string` — strip pontos/traços, retorna só dígitos.
  - `cpfValido(cpf: string): boolean` — valida dígitos verificadores.
  - `pacienteSchemaCriar: z.ZodType<DadosPacienteCriar>` — Zod schema para criação.
  - `pacienteSchemaEditar: z.ZodType<DadosPacienteEditar>` — Zod schema para edição (requer `atualizado_em`).
  - Types `Paciente`, `DadosPacienteCriar`, `DadosPacienteEditar`.

- [ ] **Step 1: Criar `src/modules/patients/domain/cpf.ts`**

```ts
export function normalizarCpf(valor: string): string {
  return valor.replace(/\D+/g, "");
}

export function cpfValido(cpf: string): boolean {
  const digitos = normalizarCpf(cpf);
  if (digitos.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digitos)) return false;

  const calcularDigito = (base: string): number => {
    let soma = 0;
    for (let i = 0; i < base.length; i += 1) {
      soma += Number(base[i]) * (base.length + 1 - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  const d1 = calcularDigito(digitos.slice(0, 9));
  if (d1 !== Number(digitos[9])) return false;

  const d2 = calcularDigito(digitos.slice(0, 10));
  if (d2 !== Number(digitos[10])) return false;

  return true;
}
```

- [ ] **Step 2: Criar `tests/unit/cpf.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { cpfValido, normalizarCpf } from "../../src/modules/patients/domain/cpf";

describe("normalizarCpf", () => {
  it("remove pontos e tracos", () => {
    expect(normalizarCpf("123.456.789-00")).toBe("12345678900");
  });

  it("deixa so digitos quando ja limpo", () => {
    expect(normalizarCpf("12345678900")).toBe("12345678900");
  });

  it("retorna string vazia para input sem digitos", () => {
    expect(normalizarCpf("abc.def")).toBe("");
  });
});

describe("cpfValido", () => {
  it("aceita CPF valido com pontuacao", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
  });

  it("aceita CPF valido sem pontuacao", () => {
    expect(cpfValido("52998224725")).toBe(true);
  });

  it("rejeita digito verificador errado", () => {
    expect(cpfValido("12345678900")).toBe(false);
  });

  it("rejeita todos digitos iguais", () => {
    expect(cpfValido("11111111111")).toBe(false);
  });

  it("rejeita tamanho diferente de 11", () => {
    expect(cpfValido("123")).toBe(false);
    expect(cpfValido("123456789012")).toBe(false);
  });
});
```

- [ ] **Step 3: Criar `src/modules/patients/domain/paciente-schema.ts`**

```ts
import { z } from "zod";

import { cpfValido, normalizarCpf } from "./cpf";

const telefoneRegex = /^[\d\s()+-]{8,40}$/;
const cepRegex = /^\d{5}-?\d{3}$/;
const ufRegex = /^[A-Z]{2}$/;

const pacienteBaseSchema = z.object({
  nome_completo: z
    .string()
    .trim()
    .min(1, "Informe o nome completo.")
    .max(200, "Nome muito longo (máx. 200 caracteres)."),
  telefone: z
    .string()
    .trim()
    .min(1, "Informe o telefone.")
    .regex(telefoneRegex, "Telefone com formato inválido.")
    .transform((v) => v.trim()),
  email: z
    .string()
    .trim()
    .email("E-mail inválido.")
    .max(254)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  cpf: z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : normalizarCpf(v)))
    .refine((v) => v === undefined || v.length === 11, "CPF deve ter 11 dígitos.")
    .refine((v) => v === undefined || cpfValido(v), "CPF inválido.")
    .optional(),
  data_nascimento: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  nome_responsavel: z.string().trim().max(200).optional().or(z.literal("").transform(() => undefined)),
  telefone_responsavel: z
    .string()
    .trim()
    .regex(telefoneRegex, "Telefone com formato inválido.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_logradouro: z.string().trim().max(200).optional().or(z.literal("").transform(() => undefined)),
  endereco_numero: z.string().trim().max(20).optional().or(z.literal("").transform(() => undefined)),
  endereco_complemento: z.string().trim().max(100).optional().or(z.literal("").transform(() => undefined)),
  endereco_bairro: z.string().trim().max(100).optional().or(z.literal("").transform(() => undefined)),
  endereco_cidade: z.string().trim().max(100).optional().or(z.literal("").transform(() => undefined)),
  endereco_uf: z
    .string()
    .trim()
    .regex(ufRegex, "UF deve ter 2 letras maiúsculas.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  endereco_cep: z
    .string()
    .trim()
    .regex(cepRegex, "CEP no formato 00000-000.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  observacoes: z.string().trim().max(2000).optional().or(z.literal("").transform(() => undefined)),
});

export const pacienteSchemaCriar = pacienteBaseSchema.extend({
  idempotency_key: z.string().uuid(),
});

export const pacienteSchemaEditar = pacienteBaseSchema.extend({
  id: z.string().uuid(),
  atualizado_em: z.string(), // ISO timestamp vindo do form
});

export type DadosPacienteCriar = z.infer<typeof pacienteSchemaCriar>;
export type DadosPacienteEditar = z.infer<typeof pacienteSchemaEditar>;
```

- [ ] **Step 4: Criar `src/modules/patients/domain/paciente-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Paciente = Database["public"]["Tables"]["pacientes"]["Row"];
export type PacienteInsercao = Database["public"]["Tables"]["pacientes"]["Insert"];
export type PacienteAtualizacao = Database["public"]["Tables"]["pacientes"]["Update"];
```

- [ ] **Step 5: Criar `tests/unit/paciente-schema.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import {
  pacienteSchemaCriar,
  pacienteSchemaEditar,
} from "../../src/modules/patients/domain/paciente-schema";

const base = {
  idempotency_key: "11111111-1111-1111-1111-111111111111",
  nome_completo: "Maria Souza",
  telefone: "(11) 98765-4321",
};

describe("pacienteSchemaCriar", () => {
  it("aceita so nome e telefone", () => {
    const resultado = pacienteSchemaCriar.safeParse(base);
    expect(resultado.success).toBe(true);
  });

  it("rejeita nome vazio", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, nome_completo: "" });
    expect(resultado.success).toBe(false);
  });

  it("normaliza CPF com pontuacao", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, cpf: "529.982.247-25" });
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data.cpf).toBe("52998224725");
  });

  it("rejeita CPF invalido", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, cpf: "12345678900" });
    expect(resultado.success).toBe(false);
  });

  it("trata string vazia como ausente em opcional", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, cpf: "", email: "" });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.cpf).toBeUndefined();
      expect(resultado.data.email).toBeUndefined();
    }
  });

  it("aceita observacoes com ate 2000 chars", () => {
    const texto = "a".repeat(2000);
    const resultado = pacienteSchemaCriar.safeParse({ ...base, observacoes: texto });
    expect(resultado.success).toBe(true);
  });

  it("rejeita observacoes acima do limite", () => {
    const texto = "a".repeat(2001);
    const resultado = pacienteSchemaCriar.safeParse({ ...base, observacoes: texto });
    expect(resultado.success).toBe(false);
  });

  it("rejeita UF em minusculas", () => {
    const resultado = pacienteSchemaCriar.safeParse({ ...base, endereco_uf: "sp" });
    expect(resultado.success).toBe(false);
  });
});

describe("pacienteSchemaEditar", () => {
  it("requer id e atualizado_em", () => {
    const resultado = pacienteSchemaEditar.safeParse({
      ...base,
      id: "22222222-2222-2222-2222-222222222222",
      atualizado_em: "2026-10-06T12:00:00.000Z",
    });
    expect(resultado.success).toBe(true);
  });

  it("rejeita sem atualizado_em", () => {
    const resultado = pacienteSchemaEditar.safeParse({
      ...base,
      id: "22222222-2222-2222-2222-222222222222",
    });
    expect(resultado.success).toBe(false);
  });
});
```

- [ ] **Step 6: Rodar testes isolados**

```bash
npm run test -- tests/unit/cpf.test.ts tests/unit/paciente-schema.test.ts
```

- [ ] **Step 7: Validate completo**

```bash
npm run validate
```

- [ ] **Step 8: Commit**

```bash
git add src/modules/patients/ tests/unit/cpf.test.ts tests/unit/paciente-schema.test.ts
git commit -m "feat(patients): add CPF validator and Zod schemas for patient"
```

---

## Task 10: Domínio de serviço

**Files:**
- Create: `src/modules/services/domain/servico-schema.ts`
- Create: `src/modules/services/domain/servico-types.ts`
- Create: `tests/unit/servico-schema.test.ts`

**Interfaces:**
- Produces: `servicoSchemaCriar`, `servicoSchemaEditar`, types `Servico`, `DadosServicoCriar`, `DadosServicoEditar`.

- [ ] **Step 1: Criar `src/modules/services/domain/servico-schema.ts`**

```ts
import { z } from "zod";

const servicoBaseSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do serviço.").max(100),
  descricao: z.string().trim().max(1000).optional().or(z.literal("").transform(() => undefined)),
  duracao_minutos: z
    .coerce.number()
    .int("Duração em minutos deve ser número inteiro.")
    .positive("Duração deve ser positiva.")
    .max(480, "Duração máxima é 480 minutos (8 horas)."),
  preco: z
    .coerce.number()
    .nonnegative("Preço não pode ser negativo.")
    .multipleOf(0.01, "Preço com no máximo 2 casas decimais."),
});

export const servicoSchemaCriar = servicoBaseSchema.extend({
  idempotency_key: z.string().uuid(),
});

export const servicoSchemaEditar = servicoBaseSchema.extend({
  id: z.string().uuid(),
  atualizado_em: z.string(),
});

export type DadosServicoCriar = z.infer<typeof servicoSchemaCriar>;
export type DadosServicoEditar = z.infer<typeof servicoSchemaEditar>;
```

- [ ] **Step 2: Criar `src/modules/services/domain/servico-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Servico = Database["public"]["Tables"]["servicos"]["Row"];
export type ServicoInsercao = Database["public"]["Tables"]["servicos"]["Insert"];
export type ServicoAtualizacao = Database["public"]["Tables"]["servicos"]["Update"];
```

- [ ] **Step 3: Criar `tests/unit/servico-schema.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { servicoSchemaCriar } from "../../src/modules/services/domain/servico-schema";

const base = {
  idempotency_key: "11111111-1111-1111-1111-111111111111",
  nome: "Pilates clínico",
  duracao_minutos: 50,
  preco: 180,
};

describe("servicoSchemaCriar", () => {
  it("aceita servico valido", () => {
    const resultado = servicoSchemaCriar.safeParse(base);
    expect(resultado.success).toBe(true);
  });

  it("coage string numerica para number", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, duracao_minutos: "60", preco: "150.5" });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.duracao_minutos).toBe(60);
      expect(resultado.data.preco).toBe(150.5);
    }
  });

  it("rejeita duracao fracionada", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, duracao_minutos: 50.5 });
    expect(resultado.success).toBe(false);
  });

  it("rejeita preco com 3 casas decimais", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, preco: 180.123 });
    expect(resultado.success).toBe(false);
  });

  it("aceita preco zero (cortesia / retorno)", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, preco: 0 });
    expect(resultado.success).toBe(true);
  });

  it("rejeita duracao > 480 min", () => {
    const resultado = servicoSchemaCriar.safeParse({ ...base, duracao_minutos: 481 });
    expect(resultado.success).toBe(false);
  });
});
```

- [ ] **Step 4: Validate**

```bash
npm run validate
```

- [ ] **Step 5: Commit**

```bash
git add src/modules/services/ tests/unit/servico-schema.test.ts
git commit -m "feat(services): add service Zod schemas and types"
```

---

## Task 11: Domínio de fisioterapeuta

**Files:**
- Create: `src/modules/therapists/domain/fisioterapeuta-schema.ts`
- Create: `src/modules/therapists/domain/fisioterapeuta-types.ts`
- Create: `tests/unit/fisioterapeuta-schema.test.ts`

**Interfaces:**
- Produces: `fisioterapeutaSchemaCriar`, `fisioterapeutaSchemaEditar`, types `Fisioterapeuta`, `DadosFisioterapeutaCriar`, `DadosFisioterapeutaEditar`.

- [ ] **Step 1: Criar `src/modules/therapists/domain/fisioterapeuta-schema.ts`**

```ts
import { z } from "zod";

const telefoneRegex = /^[\d\s()+-]{8,40}$/;

const fisioterapeutaBaseSchema = z.object({
  nome_completo: z.string().trim().min(1).max(200),
  registro_profissional: z.string().trim().max(50).optional().or(z.literal("").transform(() => undefined)),
  email: z
    .string()
    .trim()
    .email("E-mail inválido.")
    .max(254)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  telefone: z
    .string()
    .trim()
    .regex(telefoneRegex, "Telefone com formato inválido.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  user_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
});

export const fisioterapeutaSchemaCriar = fisioterapeutaBaseSchema.extend({
  idempotency_key: z.string().uuid(),
});

export const fisioterapeutaSchemaEditar = fisioterapeutaBaseSchema.extend({
  id: z.string().uuid(),
  atualizado_em: z.string(),
});

export type DadosFisioterapeutaCriar = z.infer<typeof fisioterapeutaSchemaCriar>;
export type DadosFisioterapeutaEditar = z.infer<typeof fisioterapeutaSchemaEditar>;
```

- [ ] **Step 2: Criar `src/modules/therapists/domain/fisioterapeuta-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Fisioterapeuta = Database["public"]["Tables"]["fisioterapeutas"]["Row"];
```

- [ ] **Step 3: Criar `tests/unit/fisioterapeuta-schema.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { fisioterapeutaSchemaCriar } from "../../src/modules/therapists/domain/fisioterapeuta-schema";

const base = {
  idempotency_key: "11111111-1111-1111-1111-111111111111",
  nome_completo: "Dr. João Silva",
};

describe("fisioterapeutaSchemaCriar", () => {
  it("aceita so com nome", () => {
    expect(fisioterapeutaSchemaCriar.safeParse(base).success).toBe(true);
  });

  it("aceita user_id uuid", () => {
    const resultado = fisioterapeutaSchemaCriar.safeParse({
      ...base,
      user_id: "22222222-2222-2222-2222-222222222222",
    });
    expect(resultado.success).toBe(true);
  });

  it("rejeita user_id em formato invalido", () => {
    const resultado = fisioterapeutaSchemaCriar.safeParse({ ...base, user_id: "nao-eh-uuid" });
    expect(resultado.success).toBe(false);
  });
});
```

- [ ] **Step 4: Validate**

```bash
npm run validate
```

- [ ] **Step 5: Commit**

```bash
git add src/modules/therapists/ tests/unit/fisioterapeuta-schema.test.ts
git commit -m "feat(therapists): add therapist Zod schemas and types"
```

---

## Task 12: State machine de status de consulta

**Files:**
- Create: `src/modules/scheduling/domain/status-consulta.ts`
- Create: `tests/unit/status-consulta.test.ts`

**Interfaces:**
- Produces:
  - `StatusConsulta` type.
  - `TRANSICOES_VALIDAS: Record<StatusConsulta, readonly StatusConsulta[]>` — mapa das transições permitidas.
  - `podeTransicionar(de: StatusConsulta, para: StatusConsulta): boolean`.
  - `ehReversao(de, para): boolean` — true quando é reverter status terminal.
  - `STATUS_TERMINAIS: readonly StatusConsulta[]`.

- [ ] **Step 1: Criar `src/modules/scheduling/domain/status-consulta.ts`**

```ts
export const STATUS_CONSULTA = [
  "agendada",
  "confirmada",
  "concluida",
  "cancelada",
  "falta",
] as const;

export type StatusConsulta = (typeof STATUS_CONSULTA)[number];

export const STATUS_TERMINAIS: readonly StatusConsulta[] = ["concluida", "cancelada", "falta"];

export const TRANSICOES_VALIDAS: Record<StatusConsulta, readonly StatusConsulta[]> = {
  agendada: ["confirmada", "concluida", "cancelada", "falta"],
  confirmada: ["concluida", "cancelada", "falta"],
  concluida: ["agendada", "confirmada"],
  cancelada: ["agendada"],
  falta: ["agendada"],
};

export function podeTransicionar(de: StatusConsulta, para: StatusConsulta): boolean {
  if (de === para) return false;
  return TRANSICOES_VALIDAS[de].includes(para);
}

export function ehReversao(de: StatusConsulta, para: StatusConsulta): boolean {
  return STATUS_TERMINAIS.includes(de) && (para === "agendada" || para === "confirmada");
}
```

- [ ] **Step 2: Criar `tests/unit/status-consulta.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import {
  STATUS_CONSULTA,
  STATUS_TERMINAIS,
  ehReversao,
  podeTransicionar,
} from "../../src/modules/scheduling/domain/status-consulta";

describe("podeTransicionar", () => {
  it("agendada -> confirmada", () => {
    expect(podeTransicionar("agendada", "confirmada")).toBe(true);
  });

  it("agendada -> concluida direto", () => {
    expect(podeTransicionar("agendada", "concluida")).toBe(true);
  });

  it("confirmada -> concluida", () => {
    expect(podeTransicionar("confirmada", "concluida")).toBe(true);
  });

  it("concluida -> cancelada e invalida", () => {
    expect(podeTransicionar("concluida", "cancelada")).toBe(false);
  });

  it("concluida -> agendada e reversao valida", () => {
    expect(podeTransicionar("concluida", "agendada")).toBe(true);
  });

  it("concluida -> confirmada e reversao valida", () => {
    expect(podeTransicionar("concluida", "confirmada")).toBe(true);
  });

  it("cancelada -> agendada e reversao valida", () => {
    expect(podeTransicionar("cancelada", "agendada")).toBe(true);
  });

  it("falta -> agendada e reversao valida", () => {
    expect(podeTransicionar("falta", "agendada")).toBe(true);
  });

  it("mesmo status para mesmo status e invalido", () => {
    for (const status of STATUS_CONSULTA) {
      expect(podeTransicionar(status, status)).toBe(false);
    }
  });

  it("cancelada -> concluida e invalido", () => {
    expect(podeTransicionar("cancelada", "concluida")).toBe(false);
  });
});

describe("ehReversao", () => {
  it("reconhece reversao de concluida", () => {
    expect(ehReversao("concluida", "agendada")).toBe(true);
    expect(ehReversao("concluida", "confirmada")).toBe(true);
  });

  it("reconhece reversao de cancelada e falta", () => {
    expect(ehReversao("cancelada", "agendada")).toBe(true);
    expect(ehReversao("falta", "agendada")).toBe(true);
  });

  it("transicao normal nao e reversao", () => {
    expect(ehReversao("agendada", "confirmada")).toBe(false);
    expect(ehReversao("confirmada", "concluida")).toBe(false);
  });
});

describe("STATUS_TERMINAIS", () => {
  it("inclui concluida, cancelada, falta", () => {
    expect([...STATUS_TERMINAIS].sort()).toEqual(["cancelada", "concluida", "falta"]);
  });
});
```

- [ ] **Step 3: Validate**

```bash
npm run validate
```

- [ ] **Step 4: Commit**

```bash
git add src/modules/scheduling/domain/status-consulta.ts tests/unit/status-consulta.test.ts
git commit -m "feat(scheduling): add consulta status state machine"
```

---

## Task 13: Domínio de consulta — schema + conflito + cálculo de fim

**Files:**
- Create: `src/modules/scheduling/domain/consulta-schema.ts`
- Create: `src/modules/scheduling/domain/consulta-types.ts`
- Create: `src/modules/scheduling/domain/conflito.ts`
- Create: `tests/unit/consulta-schema.test.ts`
- Create: `tests/unit/conflito.test.ts`

**Interfaces:**
- Produces:
  - `consultaSchemaCriar`, `consultaSchemaRemarcar`, `consultaSchemaAtribuirFisio`, `consultaSchemaMudarStatus`.
  - Types `Consulta`, `DadosConsultaCriar`, `DadosConsultaRemarcar`, `DadosConsultaAtribuirFisio`, `DadosConsultaMudarStatus`.
  - `calcularFim(inicio: Date, duracaoMinutos: number): Date`.
  - `conflita(a: {inicio: Date; fim: Date}, b: {inicio: Date; fim: Date}): boolean`.

- [ ] **Step 1: Criar `src/modules/scheduling/domain/consulta-types.ts`**

```ts
import type { Database } from "@/lib/supabase/database.types";

export type Consulta = Database["public"]["Tables"]["consultas"]["Row"];
```

- [ ] **Step 2: Criar `src/modules/scheduling/domain/conflito.ts`**

```ts
export function calcularFim(inicio: Date, duracaoMinutos: number): Date {
  const fim = new Date(inicio);
  fim.setMinutes(fim.getMinutes() + duracaoMinutos);
  return fim;
}

export function conflita(
  a: { inicio: Date; fim: Date },
  b: { inicio: Date; fim: Date },
): boolean {
  return a.inicio < b.fim && b.inicio < a.fim;
}
```

- [ ] **Step 3: Criar `tests/unit/conflito.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { calcularFim, conflita } from "../../src/modules/scheduling/domain/conflito";

describe("calcularFim", () => {
  it("adiciona duracao em minutos", () => {
    const inicio = new Date("2026-10-06T14:00:00Z");
    expect(calcularFim(inicio, 50).toISOString()).toBe("2026-10-06T14:50:00.000Z");
  });

  it("atravessa hora cheia", () => {
    const inicio = new Date("2026-10-06T13:50:00Z");
    expect(calcularFim(inicio, 20).toISOString()).toBe("2026-10-06T14:10:00.000Z");
  });

  it("nao muta o input", () => {
    const inicio = new Date("2026-10-06T14:00:00Z");
    calcularFim(inicio, 50);
    expect(inicio.toISOString()).toBe("2026-10-06T14:00:00.000Z");
  });
});

describe("conflita", () => {
  const base = {
    inicio: new Date("2026-10-06T14:00:00Z"),
    fim: new Date("2026-10-06T15:00:00Z"),
  };

  it("sobreposicao total", () => {
    expect(conflita(base, base)).toBe(true);
  });

  it("sobreposicao parcial no inicio", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T14:30:00Z"),
        fim: new Date("2026-10-06T15:30:00Z"),
      }),
    ).toBe(true);
  });

  it("sobreposicao parcial no fim", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T13:30:00Z"),
        fim: new Date("2026-10-06T14:30:00Z"),
      }),
    ).toBe(true);
  });

  it("adjacente nao conflita", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T15:00:00Z"),
        fim: new Date("2026-10-06T16:00:00Z"),
      }),
    ).toBe(false);
  });

  it("totalmente antes nao conflita", () => {
    expect(
      conflita(base, {
        inicio: new Date("2026-10-06T12:00:00Z"),
        fim: new Date("2026-10-06T13:00:00Z"),
      }),
    ).toBe(false);
  });
});
```

- [ ] **Step 4: Criar `src/modules/scheduling/domain/consulta-schema.ts`**

```ts
import { z } from "zod";

import { STATUS_CONSULTA } from "./status-consulta";

const uuidOuVazio = z.string().uuid().optional().or(z.literal("").transform(() => undefined));
const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Data/hora inválida.");

export const consultaSchemaCriar = z.object({
  idempotency_key: z.string().uuid(),
  paciente_id: z.string().uuid("Selecione um paciente."),
  servico_id: z.string().uuid("Selecione um serviço."),
  fisioterapeuta_id: uuidOuVazio,
  inicio_em: isoDateTime,
  observacoes: z.string().trim().max(2000).optional().or(z.literal("").transform(() => undefined)),
  preco_cobrado: z.coerce.number().nonnegative().multipleOf(0.01),
});

export const consultaSchemaRemarcar = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  inicio_em: isoDateTime,
  motivo: z.string().trim().max(500).optional().or(z.literal("").transform(() => undefined)),
});

export const consultaSchemaAtribuirFisio = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  fisioterapeuta_id: z.string().uuid("Selecione um fisioterapeuta.").nullable(),
});

export const consultaSchemaMudarStatus = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  novo_status: z.enum(STATUS_CONSULTA),
  motivo: z.string().trim().max(500).optional().or(z.literal("").transform(() => undefined)),
});

export const consultaSchemaEditarObservacoes = z.object({
  id: z.string().uuid(),
  atualizado_em: z.string(),
  observacoes: z.string().trim().max(2000),
});

export type DadosConsultaCriar = z.infer<typeof consultaSchemaCriar>;
export type DadosConsultaRemarcar = z.infer<typeof consultaSchemaRemarcar>;
export type DadosConsultaAtribuirFisio = z.infer<typeof consultaSchemaAtribuirFisio>;
export type DadosConsultaMudarStatus = z.infer<typeof consultaSchemaMudarStatus>;
export type DadosConsultaEditarObservacoes = z.infer<typeof consultaSchemaEditarObservacoes>;
```

- [ ] **Step 5: Criar `tests/unit/consulta-schema.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import {
  consultaSchemaAtribuirFisio,
  consultaSchemaCriar,
  consultaSchemaMudarStatus,
  consultaSchemaRemarcar,
} from "../../src/modules/scheduling/domain/consulta-schema";

const uuid1 = "11111111-1111-1111-1111-111111111111";
const uuid2 = "22222222-2222-2222-2222-222222222222";
const uuid3 = "33333333-3333-3333-3333-333333333333";

describe("consultaSchemaCriar", () => {
  const base = {
    idempotency_key: uuid1,
    paciente_id: uuid2,
    servico_id: uuid3,
    inicio_em: "2026-10-06T14:00:00Z",
    preco_cobrado: 180,
  };

  it("aceita consulta minima (sem fisio)", () => {
    expect(consultaSchemaCriar.safeParse(base).success).toBe(true);
  });

  it("aceita consulta com fisio", () => {
    const resultado = consultaSchemaCriar.safeParse({
      ...base,
      fisioterapeuta_id: "44444444-4444-4444-4444-444444444444",
    });
    expect(resultado.success).toBe(true);
  });

  it("rejeita paciente_id invalido", () => {
    expect(consultaSchemaCriar.safeParse({ ...base, paciente_id: "x" }).success).toBe(false);
  });

  it("rejeita inicio_em invalido", () => {
    expect(consultaSchemaCriar.safeParse({ ...base, inicio_em: "nao-eh-data" }).success).toBe(false);
  });
});

describe("consultaSchemaRemarcar", () => {
  it("requer id, atualizado_em e inicio_em", () => {
    const resultado = consultaSchemaRemarcar.safeParse({
      id: uuid1,
      atualizado_em: "2026-10-06T12:00:00.000Z",
      inicio_em: "2026-10-07T10:00:00Z",
    });
    expect(resultado.success).toBe(true);
  });
});

describe("consultaSchemaAtribuirFisio", () => {
  it("aceita fisioterapeuta_id null (desatribuir)", () => {
    expect(
      consultaSchemaAtribuirFisio.safeParse({
        id: uuid1,
        atualizado_em: "2026-10-06T12:00:00.000Z",
        fisioterapeuta_id: null,
      }).success,
    ).toBe(true);
  });

  it("aceita uuid de fisio", () => {
    expect(
      consultaSchemaAtribuirFisio.safeParse({
        id: uuid1,
        atualizado_em: "2026-10-06T12:00:00.000Z",
        fisioterapeuta_id: uuid2,
      }).success,
    ).toBe(true);
  });
});

describe("consultaSchemaMudarStatus", () => {
  it("aceita todos os status validos", () => {
    for (const s of ["agendada", "confirmada", "concluida", "cancelada", "falta"] as const) {
      const resultado = consultaSchemaMudarStatus.safeParse({
        id: uuid1,
        atualizado_em: "2026-10-06T12:00:00.000Z",
        novo_status: s,
      });
      expect(resultado.success).toBe(true);
    }
  });

  it("rejeita status invalido", () => {
    const resultado = consultaSchemaMudarStatus.safeParse({
      id: uuid1,
      atualizado_em: "2026-10-06T12:00:00.000Z",
      novo_status: "em_atendimento",
    });
    expect(resultado.success).toBe(false);
  });
});
```

- [ ] **Step 6: Validate**

```bash
npm run validate
```

- [ ] **Step 7: Commit**

```bash
git add src/modules/scheduling/domain/ tests/unit/conflito.test.ts tests/unit/consulta-schema.test.ts
git commit -m "feat(scheduling): add consulta schemas, conflict and end-time helpers"
```

---

## Task 14: Infra helpers — correlação, dinheiro, data, idempotência

**Files:**
- Create: `src/lib/correlation-id.ts`
- Create: `src/lib/money.ts`
- Create: `src/lib/data-br.ts`
- Create: `src/lib/idempotency.ts`
- Create: `tests/unit/correlation-id.test.ts`
- Create: `tests/unit/money.test.ts`
- Create: `tests/unit/data-br.test.ts`

**Interfaces:**
- Produces:
  - `gerarRequestId(): string` — 8 chars `ABC-DEF`.
  - `formatarMoeda(valor: number): string` — `"R$ 180,00"`.
  - `parseMoedaInput(entrada: string): number` — `"R$ 1.234,56"` → `1234.56`.
  - `formatarDataHora(d: Date | string): string` — `"06/10/2026, terça às 14:00"`.
  - `formatarDataCurta(d: Date | string): string` — `"06/10/2026"`.
  - `verificarEguardarIdempotencia<T>(key: string, userId: string, fn: () => Promise<T>): Promise<T>`.

- [ ] **Step 1: Criar `src/lib/correlation-id.ts`**

```ts
const ALFABETO = "ABCDEFGHIJKLMNPQRSTUVWXYZ23456789"; // sem O/0/I/1 para evitar confusao
const COMPRIMENTO = 7; // produz "ABC-DEFG"

export function gerarRequestId(): string {
  let chars = "";
  for (let i = 0; i < COMPRIMENTO; i += 1) {
    chars += ALFABETO[Math.floor(Math.random() * ALFABETO.length)];
  }
  return `${chars.slice(0, 3)}-${chars.slice(3)}`;
}
```

- [ ] **Step 2: Criar `tests/unit/correlation-id.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { gerarRequestId } from "../../src/lib/correlation-id";

describe("gerarRequestId", () => {
  it("gera formato ABC-DEFG", () => {
    const id = gerarRequestId();
    expect(id).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{4}$/);
  });

  it("evita caracteres ambiguos", () => {
    for (let i = 0; i < 100; i += 1) {
      const id = gerarRequestId();
      expect(id).not.toMatch(/[OI01]/);
    }
  });
});
```

- [ ] **Step 3: Criar `src/lib/money.ts`**

```ts
const formatador = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatarMoeda(valor: number): string {
  return formatador.format(valor);
}

export function parseMoedaInput(entrada: string): number {
  const limpo = entrada
    .replace(/[^\d,.-]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const n = Number(limpo);
  if (Number.isNaN(n)) {
    throw new Error("Valor monetário inválido.");
  }
  return n;
}
```

- [ ] **Step 4: Criar `tests/unit/money.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { formatarMoeda, parseMoedaInput } from "../../src/lib/money";

describe("formatarMoeda", () => {
  it("180 -> R$ 180,00", () => {
    expect(formatarMoeda(180)).toBe("R$ 180,00");
  });

  it("1234.56 -> R$ 1.234,56", () => {
    expect(formatarMoeda(1234.56)).toBe("R$ 1.234,56");
  });

  it("0 -> R$ 0,00", () => {
    expect(formatarMoeda(0)).toBe("R$ 0,00");
  });
});

describe("parseMoedaInput", () => {
  it("R$ 1.234,56 -> 1234.56", () => {
    expect(parseMoedaInput("R$ 1.234,56")).toBe(1234.56);
  });

  it("180 -> 180", () => {
    expect(parseMoedaInput("180")).toBe(180);
  });

  it("texto invalido lanca", () => {
    expect(() => parseMoedaInput("abc")).toThrow();
  });
});
```

- [ ] **Step 5: Criar `src/lib/data-br.ts`**

```ts
import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { ptBR } from "date-fns/locale";

const FUSO = "America/Sao_Paulo";

export function formatarDataHora(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "dd/MM/yyyy, EEEE 'às' HH:mm", { locale: ptBR });
}

export function formatarDataCurta(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "dd/MM/yyyy", { locale: ptBR });
}

export function formatarHora(d: Date | string): string {
  const data = typeof d === "string" ? new Date(d) : d;
  const zoned = toZonedTime(data, FUSO);
  return format(zoned, "HH:mm", { locale: ptBR });
}
```

- [ ] **Step 6: Criar `tests/unit/data-br.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { formatarDataCurta, formatarDataHora, formatarHora } from "../../src/lib/data-br";

describe("formatarDataHora", () => {
  it("formata ISO em pt-BR com fuso Sao Paulo", () => {
    const resultado = formatarDataHora("2026-10-06T17:00:00Z");
    // 17:00 UTC = 14:00 em America/Sao_Paulo (sem horario de verao)
    expect(resultado).toContain("06/10/2026");
    expect(resultado).toContain("14:00");
  });
});

describe("formatarDataCurta", () => {
  it("so a data", () => {
    expect(formatarDataCurta("2026-10-06T17:00:00Z")).toBe("06/10/2026");
  });
});

describe("formatarHora", () => {
  it("so a hora", () => {
    expect(formatarHora("2026-10-06T17:00:00Z")).toBe("14:00");
  });
});
```

- [ ] **Step 7: Criar `src/lib/idempotency.ts`**

```ts
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Verifica se uma mutacao com esta chave + usuario ja foi executada.
 * Se sim, retorna o resultado anterior. Se nao, executa fn, guarda e retorna.
 *
 * TTL de 24h aplicado via cleanup lazy (nao implementado neste MVP;
 * TASK 009 pode adicionar pg_cron para expurgo).
 */
export async function verificarEguardarIdempotencia<T>(
  key: string,
  userId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const supabase = await createSupabaseServerClient();

  const { data: existente } = await supabase
    .from("idempotencia_mutacoes")
    .select("resultado")
    .eq("chave", key)
    .eq("usuario_id", userId)
    .maybeSingle();

  if (existente) {
    return existente.resultado as T;
  }

  const resultado = await fn();

  await supabase.from("idempotencia_mutacoes").insert({
    chave: key,
    usuario_id: userId,
    resultado: resultado as never,
  });

  return resultado;
}
```

(Teste de integração de `verificarEguardarIdempotencia` acontece junto com o server action da Task 15.)

- [ ] **Step 8: Validate**

```bash
npm run validate
```

- [ ] **Step 9: Commit**

```bash
git add src/lib/correlation-id.ts src/lib/money.ts src/lib/data-br.ts src/lib/idempotency.ts tests/unit/
git commit -m "feat(lib): add correlation id, money, date formatters and idempotency helper"
```

---

## Task 15: Server actions e queries de paciente

**Files:**
- Create: `src/modules/patients/server/paciente-queries.ts`
- Create: `src/modules/patients/server/paciente-actions.ts`
- Create: `src/modules/patients/server/erros.ts`
- Create: `tests/integration/paciente-actions.test.ts` (requer suíte de integração configurada; se ainda não existir setup, criar neste task)
- Create: `tests/integration/setup.ts` (helper para teste integração com Supabase)
- Modify: `vitest.config.ts` ou criar `vitest.integration.config.ts`
- Modify: `package.json` scripts

**Interfaces:**
- Produces:
  - Query functions: `listarPacientes({ busca?: string, incluirArquivados?: boolean })`, `buscarPacientePorId(id)`, `buscarPacientesParaAutocomplete(q, limite)`.
  - Server actions: `criarPaciente(prev, formData)`, `atualizarPaciente(prev, formData)`, `arquivarPaciente(id, atualizado_em)`, `reativarPaciente(id, atualizado_em)`.
  - Erros tipados: `ErroConflitoAtualizacao`, `ErroConflitoDadoUnico`.

- [ ] **Step 1: Criar `src/modules/patients/server/erros.ts`**

```ts
export type CodigoErro =
  | "nao_autenticado"
  | "sem_permissao"
  | "validacao"
  | "conflito_dado_unico"
  | "conflito_atualizacao"
  | "nao_encontrado"
  | "erro_interno";

export type ResultadoAcao<T> =
  | { ok: true; dados: T }
  | { ok: false; codigo: CodigoErro; mensagem: string; requestId: string; detalhes?: Record<string, string[]> };
```

- [ ] **Step 2: Criar `src/modules/patients/server/paciente-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Paciente } from "../domain/paciente-types";

export async function listarPacientes(opcoes: {
  busca?: string;
  incluirArquivados?: boolean;
  limite?: number;
} = {}): Promise<Paciente[]> {
  const { busca, incluirArquivados = false, limite = 100 } = opcoes;
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("pacientes")
    .select("*")
    .order("nome_completo", { ascending: true })
    .limit(limite);

  if (!incluirArquivados) {
    query = query.eq("ativo", true);
  }

  if (busca && busca.trim()) {
    const termo = `%${busca.trim()}%`;
    query = query.or(
      `nome_completo.ilike.${termo},telefone.ilike.${termo},cpf.ilike.${termo}`,
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function buscarPacientePorId(id: string): Promise<Paciente | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("pacientes").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function buscarPacientesParaAutocomplete(
  q: string,
  limite = 20,
): Promise<Paciente[]> {
  if (!q.trim()) return [];
  const normalizado = q.trim();
  const normalizadoDigitos = normalizado.replace(/\D+/g, "");

  const supabase = await createSupabaseServerClient();
  const or: string[] = [`nome_completo.ilike.%${normalizado}%`];
  if (normalizadoDigitos.length >= 3) {
    or.push(`telefone.ilike.%${normalizadoDigitos}%`);
    or.push(`cpf.eq.${normalizadoDigitos}`);
  }

  const { data, error } = await supabase
    .from("pacientes")
    .select("*")
    .or(or.join(","))
    .eq("ativo", true)
    .limit(limite);
  if (error) throw error;
  return data ?? [];
}
```

- [ ] **Step 3: Criar `src/modules/patients/server/paciente-actions.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { autorizar } from "@/modules/identity/server/carregar-sessao";
import {
  pacienteSchemaCriar,
  pacienteSchemaEditar,
} from "../domain/paciente-schema";
import type { Paciente } from "../domain/paciente-types";

import type { ResultadoAcao } from "./erros";

function erroValidacao<T>(mensagem: string, requestId: string, detalhes?: Record<string, string[]>): ResultadoAcao<T> {
  return { ok: false, codigo: "validacao", mensagem, requestId, detalhes };
}

function erro<T>(codigo: ResultadoAcao<T> extends { ok: false; codigo: infer C } ? C : never, mensagem: string, requestId: string): ResultadoAcao<T> {
  return { ok: false, codigo: codigo as never, mensagem, requestId };
}

export async function criarPaciente(formData: FormData): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para cadastrar pacientes.", requestId);
  }

  const bruto = Object.fromEntries(formData.entries());
  const parsed = pacienteSchemaCriar.safeParse(bruto);
  if (!parsed.success) {
    const detalhes: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      if (!detalhes[path]) detalhes[path] = [];
      detalhes[path].push(issue.message);
    }
    return erroValidacao<Paciente>("Verifique os campos do formulário.", requestId, detalhes);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const resultado = await verificarEguardarIdempotencia<ResultadoAcao<Paciente>>(
      dados.idempotency_key,
      auth.sessao.usuarioId,
      async () => {
        const { data, error } = await supabase
          .from("pacientes")
          .insert({
            nome_completo: dados.nome_completo,
            telefone: dados.telefone,
            email: dados.email,
            cpf: dados.cpf,
            data_nascimento: dados.data_nascimento,
            nome_responsavel: dados.nome_responsavel,
            telefone_responsavel: dados.telefone_responsavel,
            endereco_logradouro: dados.endereco_logradouro,
            endereco_numero: dados.endereco_numero,
            endereco_complemento: dados.endereco_complemento,
            endereco_bairro: dados.endereco_bairro,
            endereco_cidade: dados.endereco_cidade,
            endereco_uf: dados.endereco_uf,
            endereco_cep: dados.endereco_cep,
            observacoes: dados.observacoes,
            criado_por: auth.sessao.usuarioId,
            atualizado_por: auth.sessao.usuarioId,
          })
          .select()
          .single();

        if (error) {
          if (error.code === "23505") {
            return erro<Paciente>("conflito_dado_unico",
              "Já existe um paciente com este CPF.", requestId);
          }
          console.error(`[req_id=${requestId}] criarPaciente insert`, error);
          return erro<Paciente>("erro_interno",
            `Não foi possível salvar. Código: ${requestId}.`, requestId);
        }

        return { ok: true as const, dados: data };
      },
    );

    if (resultado.ok) revalidatePath("/app/pacientes");
    return resultado;
  } catch (e) {
    console.error(`[req_id=${requestId}] criarPaciente`, e);
    return erro<Paciente>("erro_interno",
      `Erro ao salvar paciente. Código: ${requestId}.`, requestId);
  }
}

export async function atualizarPaciente(formData: FormData): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para editar pacientes.", requestId);
  }

  const bruto = Object.fromEntries(formData.entries());
  const parsed = pacienteSchemaEditar.safeParse(bruto);
  if (!parsed.success) {
    const detalhes: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      if (!detalhes[path]) detalhes[path] = [];
      detalhes[path].push(issue.message);
    }
    return erroValidacao<Paciente>("Verifique os campos do formulário.", requestId, detalhes);
  }

  const dados = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("pacientes")
    .update({
      nome_completo: dados.nome_completo,
      telefone: dados.telefone,
      email: dados.email,
      cpf: dados.cpf,
      data_nascimento: dados.data_nascimento,
      nome_responsavel: dados.nome_responsavel,
      telefone_responsavel: dados.telefone_responsavel,
      endereco_logradouro: dados.endereco_logradouro,
      endereco_numero: dados.endereco_numero,
      endereco_complemento: dados.endereco_complemento,
      endereco_bairro: dados.endereco_bairro,
      endereco_cidade: dados.endereco_cidade,
      endereco_uf: dados.endereco_uf,
      endereco_cep: dados.endereco_cep,
      observacoes: dados.observacoes,
      atualizado_por: auth.sessao.usuarioId,
    })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return erro<Paciente>("conflito_dado_unico",
        "Já existe outro paciente com este CPF.", requestId);
    }
    console.error(`[req_id=${requestId}] atualizarPaciente`, error);
    return erro<Paciente>("erro_interno",
      `Não foi possível salvar. Código: ${requestId}.`, requestId);
  }

  if (!data) {
    return erro<Paciente>("conflito_atualizacao",
      "Este paciente foi alterado por outra pessoa. Recarregue a página para ver a versão mais recente.", requestId);
  }

  revalidatePath("/app/pacientes");
  revalidatePath(`/app/pacientes/${dados.id}`);
  return { ok: true, dados: data };
}

export async function arquivarPaciente(id: string, atualizado_em: string): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para arquivar pacientes.", requestId);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pacientes")
    .update({ ativo: false, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    console.error(`[req_id=${requestId}] arquivarPaciente`, error);
    return erro<Paciente>("erro_interno",
      `Não foi possível arquivar. Código: ${requestId}.`, requestId);
  }
  if (!data) {
    return erro<Paciente>("conflito_atualizacao",
      "Este paciente foi alterado por outra pessoa. Recarregue a página.", requestId);
  }

  revalidatePath("/app/pacientes");
  return { ok: true, dados: data };
}

export async function reativarPaciente(id: string, atualizado_em: string): Promise<ResultadoAcao<Paciente>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("pacientes.gerenciar");
  if (!auth.ok) {
    return erro<Paciente>(auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para reativar pacientes.", requestId);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pacientes")
    .update({ ativo: true, atualizado_por: auth.sessao.usuarioId })
    .eq("id", id)
    .eq("atualizado_em", atualizado_em)
    .select()
    .maybeSingle();

  if (error || !data) {
    return erro<Paciente>("conflito_atualizacao",
      "Operação não concluída. Recarregue a página.", requestId);
  }

  revalidatePath("/app/pacientes");
  return { ok: true, dados: data };
}
```

- [ ] **Step 4: Rodar validate (sem teste integração ainda)**

```bash
npm run validate
```

- [ ] **Step 5: Commit das queries + actions sem integração**

```bash
git add src/modules/patients/server/ src/modules/patients/domain/paciente-types.ts
git commit -m "feat(patients): server queries, actions and typed errors with harness"
```

**Nota sobre testes de integração**: a suíte completa de integração contra Supabase real requer setup que não existe neste repo ainda (projeto Supabase de teste, variáveis separadas, cleanup entre testes). Introduzir essa suíte está **fora do escopo** desta TASK — fica para TASK 009 ou um TASK dedicado. Nesta TASK, validamos a lógica das actions via:

1. Testes unitários dos schemas (feitos nas Tasks 9/10/11/12/13).
2. Testes E2E (Tasks 32–36) que exercitam o fluxo completo em ambiente real.
3. Smoke test manual na UI.

Isso é um **trade-off consciente** registrado como pendência em `tasks/active/002-agenda-minima.md` quando for criado.

---

## Task 16: Server actions e queries de serviço

**Files:**
- Create: `src/modules/services/server/servico-queries.ts`
- Create: `src/modules/services/server/servico-actions.ts`

**Interfaces:**
- Produces:
  - `listarServicos({ incluirInativos?: boolean })`.
  - `buscarServicoPorId(id)`.
  - Actions: `criarServico`, `atualizarServico`, `arquivarServico`, `reativarServico`.
  - `arquivarServico` **bloqueia** se existem consultas futuras não terminais usando esse serviço.

- [ ] **Step 1: Criar `src/modules/services/server/servico-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Servico } from "../domain/servico-types";

export async function listarServicos(opcoes: {
  incluirInativos?: boolean;
} = {}): Promise<Servico[]> {
  const { incluirInativos = false } = opcoes;
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("servicos").select("*").order("nome");
  if (!incluirInativos) query = query.eq("ativo", true);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function buscarServicoPorId(id: string): Promise<Servico | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("servicos").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function contarConsultasFuturasAtivasDoServico(servico_id: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const agora = new Date().toISOString();
  const { count, error } = await supabase
    .from("consultas")
    .select("id", { count: "exact", head: true })
    .eq("servico_id", servico_id)
    .gte("inicio_em", agora)
    .not("status", "in", "(cancelada,falta,concluida)");
  if (error) throw error;
  return count ?? 0;
}
```

- [ ] **Step 2: Criar `src/modules/services/server/servico-actions.ts`**

Seguir o mesmo padrão de `paciente-actions.ts` (gerar `requestId`, autorizar `servicos.gerenciar`, validar com Zod, idempotency para criar, concorrência otimista para editar). Adicional: `arquivarServico` chama `contarConsultasFuturasAtivasDoServico`; se > 0, retorna erro específico:

```ts
if (await contarConsultasFuturasAtivasDoServico(id) > 0) {
  return erro<Servico>("estado_invalido",
    "Este serviço tem consultas futuras ativas. Reatribua ou cancele-as antes de arquivar.", requestId);
}
```

(Código completo análogo ao da Task 15 — repetir estrutura substituindo tabela, schema e capability.)

- [ ] **Step 3: Validate**

```bash
npm run validate
```

- [ ] **Step 4: Commit**

```bash
git add src/modules/services/server/
git commit -m "feat(services): queries and actions with archive-guard against active future consultas"
```

---

## Task 17: Server actions e queries de fisioterapeuta

**Files:**
- Create: `src/modules/therapists/server/fisioterapeuta-queries.ts`
- Create: `src/modules/therapists/server/fisioterapeuta-actions.ts`

**Interfaces:**
- Produces:
  - `listarFisioterapeutas({ incluirInativos? })`.
  - `buscarFisioterapeutaPorId(id)`.
  - `contarConsultasFuturasDoFisio(id)`.
  - Actions: `criarFisioterapeuta`, `atualizarFisioterapeuta`, `arquivarFisioterapeuta`, `reativarFisioterapeuta`.
  - Guarda idêntica a serviços: arquivar bloqueia se há consultas futuras ativas.

Seguir estrutura das Tasks 15/16. Pontos específicos:

- Ao atualizar `user_id`: verificar uniqueness (constraint do banco já garante, mas tratar `23505`).
- Ao arquivar: contar consultas futuras com `fisioterapeuta_id = this` e `status NOT IN ('cancelada','falta','concluida')` e `inicio_em >= now()`.

- [ ] **Step 1: Criar queries**
- [ ] **Step 2: Criar actions com guarda de arquivamento**
- [ ] **Step 3: Validate**
- [ ] **Step 4: Commit**

```bash
git add src/modules/therapists/server/
git commit -m "feat(therapists): queries and actions with archive-guard"
```

---

## Task 18: Server actions e queries de consulta

**Files:**
- Create: `src/modules/scheduling/server/consulta-queries.ts`
- Create: `src/modules/scheduling/server/consulta-actions.ts`
- Create: `supabase/migrations/<ts>_rpc_consultas.sql` (RPCs para operações multi-passo)

**Interfaces:**
- Produces:
  - Queries: `listarConsultasDoDia(data_iso: string, opcoes?)`, `listarConsultasDoDiaDoFisio(fisio_id, data_iso)`, `buscarConsultaPorId(id)`, `listarHistoricoConsulta(consulta_id)`.
  - Actions: `criarConsulta`, `mudarStatusConsulta`, `remarcarConsulta`, `atribuirFisio`, `editarObservacoes`, `apagarConsulta` (soft via cancelada? ou hard delete? decisão: hard delete bloqueado — recepção cancela).
  - RPC Postgres: `criar_consulta_com_paciente_novo(dados_paciente jsonb, dados_consulta jsonb)` para o fluxo onde paciente é criado junto.

- [ ] **Step 1: Criar `supabase/migrations/<ts>_rpc_consultas.sql`**

```sql
begin;

-- RPC: criar consulta com paciente novo em uma transacao.
-- Checagem de capacidade no corpo garante autorizacao mesmo com RLS mais permissiva.

create or replace function public.criar_consulta_com_paciente_novo(
  p_dados_paciente jsonb,
  p_dados_consulta jsonb
)
returns public.consultas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_paciente_id uuid;
  v_consulta public.consultas;
begin
  if not public.tem_papel('recepcao') then
    raise exception 'sem_permissao';
  end if;

  insert into public.pacientes (
    nome_completo, telefone, email, cpf,
    criado_por, atualizado_por
  ) values (
    p_dados_paciente->>'nome_completo',
    p_dados_paciente->>'telefone',
    nullif(p_dados_paciente->>'email', ''),
    nullif(p_dados_paciente->>'cpf', ''),
    v_usuario, v_usuario
  )
  returning id into v_paciente_id;

  insert into public.consultas (
    paciente_id, servico_id, fisioterapeuta_id,
    inicio_em, fim_em, preco_cobrado, observacoes,
    criado_por, atualizado_por
  ) values (
    v_paciente_id,
    (p_dados_consulta->>'servico_id')::uuid,
    nullif(p_dados_consulta->>'fisioterapeuta_id', '')::uuid,
    (p_dados_consulta->>'inicio_em')::timestamptz,
    (p_dados_consulta->>'fim_em')::timestamptz,
    (p_dados_consulta->>'preco_cobrado')::numeric,
    nullif(p_dados_consulta->>'observacoes', ''),
    v_usuario, v_usuario
  )
  returning * into v_consulta;

  return v_consulta;
end;
$$;

revoke execute on function public.criar_consulta_com_paciente_novo(jsonb, jsonb) from public, anon;
grant  execute on function public.criar_consulta_com_paciente_novo(jsonb, jsonb) to authenticated;

commit;
```

- [ ] **Step 2: Aplicar via MCP** (seguir mesmo fluxo da Task 6)

- [ ] **Step 3: Regenerar tipos TS**

Chamar `mcp__supabase-clinicafisio__generate_typescript_types` e atualizar `src/lib/supabase/database.types.ts`.

- [ ] **Step 4: Criar `src/modules/scheduling/server/consulta-queries.ts`**

```ts
import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Consulta } from "../domain/consulta-types";

type ConsultaExpandida = Consulta & {
  paciente: { id: string; nome_completo: string; telefone: string };
  servico: { id: string; nome: string; duracao_minutos: number; preco: number };
  fisioterapeuta: { id: string; nome_completo: string } | null;
};

function limitesDoDiaBR(data_iso: string): { inicio: string; fim: string } {
  // data_iso = "YYYY-MM-DD" interpretada em America/Sao_Paulo
  const inicio = new Date(`${data_iso}T00:00:00-03:00`).toISOString();
  const fim = new Date(`${data_iso}T23:59:59.999-03:00`).toISOString();
  return { inicio, fim };
}

export async function listarConsultasDoDia(data_iso: string): Promise<ConsultaExpandida[]> {
  const supabase = await createSupabaseServerClient();
  const { inicio, fim } = limitesDoDiaBR(data_iso);
  const { data, error } = await supabase
    .from("consultas")
    .select(`
      *,
      paciente:pacientes!consultas_paciente_id_fkey (id, nome_completo, telefone),
      servico:servicos!consultas_servico_id_fkey (id, nome, duracao_minutos, preco),
      fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo)
    `)
    .gte("inicio_em", inicio)
    .lte("inicio_em", fim)
    .order("inicio_em");
  if (error) throw error;
  return (data ?? []) as unknown as ConsultaExpandida[];
}

export async function buscarConsultaPorId(id: string): Promise<ConsultaExpandida | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .select(`
      *,
      paciente:pacientes!consultas_paciente_id_fkey (id, nome_completo, telefone),
      servico:servicos!consultas_servico_id_fkey (id, nome, duracao_minutos, preco),
      fisioterapeuta:fisioterapeutas!consultas_fisioterapeuta_id_fkey (id, nome_completo)
    `)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as ConsultaExpandida | null;
}

export async function listarHistoricoConsulta(consulta_id: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("historico_mudancas_consulta")
    .select("*")
    .eq("consulta_id", consulta_id)
    .order("alterado_em", { ascending: true });
  if (error) throw error;
  return data ?? [];
}
```

- [ ] **Step 5: Criar `src/modules/scheduling/server/consulta-actions.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gerarRequestId } from "@/lib/correlation-id";
import { verificarEguardarIdempotencia } from "@/lib/idempotency";
import { autorizar, carregarSessaoAtual } from "@/modules/identity/server/carregar-sessao";
import { buscarServicoPorId } from "@/modules/services/server/servico-queries";
import type { ResultadoAcao } from "@/modules/patients/server/erros";

import { calcularFim } from "../domain/conflito";
import {
  consultaSchemaAtribuirFisio,
  consultaSchemaCriar,
  consultaSchemaEditarObservacoes,
  consultaSchemaMudarStatus,
  consultaSchemaRemarcar,
} from "../domain/consulta-schema";
import type { Consulta } from "../domain/consulta-types";
import { podeTransicionar } from "../domain/status-consulta";

function erro<T>(codigo: ResultadoAcao<T> extends { ok: false; codigo: infer C } ? C : never, mensagem: string, requestId: string): ResultadoAcao<T> {
  return { ok: false, codigo: codigo as never, mensagem, requestId };
}

export async function criarConsulta(formData: FormData): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para criar consultas.", requestId);
  }

  const parsed = consultaSchemaCriar.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, codigo: "validacao", mensagem: "Verifique os campos.", requestId,
      detalhes: Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), [i.message]])) };
  }
  const dados = parsed.data;

  const servico = await buscarServicoPorId(dados.servico_id);
  if (!servico) return erro<Consulta>("nao_encontrado", "Serviço não encontrado.", requestId);

  const inicio = new Date(dados.inicio_em);
  const fim = calcularFim(inicio, servico.duracao_minutos);

  const supabase = await createSupabaseServerClient();

  return verificarEguardarIdempotencia(dados.idempotency_key, auth.sessao.usuarioId, async () => {
    const { data, error } = await supabase
      .from("consultas")
      .insert({
        paciente_id: dados.paciente_id,
        servico_id: dados.servico_id,
        fisioterapeuta_id: dados.fisioterapeuta_id ?? null,
        inicio_em: inicio.toISOString(),
        fim_em: fim.toISOString(),
        preco_cobrado: dados.preco_cobrado,
        observacoes: dados.observacoes,
        criado_por: auth.sessao.usuarioId,
        atualizado_por: auth.sessao.usuarioId,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23P01") {
        return erro<Consulta>("conflito_agenda",
          "Este fisioterapeuta já tem outra consulta nesse horário. Escolha outro horário ou outro profissional.", requestId);
      }
      console.error(`[req_id=${requestId}] criarConsulta`, error);
      return erro<Consulta>("erro_interno",
        `Não foi possível criar a consulta. Código: ${requestId}.`, requestId);
    }

    revalidatePath("/app/agenda");
    return { ok: true as const, dados: data };
  });
}

export async function mudarStatusConsulta(formData: FormData): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const sessao = await carregarSessaoAtual();
  if (!sessao) return erro<Consulta>("nao_autenticado", "Sessão expirada.", requestId);

  const parsed = consultaSchemaMudarStatus.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, codigo: "validacao", mensagem: "Verifique os campos.", requestId };
  }
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: atual } = await supabase.from("consultas").select("status, fisioterapeuta_id").eq("id", dados.id).maybeSingle();
  if (!atual) return erro<Consulta>("nao_encontrado", "Consulta não encontrada.", requestId);

  if (!podeTransicionar(atual.status, dados.novo_status)) {
    return erro<Consulta>("estado_invalido",
      `Não é permitido mudar de "${atual.status}" para "${dados.novo_status}".`, requestId);
  }

  const { data, error } = await supabase
    .from("consultas")
    .update({ status: dados.novo_status, atualizado_por: sessao.usuarioId })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23514") {
      return erro<Consulta>("estado_invalido",
        "Para concluir, atribua um fisioterapeuta primeiro.", requestId);
    }
    console.error(`[req_id=${requestId}] mudarStatus`, error);
    return erro<Consulta>("erro_interno",
      `Não foi possível alterar status. Código: ${requestId}.`, requestId);
  }
  if (!data) {
    return erro<Consulta>("conflito_atualizacao",
      "Esta consulta foi alterada por outra pessoa. Recarregue a página.", requestId);
  }

  revalidatePath("/app/agenda");
  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados };
}

export async function remarcarConsulta(formData: FormData): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão para remarcar.", requestId);
  }

  const parsed = consultaSchemaRemarcar.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, codigo: "validacao", mensagem: "Verifique os campos.", requestId };
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: atual } = await supabase.from("consultas").select("status, servico_id").eq("id", dados.id).maybeSingle();
  if (!atual) return erro<Consulta>("nao_encontrado", "Consulta não encontrada.", requestId);
  if (atual.status !== "agendada" && atual.status !== "confirmada") {
    return erro<Consulta>("estado_invalido",
      "Só é possível remarcar consultas agendadas ou confirmadas.", requestId);
  }

  const servico = await buscarServicoPorId(atual.servico_id);
  if (!servico) return erro<Consulta>("nao_encontrado", "Serviço da consulta não encontrado.", requestId);

  const inicio = new Date(dados.inicio_em);
  const fim = calcularFim(inicio, servico.duracao_minutos);

  const { data, error } = await supabase
    .from("consultas")
    .update({ inicio_em: inicio.toISOString(), fim_em: fim.toISOString(), atualizado_por: auth.sessao.usuarioId })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23P01") {
      return erro<Consulta>("conflito_agenda",
        "O fisioterapeuta já tem outra consulta no novo horário.", requestId);
    }
    console.error(`[req_id=${requestId}] remarcar`, error);
    return erro<Consulta>("erro_interno",
      `Não foi possível remarcar. Código: ${requestId}.`, requestId);
  }
  if (!data) {
    return erro<Consulta>("conflito_atualizacao",
      "Esta consulta foi alterada por outra pessoa.", requestId);
  }

  revalidatePath("/app/agenda");
  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados };
}

export async function atribuirFisio(formData: FormData): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const auth = await autorizar("consultas.gerenciar");
  if (!auth.ok) {
    return erro<Consulta>(auth.motivo === "sem_sessao" ? "nao_autenticado" : "sem_permissao",
      "Você não tem permissão.", requestId);
  }

  const parsed = consultaSchemaAtribuirFisio.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, codigo: "validacao", mensagem: "Verifique os campos.", requestId };
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .update({ fisioterapeuta_id: dados.fisioterapeuta_id, atualizado_por: auth.sessao.usuarioId })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .not("status", "eq", "concluida")
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23P01") {
      return erro<Consulta>("conflito_agenda", "Este fisioterapeuta já tem outra consulta nesse horário.", requestId);
    }
    console.error(`[req_id=${requestId}] atribuir`, error);
    return erro<Consulta>("erro_interno", `Erro ao atribuir. Código: ${requestId}.`, requestId);
  }
  if (!data) {
    return erro<Consulta>("conflito_atualizacao",
      "Esta consulta foi alterada por outra pessoa ou está concluída. Recarregue a página.", requestId);
  }

  revalidatePath("/app/agenda");
  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados };
}

export async function editarObservacoes(formData: FormData): Promise<ResultadoAcao<Consulta>> {
  const requestId = gerarRequestId();
  const sessao = await carregarSessaoAtual();
  if (!sessao) return erro<Consulta>("nao_autenticado", "Sessão expirada.", requestId);

  const parsed = consultaSchemaEditarObservacoes.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, codigo: "validacao", mensagem: "Verifique os campos.", requestId };
  const dados = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consultas")
    .update({ observacoes: dados.observacoes, atualizado_por: sessao.usuarioId })
    .eq("id", dados.id)
    .eq("atualizado_em", dados.atualizado_em)
    .select()
    .maybeSingle();

  if (error || !data) {
    return erro<Consulta>("conflito_atualizacao", "Operação não concluída. Recarregue a página.", requestId);
  }

  revalidatePath(`/app/agenda/${dados.id}`);
  return { ok: true, dados };
}
```

- [ ] **Step 6: Validate**

```bash
npm run validate
```

- [ ] **Step 7: Commit**

```bash
git add src/modules/scheduling/server/ supabase/migrations/
git commit -m "feat(scheduling): consulta queries, actions and RPC for multi-step creation"
```

---

## Task 19: Shell visual — Sidebar + Topbar + MobileNav

**Files:**
- Create: `src/components/shell/sidebar.tsx`
- Create: `src/components/shell/topbar.tsx`
- Create: `src/components/shell/mobile-nav.tsx`
- Create: `src/components/shell/logo-mark.tsx`
- Create: `src/components/shell/user-area.tsx`

**Interfaces:**
- Produces:
  - `<Sidebar sessao={...} secaoAtiva={...} />`
  - `<Topbar titulo={...} descricao={...} acoes?={...}>`
  - `<MobileNav sessao={...} />`

- [ ] **Step 1: Criar `src/components/shell/logo-mark.tsx`**

```tsx
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={
        "grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary text-xs font-black text-primary-foreground " +
        (className ?? "")
      }
      aria-hidden="true"
    >
      AF
    </span>
  );
}
```

- [ ] **Step 2: Criar `src/components/shell/sidebar.tsx`**

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LogOut, Stethoscope, Users, Wrench } from "lucide-react";

import { cn } from "@/lib/utils";
import type { SessaoAutenticada } from "@/modules/identity/server/contexto-autenticacao";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { sair } from "@/app/app/actions";

import { LogoMark } from "./logo-mark";

type ItemNav = {
  label: string;
  href: string;
  icon: typeof CalendarDays;
  visivelPara: (sessao: SessaoAutenticada) => boolean;
};

const ITENS: ItemNav[] = [
  {
    label: "Agenda",
    href: "/app/agenda",
    icon: CalendarDays,
    visivelPara: (s) => s.capacidades.has("consultas.ler.todas") || s.capacidades.has("consultas.ler.proprias"),
  },
  {
    label: "Pacientes",
    href: "/app/pacientes",
    icon: Users,
    visivelPara: (s) => s.capacidades.has("pacientes.ler"),
  },
  {
    label: "Serviços",
    href: "/app/servicos",
    icon: Wrench,
    visivelPara: (s) => s.capacidades.has("servicos.ler"),
  },
  {
    label: "Fisioterapeutas",
    href: "/app/fisioterapeutas",
    icon: Stethoscope,
    visivelPara: (s) => s.capacidades.has("fisioterapeutas.ler"),
  },
];

export function Sidebar({ sessao }: { sessao: SessaoAutenticada }) {
  const pathname = usePathname();
  const itensVisiveis = ITENS.filter((item) => item.visivelPara(sessao));

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-white/5 bg-[#0a1f1a] text-white lg:flex">
      <div className="flex h-[72px] items-center gap-3 border-b border-white/5 px-5">
        <LogoMark />
        <span className="text-lg font-semibold tracking-tight">AF Fisio</span>
      </div>

      <TooltipProvider>
        <nav aria-label="Navegação principal" className="flex-1 space-y-1 p-3">
          {itensVisiveis.map((item) => {
            const ativo = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>
                  <Link
                    href={item.href}
                    className={cn(
                      "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
                      ativo
                        ? "bg-primary/15 text-primary-foreground"
                        : "text-white/60 hover:bg-white/8 hover:text-white",
                    )}
                    aria-current={ativo ? "page" : undefined}
                  >
                    <Icon className="size-[18px]" />
                    {item.label}
                  </Link>
                </TooltipTrigger>
              </Tooltip>
            );
          })}
        </nav>
      </TooltipProvider>

      <div className="border-t border-white/5 p-3">
        <div className="mb-2 rounded-xl border border-white/5 bg-white/[0.04] p-2.5 text-xs">
          <strong className="block truncate text-white">{sessao.email}</strong>
          <small className="block truncate text-white/50">
            {sessao.papeis.map((p) => rotuloPapel(p)).join(" · ")}
          </small>
        </div>
        <form action={sair}>
          <button
            type="submit"
            className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-white/60 hover:bg-white/8 hover:text-white"
          >
            <LogOut className="size-4" />
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}

function rotuloPapel(p: string): string {
  const mapa: Record<string, string> = {
    recepcao: "Recepção",
    fisioterapeuta: "Fisioterapeuta",
    gestor: "Gestor",
    admin_tecnico: "Admin técnico",
  };
  return mapa[p] ?? p;
}
```

- [ ] **Step 3: Criar `src/components/shell/mobile-nav.tsx`** (análogo usando `Sheet`)

- [ ] **Step 4: Criar `src/components/shell/topbar.tsx`**

```tsx
export function Topbar({
  titulo,
  descricao,
  acoes,
}: {
  titulo: string;
  descricao?: string;
  acoes?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-xl">
      <div className="flex min-h-[72px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">{titulo}</h1>
          {descricao ? <p className="hidden text-sm text-muted-foreground sm:block">{descricao}</p> : null}
        </div>
        {acoes ? <div className="flex items-center gap-2">{acoes}</div> : null}
      </div>
    </header>
  );
}
```

- [ ] **Step 5: Validate**
- [ ] **Step 6: Commit**

```bash
git add src/components/shell/
git commit -m "feat(shell): sidebar, topbar and mobile nav components"
```

---

## Task 20: Integrar shell no `/app/layout.tsx` + migrar dashboard

**Files:**
- Modify: `src/app/app/layout.tsx`
- Modify: `src/app/app/page.tsx`
- Modify: `src/app/layout.tsx` (adicionar `<Toaster />` global do sonner)

**Interfaces:**
- Consumes: Sidebar, MobileNav, Topbar.
- Produces: shell completo da aplicação funcional.

- [ ] **Step 1: Reescrever `src/app/app/layout.tsx` usando shell**
- [ ] **Step 2: Reescrever `src/app/app/page.tsx` como dashboard com Topbar + cards**
- [ ] **Step 3: Adicionar `<Toaster richColors position="bottom-center" />` em `src/app/layout.tsx`**
- [ ] **Step 4: Validate + smoke manual (navegação funciona, logout funciona)**
- [ ] **Step 5: Commit**

```bash
git add src/app/
git commit -m "feat(app): integrate full shell with sidebar and dashboard"
```

---

## Task 21: Página de lista de pacientes com busca

**Files:**
- Create: `src/app/app/pacientes/page.tsx`
- Create: `src/app/app/pacientes/lista-pacientes.tsx` (client component para busca interativa)

**Interfaces:**
- Produces: `/app/pacientes` com Topbar, botão "Novo paciente", input de busca, lista.

- [ ] **Step 1: Criar `src/app/app/pacientes/page.tsx`** (server component)
- [ ] **Step 2: Criar `lista-pacientes.tsx`** com input que atualiza via `router.replace("?busca=...")`
- [ ] **Step 3: Smoke manual (lista aparece, busca filtra)**
- [ ] **Step 4: Commit**

---

## Task 22: Formulário de novo/editar paciente

**Files:**
- Create: `src/app/app/pacientes/novo/page.tsx`
- Create: `src/app/app/pacientes/[id]/editar/page.tsx`
- Create: `src/app/app/pacientes/formulario-paciente.tsx` (client component reutilizável)

**Interfaces:**
- Produces: formulário shadcn + react-hook-form + zodResolver com todos os campos; erro inline por campo; toast de sucesso; toast de erro com código de correlação.

- [ ] **Step 1: Criar `formulario-paciente.tsx`** usando `<Form>` do shadcn + `useForm` + zodResolver
- [ ] **Step 2: `novo/page.tsx`** monta formulário em modo "criar" com `idempotency_key` gerado via `crypto.randomUUID()` em hidden field
- [ ] **Step 3: `[id]/editar/page.tsx`** carrega paciente, monta formulário em modo "editar" com `atualizado_em` em hidden field
- [ ] **Step 4: Lidar com `ResultadoAcao`** em ambos: toast de erro com `requestId`, toast de sucesso + redirect
- [ ] **Step 5: Smoke manual (criar, editar com conflito simulado via duas abas)**
- [ ] **Step 6: Commit**

---

## Task 23: Página de detalhe do paciente

**Files:**
- Create: `src/app/app/pacientes/[id]/page.tsx`
- Create: `src/app/app/pacientes/[id]/dialog-arquivar.tsx`

**Interfaces:**
- Produces: detalhe com dados + ações (editar, arquivar/reativar) + lista de consultas do paciente (vazia por enquanto; se já houver `listarConsultasDoPaciente` crie uma função básica).

- [ ] **Step 1: Página de detalhe**
- [ ] **Step 2: Dialog de arquivar com confirmação explícita**
- [ ] **Step 3: Smoke manual**
- [ ] **Step 4: Commit**

---

## Task 24: CRUD completo de serviços

**Files:**
- Create: `src/app/app/servicos/page.tsx`
- Create: `src/app/app/servicos/novo/page.tsx`
- Create: `src/app/app/servicos/[id]/page.tsx`
- Create: `src/app/app/servicos/[id]/editar/page.tsx`
- Create: `src/app/app/servicos/formulario-servico.tsx`
- Create: `src/app/app/servicos/[id]/dialog-arquivar.tsx`

**Interfaces:**
- Produces: lista + criar/editar/arquivar/reativar serviço, com guarda contra arquivamento de serviço com consultas futuras.

- [ ] **Step 1-5: análogos à Task 21–23 mas para serviços; incluir validação de duração e preço formatados**
- [ ] **Step 6: Commit**

---

## Task 25: CRUD completo de fisioterapeutas

**Files:**
- Create: `src/app/app/fisioterapeutas/page.tsx`
- Create: `src/app/app/fisioterapeutas/novo/page.tsx`
- Create: `src/app/app/fisioterapeutas/[id]/page.tsx`
- Create: `src/app/app/fisioterapeutas/[id]/editar/page.tsx`
- Create: `src/app/app/fisioterapeutas/formulario-fisioterapeuta.tsx`

**Interfaces:**
- Produces: lista + criar/editar/arquivar/reativar, com guarda contra arquivamento de fisio com consultas futuras.
- Campo `user_id` como select opcional "sem login" ou autocomplete simples de email (fica pra TASK 003 refinar; aqui campo de texto UUID aceito).

- [ ] **Step 1-5: análogos**
- [ ] **Step 6: Commit**

---

## Task 26: Agenda do dia — lista cronológica

**Files:**
- Create: `src/app/app/agenda/page.tsx`
- Create: `src/app/app/agenda/navegacao-dia.tsx` (client component)
- Create: `src/app/app/agenda/item-consulta.tsx`

**Interfaces:**
- Produces: `/app/agenda?data=YYYY-MM-DD` com Topbar (data atual + nav), botão "Nova consulta", lista de consultas do dia. Para fisioterapeuta logado, usa `listarConsultasDoDiaDoFisio`.

- [ ] **Step 1: Criar `navegacao-dia.tsx`** com botões `←`, `Hoje`, `→` + date picker
- [ ] **Step 2: Criar `item-consulta.tsx`** mostrando hora, paciente, serviço, fisio (ou badge "sem fisio"), badge de status com cores
- [ ] **Step 3: Criar `page.tsx`** server component que decide qual query usar baseado no papel
- [ ] **Step 4: Alert amarelo "N consultas sem fisio atribuído" quando aplicável**
- [ ] **Step 5: Empty state didático quando dia vazio**
- [ ] **Step 6: Smoke manual**
- [ ] **Step 7: Commit**

---

## Task 27: Nova consulta — formulário com autocomplete

**Files:**
- Create: `src/app/app/agenda/nova/page.tsx`
- Create: `src/app/app/agenda/nova/formulario-nova-consulta.tsx`
- Create: `src/components/pacientes/autocomplete-paciente.tsx`

**Interfaces:**
- Produces: formulário com autocomplete de paciente (consulta `/api/pacientes/busca`), select de serviço, date-time picker, select opcional de fisio, preço pré-preenchido do serviço mas editável.
- Botão "Cadastrar novo paciente" dentro do autocomplete abre dialog modal com form mínimo (nome + telefone) — reaproveita Server Action; depois seleciona o paciente recém-criado automaticamente.

- [ ] **Step 1: Criar `autocomplete-paciente.tsx`** usando `Popover` + input com debounce 250ms
- [ ] **Step 2: Criar formulário completo**
- [ ] **Step 3: Modal de cadastro rápido de paciente**
- [ ] **Step 4: Smoke manual (fluxo completo CF-01)**
- [ ] **Step 5: Commit**

---

## Task 28: Detalhe da consulta + dialogs de ação

**Files:**
- Create: `src/app/app/agenda/[id]/page.tsx`
- Create: `src/app/app/agenda/[id]/dialog-mudar-status.tsx`
- Create: `src/app/app/agenda/[id]/dialog-remarcar.tsx`
- Create: `src/app/app/agenda/[id]/dialog-atribuir-fisio.tsx`
- Create: `src/app/app/agenda/[id]/dialog-reverter-status.tsx`
- Create: `src/app/app/agenda/[id]/historico-consulta.tsx`

**Interfaces:**
- Produces: página com todos os dados da consulta, botões para cada ação disponível conforme status atual, histórico cronológico no final.

- [ ] **Step 1: Page.tsx com todos os dados**
- [ ] **Step 2: Dialog mudar status (confirmar, concluir, cancelar, falta)**
- [ ] **Step 3: Dialog remarcar com date-time picker**
- [ ] **Step 4: Dialog atribuir/trocar fisio com select**
- [ ] **Step 5: Dialog reverter com warning + motivo opcional**
- [ ] **Step 6: Component historico-consulta** renderiza timeline das mudanças
- [ ] **Step 7: Smoke manual (todos os status e reversões)**
- [ ] **Step 8: Commit**

---

## Task 29: API `/api/pacientes/busca`

**Files:**
- Create: `src/app/api/pacientes/busca/route.ts`

**Interfaces:**
- Produces: `GET /api/pacientes/busca?q=<string>` → `{ pacientes: Paciente[] }` (401/403 conforme capacidade).

- [ ] **Step 1: Criar `route.ts`**

```ts
import { NextResponse } from "next/server";

import { autorizar } from "@/modules/identity/server/carregar-sessao";
import { buscarPacientesParaAutocomplete } from "@/modules/patients/server/paciente-queries";

export async function GET(request: Request) {
  const resultado = await autorizar("pacientes.ler");
  if (!resultado.ok) {
    const status = resultado.motivo === "sem_sessao" ? 401 : 403;
    return NextResponse.json({ erro: resultado.motivo }, { status });
  }

  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  const pacientes = await buscarPacientesParaAutocomplete(q, 20);

  return NextResponse.json({ pacientes });
}
```

- [ ] **Step 2: Smoke manual (`curl` com cookie da sessão)**
- [ ] **Step 3: Validate + commit**

---

## Task 30: Setup Playwright + primeiro E2E (smoke login)

**Files:**
- Create: `playwright.config.ts`
- Create: `tests/e2e/support/auth.ts`
- Create: `tests/e2e/01-login.spec.ts`
- Modify: `package.json` (adicionar `test:e2e`)

**Interfaces:**
- Produces: Playwright configurado + helpers de login + 1 teste que confirma login + chegada em `/app`.

- [ ] **Step 1: Instalar Playwright**

```bash
npm install -D @playwright/test
npx playwright install chromium
```

- [ ] **Step 2: Criar `playwright.config.ts`**

```ts
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001",
    trace: "on-first-retry",
  },
});
```

- [ ] **Step 3: Criar helper de login em `tests/e2e/support/auth.ts`** (lê credenciais de env `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`)

- [ ] **Step 4: Criar `01-login.spec.ts`**

```ts
import { expect, test } from "@playwright/test";
import { loginComo } from "./support/auth";

test("recepção faz login e chega no /app", async ({ page }) => {
  await loginComo(page, "admin");
  await expect(page).toHaveURL(/\/app/);
  await expect(page.getByRole("heading", { name: /bem-vindo/i })).toBeVisible();
});
```

- [ ] **Step 5: Documentar vars necessárias em `.env.example`**
- [ ] **Step 6: Adicionar `test:e2e` em `package.json`**
- [ ] **Step 7: Rodar `npm run test:e2e` manualmente para verificar**
- [ ] **Step 8: Commit**

---

## Task 31: E2E CF-01 — fluxo completo da recepção

**Files:**
- Create: `tests/e2e/02-cf01-consulta-avulsa.spec.ts`

- [ ] **Step 1: Escrever teste que cria paciente, serviço, fisio, consulta, confirma, conclui**
- [ ] **Step 2: Garantir cleanup (deletar entidades criadas via API ou no afterEach)**
- [ ] **Step 3: Rodar + ajustar**
- [ ] **Step 4: Commit**

---

## Task 32: E2E CF-04 — falta/cancelamento/remarcação

**Files:**
- Create: `tests/e2e/03-cf04-nao-conclusao.spec.ts`

- [ ] **Step 1: Teste cancela, marca falta, remarca; nenhum deles consome pacote (não há pacote nesta TASK; teste só verifica status e histórico)**
- [ ] **Step 2: Commit**

---

## Task 33: E2E conflito de agenda bloqueado

**Files:**
- Create: `tests/e2e/04-conflito-agenda.spec.ts`

- [ ] **Step 1: Cria duas consultas sobrepostas para o mesmo fisio; segunda retorna erro visível**
- [ ] **Step 2: Commit**

---

## Task 34: E2E fisio vê só suas consultas

**Files:**
- Create: `tests/e2e/05-isolamento-fisio.spec.ts`

- [ ] **Step 1: Logar como recepção, criar consulta para fisio X e para fisio Y**
- [ ] **Step 2: Logar como fisio X; verificar que vê só a sua; tentar acessar URL direta da consulta do fisio Y recebe 403**
- [ ] **Step 3: Commit**

---

## Task 35: Atualizar documentação permanente

**Files:**
- Modify: `docs/domain-rules.md`
- Modify: `docs/security/permissions-matrix.md`
- Modify: `docs/data-model.md`
- Modify: `docs/architecture/overview.md`

**Interfaces:**
- Produces: documentação sincronizada com o estado real do sistema.

- [ ] **Step 1: `docs/domain-rules.md`** — substituir linha de status por: "Status operacionais: agendada, confirmada, concluída, cancelada, falta. Remarcar é mudança de data registrada no histórico, não um status."
- [ ] **Step 2: `docs/security/permissions-matrix.md`** — adicionar as novas capacidades à matriz
- [ ] **Step 3: `docs/data-model.md`** — expandir entidades `Patient`, `Service`, `Therapist`, `Appointment` com os campos reais e invariantes
- [ ] **Step 4: `docs/architecture/overview.md`** — mencionar módulos `patients`, `services`, `therapists`, `scheduling` como ativos
- [ ] **Step 5: Validate (confirmar check:agent-docs ok)**
- [ ] **Step 6: Commit**

---

## Task 36: Spec permanente da feature + STATE da task + fechar TASK 001

**Files:**
- Create: `docs/features/agenda-minima.md`
- Create: `tasks/active/002-agenda-minima.md`
- Move: `tasks/active/001-project-foundation.md` → `tasks/done/001-project-foundation.md`

**Interfaces:**
- Produces: artefatos de encerramento.

- [ ] **Step 1: Criar `docs/features/agenda-minima.md`** com resumo pós-build: o que foi entregue, limitações conhecidas, próximos passos (TASKs 003/004/005)
- [ ] **Step 2: Criar `tasks/active/002-agenda-minima.md`** com STATE preenchido, DoD marcada, evidências
- [ ] **Step 3: `git mv tasks/active/001-project-foundation.md tasks/done/`**
- [ ] **Step 4: Rodar `npm run validate` final**
- [ ] **Step 5: Commit final**

```bash
git add docs/features/agenda-minima.md tasks/
git commit -m "docs: close TASK 001; register TASK 002 completion with evidence"
```

---

## Final checklist

Após todos os commits acima:

- [ ] `npm run validate` passa.
- [ ] Advisors Supabase re-executados; nenhum WARN novo não documentado.
- [ ] Todos critérios de aceite da Seção 10.2 da spec marcados.
- [ ] Spec `docs/superpowers/specs/2026-10-06-agenda-minima-design.md` consistente com o resultado.
- [ ] Plan `docs/superpowers/plans/2026-10-06-agenda-minima.md` com todos checkboxes marcados.
- [ ] `tasks/active/002-agenda-minima.md` existe e tem STATE completo.
- [ ] `tasks/done/001-project-foundation.md` existe.

TASK 002 encerrada.
