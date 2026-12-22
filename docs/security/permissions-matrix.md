# Matriz de permissões do MVP

Esta matriz é a fonte única de verdade das capacidades concedidas a cada papel do MVP. A autorização é **deny-by-default**: nenhuma capacidade é concedida fora desta matriz. A decisão autoritativa ocorre sempre no servidor; a interface pode esconder elementos, mas não pode conceder acesso.

## Papéis do MVP

| Código | Nome exibido | Descrição operacional |
| --- | --- | --- |
| `recepcao` | Recepção | Secretária. Administra pacientes, agenda, escala, cobranças e pagamentos. Não possui acesso clínico irrestrito. |
| `fisioterapeuta` | Fisioterapeuta | Visualiza sua agenda, atende consultas e registra evoluções apenas em prontuários autorizados. |
| `gestor` | Gestor | **Sócio/dono da clínica (ADR-0010).** Acesso total operacional (equivalente a recepção) + leitura clínica irrestrita de todos os prontuários. Quando o sócio também atende, adiciona-se registro em `fisioterapeutas` com `user_id`. |
| `admin_tecnico` | Administrador técnico | Gerencia usuários, papéis e configurações sensíveis. Também possui acesso operacional total (TASK 002) e clínico irrestrito. |

Os códigos acima são as chaves canônicas usadas em banco, código, logs e políticas RLS. Nomes de tabelas e colunas seguem o mesmo padrão: PT-BR, snake_case, sem acentos nem cedilha, para evitar quoting em toda query.

Um usuário pode acumular papéis. As capacidades resultantes são a **união** dos papéis atribuídos; nunca a interseção.

## Convenções

- `C`: pode criar.
- `R`: pode ler.
- `U`: pode atualizar.
- `D`: pode excluir ou arquivar com rastreabilidade.
- `A`: pode executar ação específica (fechar, estornar, atribuir, etc.).
- `—`: negado.
- `R*`: leitura restrita a vínculo legítimo (ex.: prontuário autorizado).
- `?`: decisão material pendente — ver seção "Decisões pendentes".

Toda capacidade exige autenticação válida com sessão verificada no servidor. Ações marcadas `A` requerem auditoria explícita.

## Capacidades técnicas implementadas (TASK 002)

As capacidades abaixo foram adicionadas ao mapa em código (`src/modules/identity/domain/capacidades.ts`) e às policies RLS do banco:

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| `pacientes.gerenciar` | ✅ | — | ✅ | ✅ |
| `pacientes.ler` | ✅ | ✅ | ✅ | ✅ |
| `servicos.gerenciar` | ✅ | — | ✅ | ✅ |
| `servicos.ler` | ✅ | ✅ | ✅ | ✅ |
| `fisioterapeutas.gerenciar` | ✅ | — | ✅ | ✅ |
| `fisioterapeutas.ler` | ✅ | ✅ | ✅ | ✅ |
| `consultas.gerenciar` | ✅ | — | ✅ | ✅ |
| `consultas.ler.todas` | ✅ | — | ✅ | ✅ |
| `consultas.ler.proprias` | — | ✅ | — | — |
| `consultas.atualizar.status.proprias` | — | ✅ | — | — |
| `turnos.gerenciar` (TASK 003) | ✅ | — | ✅ | ✅ |
| `turnos.ler.todos` (TASK 003) | ✅ | — | ✅ | ✅ |
| `turnos.ler.proprios` (TASK 003) | — | ✅ | — | — |
| `cobrancas.ler` (TASK 005) | ✅ | — | ✅ | ✅ |
| `cobrancas.gerenciar` (TASK 005) | ✅ | — | ✅ | ✅ |
| `pagamentos.ler` (TASK 005) | ✅ | — | ✅ | ✅ |
| `pagamentos.gerenciar` (TASK 005) | ✅ | — | ✅ | ✅ |
| `pagamentos.estornar` (TASK 005) | ✅ | — | ✅ | ✅ |
| `pacotes.gerenciar` (TASK 004) | ✅ | — | ✅ | ✅ |
| `prontuarios.ler.vinculados` (TASK 006) | — | ✅ | — | — |
| `prontuarios.ler.todos` (TASK 006) | — | — | ✅ | ✅ |
| `prontuarios.editar.vinculados` (TASK 006) | — | ✅ | — | — |
| `prontuarios.editar.todos` (TASK 006) | — | — | ✅ | ✅ |
| `evolucoes.gerenciar.proprias` (TASK 006) | — | ✅ | — | — |
| `evolucoes.gerenciar.todas` (TASK 006) | — | — | ✅ | ✅ |
| `repasses.ler.proprios` (TASK 007) | — | ✅ | — | — |
| `repasses.ler.todos` (TASK 007) | — | — | ✅ | ✅ |
| `repasses.calcular` (TASK 007) | — | — | ✅ | ✅ |
| `repasses.fechar` (TASK 007) | — | — | ✅ | ✅ |
| `repasses.ajustar` (TASK 007) | — | — | ✅ | ✅ |
| `configuracoes_repasse.gerenciar` (TASK 007) | — | — | ✅ | ✅ |
| `prontuarios.exportar.vinculados` (Export PDF) | — | ✅ | — | — |
| `prontuarios.exportar.todos` (Export PDF) | — | — | ✅ | ✅ |
| `clinica.configurar` (Export PDF) | — | — | ✅ | ✅ |

