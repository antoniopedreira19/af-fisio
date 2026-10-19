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

- identity: usuários, papéis e permissões — **implementado (TASK 001)**.
- patients: pacientes e responsáveis — **implementado (TASK 002)**.
- therapists: profissionais, habilitações e contratos — **implementado (TASK 002, sem contratos)**.
- services: tipos de atendimento oferecidos — **implementado (TASK 002)**.
- scheduling: consultas, status, conflito, remarcar, atribuir, modalidade de repasse por consulta — **implementado (TASK 002 + TASK 003)**.
- schedule: turnos fixos (manhã/tarde/noite), escala semanal, cópia de semana, filtro de disponibilidade — **implementado (TASK 003)**.
- packages: pacotes de sessão (bulk schedule) — **implementado (TASK 004)**.
- billing: cobranças, pagamentos, alocações e estornos — **implementado (TASK 005)**.
- clinical: prontuário por paciente + evolução por consulta concluída — **implementado (TASK 006)**.
- payouts: cálculo, ajustes e fechamento mensal — **implementado (TASK 007)**.
- fiscal: controle de notas e relatório de reembolso — pendente (TASK 008).
- audit: trilha de ações críticas — **implementado parcialmente** (`eventos_auditoria_acesso` + `historico_mudancas_consulta`).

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
