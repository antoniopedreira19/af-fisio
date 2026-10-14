# ADR-0010 — Gestor = papel de sócio com acesso total

## Status

Aceita em 2026-10-09.

## Contexto

Clínicas pequenas têm sócios que exercem dois papéis simultaneamente:
- Administrativo completo (vê agenda, cria consultas, registra pagamentos, gera pacotes).
- Clínico (atende como fisioterapeuta e consulta prontuários).

Até esta decisão, o papel `gestor` existia como "leitor administrativo read-only" — nunca exercido na prática na nossa clínica. O responsável decidiu repropósito do papel.

## Decisão

`gestor` passa a significar "sócio da clínica = acesso total":

- **Operacional**: todas as capacidades de `recepcao` (gerenciar pacientes, serviços, fisioterapeutas, consultas, turnos, cobranças, pagamentos, pacotes, estornos).
- **Clínico**: leitura irrestrita de prontuários de qualquer paciente (capacidade `prontuarios.ler.todos` a ser criada em TASK 006).
- **Fisioterapeuta operacional**: quando o sócio também atende, basta registro adicional em `fisioterapeutas` com `user_id` apontando pra ele. O papel `gestor` dá o nível administrativo; o cadastro em `fisioterapeutas` dá a identidade clínica.

Rótulo visível na UI continua "Gestor" (código interno = `gestor`).

## Alternativas descartadas

- **Acumular `recepcao` + `fisioterapeuta`**: funcional mas mental model confuso ("sou duas coisas") e exige 2 checkboxes na UI de gestão de usuários.
- **Criar papel novo `socio`**: duplica mapa de capacidades; `gestor` ficaria órfão (ninguém usa).

## Consequências

- Capacidade nova `prontuarios.ler.todos` concedida a `gestor` + `admin_tecnico` (quando TASK 006 existir).
- Policies RLS de mutação em todas as tabelas operacionais ganham `gestor` ao lado de `recepcao` e `admin_tecnico`.
- Regra "secretária não recebe acesso clínico" continua intacta — só `gestor` e `admin_tecnico` passam a ter.
- LGPD: acesso irrestrito a prontuário por `gestor` é escolha explícita do responsável (dono da clínica); auditoria em todas as leituras clínicas mitiga risco.
- `recepcao` continua sem acesso clínico. `fisioterapeuta` continua com `R*` (vínculo legítimo).
- Fica suportado o cenário "sócio que não atende" (só `gestor`, sem registro em `fisioterapeutas`).
