# Contexto de segurança

## Classificação dos dados

- Dados cadastrais: pessoais.
- Informações financeiras: pessoais e confidenciais.
- Prontuários, avaliações, evoluções e anexos clínicos: dados pessoais sensíveis de saúde.
- Credenciais e tokens: secrets.

## Principais riscos

- Fisioterapeuta acessando prontuário sem vínculo legítimo.
- Secretária acessando conteúdo clínico além da necessidade operacional.
- Alteração ou exclusão silenciosa de registros financeiros ou clínicos.
- Elevação indevida de privilégio.
- Vazamento de dados em logs, exports, anexos ou ambientes de teste.
- Agendamento duplicado por concorrência.
- Manipulação de repasses no cliente.
- Uso indevido de credenciais privilegiadas.

## Controles mínimos do MVP

- Autenticação segura e sessões revogáveis.
- Autorização deny-by-default no servidor.
- Matriz de permissões explícita.
- Isolamento de prontuário conforme responsabilidade profissional e papel autorizado.
- Validação de entrada em todas as mutações.
- Auditoria de acessos e alterações críticas.
- Armazenamento privado de anexos.
- Secrets somente no ambiente de execução.
- Ambientes de desenvolvimento sem dados reais.
- Rate limiting e proteção contra abuso onde aplicável.
- Backups e teste de restauração antes da produção.
- Testes negativos de autorização.

## Gates

- Nenhum deploy de produção antes de threat model, matriz de permissões e testes de autorização.
- Nenhuma migration destrutiva em produção sem aprovação e plano de recuperação.
- Nenhum acesso de agente ou desenvolvedor a dados reais por padrão.
- Nenhum controle pode ser marcado como aprovado sem evidência verificável.
