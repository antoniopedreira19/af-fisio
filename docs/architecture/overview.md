# Arquitetura inicial

## Direção

Começar como monólito modular full-stack com banco relacional PostgreSQL.

O objetivo é reduzir fronteiras acidentais, manter tipos e regras consistentes e permitir transações atômicas para agenda, pagamentos, consumo de sessões e repasses.

## Camadas

```text
Interface
  ↓
Casos de uso / aplicação
  ↓
Domínio e políticas
  ↓
Persistência e serviços externos
  ↓
PostgreSQL
```

## Regras arquiteturais

- Componentes de interface não calculam valores oficiais.
- Autorização é validada no servidor em cada operação protegida.
- Regras financeiras vivem em funções determinísticas testáveis.
- Operações com múltiplas escritas relacionadas usam transação.
- Estados derivados não devem possuir múltiplas fontes de verdade.
- Eventos auditáveis registram ator, ação, entidade, instante e metadados seguros.
- Datas de agenda usam fuso da clínica; instantes persistidos usam representação não ambígua.
- Valores monetários usam unidade inteira mínima, nunca ponto flutuante binário.
- Contratos e regras financeiras possuem vigência e snapshot suficiente para reprodução histórica.

## Módulos iniciais

- identity: usuários, papéis e permissões;
- patients: pacientes e responsáveis;
- therapists: profissionais, habilitações e contratos;
- scheduling: disponibilidade, turnos, escala e conflitos;
- appointments: ciclo da consulta;
- packages: contratação, saldo e consumo de sessões;
- billing: cobranças, pagamentos e alocações;
- clinical: prontuário e evoluções;
- payouts: cálculo, ajustes e fechamento mensal;
- fiscal: controle de notas e relatório de reembolso;
- audit: trilha de ações críticas.

## Integração front-end/back-end

- Contratos tipados e validados na fronteira do servidor.
- Erros de domínio possuem códigos estáveis e mensagens adequadas à interface.
- Mutações retornam o estado canônico persistido.
- Atualizações otimistas somente em ações reversíveis e seguras.
- Testes de integração cobrem banco e políticas, não apenas mocks.

## Performance

- Medir os fluxos críticos antes de otimizar.
- Consultas devem selecionar somente os campos necessários.
- Agenda, pagamentos e repasses terão índices guiados pelos padrões reais de busca.
- Listagens potencialmente grandes serão paginadas.
- Evitar cascatas de requests e awaits sequenciais independentes.
- A interface deve preservar contexto ao navegar entre agenda e detalhes.

## Stack inicial

A decisão foi registrada em `docs/decisions/0002-technical-stack.md`: Next.js e TypeScript no monólito modular, com PostgreSQL, autenticação e armazenamento privado fornecidos pelo Supabase. Observabilidade e detalhes de hospedagem serão decididos antes da primeira publicação.