**Nota de design**:
- A decisão original (TASK 002 inicial) restringia `admin_tecnico` a dados não-operacionais seguindo least-privilege. Em `2026-10-06` o responsável decidiu dar acesso total ao admin para operar o sistema sem precisar de usuário secundário. Trade-off: perda de minimização de dados; mitigação: `admin_tecnico` continua auditado em toda ação.
- Em `2026-10-09` (ADR-0010) o papel `gestor` foi repropósito de "leitor administrativo" para "sócio da clínica com acesso total" — operação completa + leitura clínica irrestrita de prontuários. Trade-off: concentra acesso num só papel; mitigação: continua auditado; recepção segue sem acesso clínico.

## Matriz

### Identidade e configuração

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Usuários (listar) | — | — | R | R |
| Usuários (criar, atualizar, desativar) | — | — | — | C U D |
| Atribuir papéis | — | — | — | A |
| Configurações sensíveis do sistema | — | — | — | C R U |
| Dados do próprio perfil | R U | R U | R U | R U |

### Cadastros clínicos e operacionais

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Pacientes | C R U D | R* | C R U D | C R U D |
| Fisioterapeutas (dados cadastrais) | C R U | R (próprio) U (próprio limitado) | C R U | C R U |
| Serviços e preços | C R U D | R | C R U D | C R U D |
| Contratos de remuneração | R | R (próprio) | R | — |
| Contratos de remuneração (criar/alterar) | — | — | A ? | — |

### Escala e agenda

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Escala diária e turnos | C R U D | R (própria) | C R U D | C R U D |
| Confirmação de presença de turno | A | A (própria) | A | A |
| Agenda — consultas | C R U D | R (próprias) U (próprias — status operacional) | C R U D | C R U D |
| Atribuir fisioterapeuta a consulta | A | — | A | A |
| Transição de status (confirmar, iniciar, concluir, cancelar, falta, remarcar) | A | A (próprias) | A | A |

### Pacotes

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Pacotes (contratar, consultar saldo, encerrar) | C R U | R* (relativos às próprias consultas) | C R U | C R U |
| Alocação de sessão a consulta | A (derivado de conclusão) | — | A | A |

### Financeiro

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Cobranças | C R U | — | C R U | C R U |
| Pagamentos (registrar, estornar) | C R A | — | C R A | C R A |
| Alocação de pagamento | A | — | A | A |
| Repasses (itens elegíveis) | R | R (próprios) | R | — |
| Fechamento mensal de repasses | — | R (próprio) | A | — |
| Ajustes de repasse pós-fechamento | — | — | A | — |

### Clínico

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Prontuário — leitura | — | R* (autorizados) | R (todos — ADR-0010) | R (todos) |
| Prontuário — exportar PDF | — | A* (autorizados) | A (todos) | A (todos) |
| Configuração da clínica (identidade visual, CNPJ, responsável técnico) | — | — | C R U | C R U |
| Evoluções — criar | — | C (próprias consultas) | — | — |
| Evoluções — alterar | — | U (próprias, com rastro) | — | — |
| Autorização de vínculo paciente ↔ fisioterapeuta | A ? | — | A | A |

### Fiscal e reembolso

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Registro de nota fiscal (número, data, valor, anexo) | C R U | — | C R U | C R U |
| Relatório para reembolso do paciente | A | — | A | A |

### Auditoria

| Capacidade | recepcao | fisioterapeuta | gestor | admin_tecnico |
| --- | --- | --- | --- | --- |
| Trilha de auditoria — leitura | — | — | R | R |
| Trilha de auditoria — exportar | — | — | A | A |

## Regras transversais

- Nenhum papel pode ler prontuário ou evolução sem vínculo legítimo registrado. A regra `R*` exige verificação explícita no servidor.
- Nenhum papel pode escrever decisões de autorização a partir do cliente. Toda mutação relevante confirma o papel e os vínculos no servidor.
- Nenhum papel pode remover registros financeiros ou clínicos de modo irrecuperável. Reversões preservam histórico.
- O papel `admin_tecnico` não concede, por default, leitura de dados clínicos; o acesso técnico a tabelas sensíveis é controlado por RLS e procedimentos auditados, não pelo papel aplicacional.
- A metadata editável pelo usuário (ex.: `user_metadata` do Supabase Auth) **não** pode ser usada para decisão de autorização. A fonte autoritativa dos papéis é a tabela interna `usuarios_papeis`.

## Políticas de negação segura

- Ausência de sessão: `401` em APIs; redirecionamento para `/login` em páginas.
- Sessão válida mas papel insuficiente: `403` em APIs; página de "sem permissão" com registro em auditoria.
- Sessão válida com vínculo clínico ausente: `403` com mensagem genérica; detalhe apenas em log de auditoria.
- Em caso de dúvida sobre a capacidade, a resposta padrão é negação.

## Decisões pendentes

As capacidades marcadas com `?` dependem de confirmação do responsável do produto antes de serem implementadas:

1. **Contratos de remuneração — criação e alteração**: hoje descrito como função de gestor. Pendente confirmação se a secretária pode criar/alterar vigências ou apenas consultar.
2. **Autorização de vínculo paciente ↔ fisioterapeuta**: pendente confirmação sobre quem concede o vínculo (operações, gestor ou ambos). O default enquanto pendente é negar a ambos.
3. **Papel do gestor em cobranças excepcionais**: pendente definir se gestor pode registrar estornos manuais ou se isso é exclusivo da operação.

Essas pendências **não bloqueiam** a implementação da fatia vertical de autenticação e autorização, pois a matriz atual já é suficientemente conservadora.

## Revisão

Toda alteração desta matriz exige:

- Atualização simultânea das políticas RLS do banco e das verificações de servidor.
- Teste positivo e negativo correspondentes.
- Registro do motivo em ADR quando a mudança for materialmente nova.
