# Diagnóstico AF Fisio

02/12/2026 · Antonio

## Resumo executivo

O sistema funciona na maior parte, mas tem **um bloqueio crítico (não é possível cadastrar pacientes)**, **valores de repasse que não salvam** e **lentidão em todas as telas, de 1,5 a 10 s por ação**. A principal causa da lentidão é a função do servidor rodar nos EUA (Vercel `iad1`), enquanto o usuário está em São Paulo. Também não há streaming de carregamento.

Testado em produção com dados fictícios (prefixo "TESTE Claude"), todos já arquivados ou removidos ao final. A versão mobile não pôde ser testada, porque a janela do navegador não redimensionou.

| Severidade | Qtd. | Exemplos |
| --- | --- | --- |
| Crítico | 3 | Cadastro de paciente sempre falha; valor por turno e % por consulta não ficam salvos; data do turno aparece 1 dia antes no repasse |
| Alto | 5 | Formulário apaga tudo ao dar erro; chave de idempotência "trava" o erro; ação de escala leva até 9,7 s; tela de erro 500 com ID inválido; servidor longe do usuário |
| Médio | 9 | Erros de validação ficam na tela depois de corrigidos; toast cobre o botão Salvar; cliques perdidos na navegação de dias; prefetch duplicado |
| Baixo | 8 | Mensagens em inglês; ícones sem rótulo; campo de UUID cru; 404 sem layout |

## Bugs de funcionalidade

Três bugs impedem o uso real: sem paciente não há consulta, e repasse calculado com valores errados afeta dinheiro.

| # | Severidade | Onde | O que acontece | Como reproduzir | Causa provável |
| --- | --- | --- | --- | --- | --- |
| 1 | Crítico | Pacientes › Novo | Toda tentativa de cadastro retorna `{"ok":false,"codigo":"erro_interno"}` (códigos W7G-XAVL, MB5-57HC, GHY-PUSH). Acontece com dados mínimos (nome + telefone), com e sem dono, com CPF válido. Sem paciente, a agenda fica inutilizável | Preencher só nome e telefone › Cadastrar | Erro no insert do banco (policy RLS, trigger, coluna NOT NULL ou constraint). Ver logs do servidor pelos requestIds |
| 2 | Crítico | Fisioterapeutas › Novo/Editar | % por consulta (30, depois 25) e valor por turno (80) salvam com toast de sucesso, mas ao reabrir aparecem 70 e 0 | Editar fisio › mudar valores › Salvar › Editar de novo | Valores gravados em tabela de histórico/vigência e a tela lê o registro antigo, ou o update ignora esses campos |
| 3 | Crítico | Repasses › detalhe | Turno lançado em **Ter 01/12/2026** aparece como **30/11/2026** | Escala › adicionar turno em 01/12 › Repasses › abrir fisio | `new Date("2026-12-01")` é interpretado como UTC e, em UTC-3, vira 30/11. Formatar a data sem converter fuso |
| 4 | Alto | Todos os formulários | Quando o servidor devolve erro de validação, **todos os campos são apagados** (nome, CPF, endereço etc.) | Novo paciente com CPF inválido › Cadastrar | Comportamento padrão do React 19 com `<form action>`: o form reseta após a action. Devolver os valores no estado e usar `defaultValue`, ou `onSubmit` + `startTransition` |
| 5 | Alto | Pacientes › Novo | Depois de um erro, a mesma chave de idempotência é reenviada e o servidor devolve **o mesmo erro em cache**, mesmo com dados corrigidos | Errar uma vez › corrigir › reenviar | Gerar nova `idempotency_key` após erro, ou não guardar o resultado de falha no cache |
| 6 | Médio | Nova consulta | Após erro de validação, o select de Serviço volta para vazio, mas o preço continua preenchido | Marcar consulta sem paciente | Select controlado reinicia junto com o reset do form |
| 7 | Médio | Agenda | Cliques rápidos em "Próximo dia" se perdem (3 cliques avançaram 1 dia). Cada troca leva cerca de 2 s, sem indicador de carregamento. A visão "Lista" volta para "Calendário" ao trocar de dia | Clicar › três vezes seguidas | Próxima data calculada a partir da data antiga enquanto a navegação está pendente. Usar estado otimista e guardar a visão na URL |
| 8 | Médio | Escala | Fisio já escalado continua aparecendo no seletor do mesmo turno (o banco bloqueia, mas só depois de 3 s) | + Fisio em turno já preenchido | Filtrar quem já está no turno |
| 9 | Médio | Novo paciente | "Dono do paciente *" é obrigatório, mas tem a opção "sem dono definido" e o envio passa sem dono | Cadastrar sem escolher dono | Regra da tela e validação desalinhadas |
| 10 | Médio | Novo paciente | Data de nascimento no futuro (2030) não é validada no formulário e quebra no banco com erro genérico | Nascimento 10/05/2030 | Validar `<= hoje` no schema zod e colocar `max` no input |

## Performance e velocidade

O servidor responde o primeiro byte em ~100 ms, mas **a tela fica em branco de 1,5 a 2,8 s** em toda página. Cada ação de salvar leva de 1,3 a 9,7 s. O peso do front-end não é o problema; o gargalo é o servidor.

**Carregamento completo de cada tela** (medido no navegador, cache frio, conexão de São Paulo):

| Tela | 1º byte (ms) | HTML completo (ms) | 1ª pintura (ms) |
| --- | --- | --- | --- |
| Repasses | 99 | 2.769 | 2.832 |
| Pacientes | 111 | 2.076 | 2.156 |
| Escala | 101 | 1.935 | 2.000 |
| Financeiro | 97 | 1.694 | 1.752 |
| Fisioterapeutas | 96 | 1.692 | 1.752 |
| Serviços | 93 | 1.594 | 1.648 |
| Agenda | 93 | 1.532 | 1.596 |

**Tempo das ações (Server Actions):**

| Ação | Tempo |
| --- | --- |
| Adicionar fisio na escala (1ª vez) | 9.691 ms |
| Adicionar fisio na escala (depois) | 3.963 ms |
| Remover turno | 2.750 ms (sem confirmação) |
| Erro de duplicidade na escala | 2.992 ms |
| Salvar fisio (edição) | 2.387 ms |
| Cadastrar paciente (erro) | 1.283 a 2.360 ms |
| Validação de campo vazio (nova consulta) | 1.476 ms |
| Trocar de dia na agenda | ~2.000 ms |

### Causas encontradas

1. **Função na região errada.** O cabeçalho `x-vercel-id` mostra `gru1 › iad1`: o usuário entra pela Vercel em São Paulo e a função roda em Washington. Se o Supabase está em `sa-east-1`, cada consulta ao banco vai e volta entre os continentes (~120 ms), e várias consultas em sequência somam segundos. **Correção: `"regions": ["gru1"]` no `vercel.json` (ou nas configurações do projeto), na mesma região do banco.** É a mudança de maior impacto. *(A confirmar: em que região está o Supabase.)*
2. **Sem streaming.** O HTML só chega inteiro depois que todas as consultas terminam. Não existe `loading.tsx` nem `<Suspense>`, então nada aparece até o fim. Com `loading.tsx` por rota e listas dentro de `<Suspense>`, o layout aparece em ~200 ms.
3. **Consultas provavelmente em sequência.** Uma tela simples (lista com 2 itens) levar 1,5 s indica vários `await` encadeados (auth + perfil + dados). Usar `Promise.all`, buscar o usuário uma vez por requisição com `cache()` do React e evitar `supabase.auth.getUser()` repetido em middleware, layout e página.
4. **Revalidação ampla demais.** Depois de cada ação na escala, o app refaz o prefetch de **todas as 7 rotas do menu** (14 requisições de 300 a 1.900 ms cada). É indício de `revalidatePath("/", "layout")`. Revalidar só a rota afetada.
5. **Prefetch em dobro.** Cada link visível é buscado duas vezes (segment prefetch de ~290 B e depois o completo de ~1,4 KB). Como as páginas são dinâmicas, cada prefetch roda o servidor e o banco de novo. Ao abrir a Agenda são 16 requisições extras, inclusive para a própria Agenda. Usar `prefetch={false}` no menu lateral ou fazer o prefetch só no hover.
6. **Sem atualização otimista.** Ao remover um turno, o toast "Turno removido" aparece, mas o chip continua na tela por segundos. Usar `useOptimistic`.

### O que está bem

- JavaScript: 12 arquivos, ~715 KB descompactados, com Brotli e cache imutável de 1 ano. Está dentro do normal para Next.js.
- Fontes em woff2 com preload, HTTP/2, imagens via `next/image`.
- Sem polling: a tela parada não faz requisições.

## Componentes e formulários mal feitos

Toda validação acontece só no servidor: o usuário espera 1,5 s para descobrir que esqueceu o nome, e os avisos não somem quando ele corrige.

| Componente | Problema | Sugestão |
| --- | --- | --- |
| Formulários (todos) | `noValidate` e nenhuma validação no cliente; até "campo obrigatório" vai ao servidor | Validar com o mesmo schema zod no cliente (react-hook-form + zodResolver), mantendo a validação do servidor |
| Mensagens de erro | Ficam na tela depois de corrigidas: "E-mail inválido" ao lado de um e-mail válido, "Máximo 100" ao lado de 30 | Limpar o erro do campo no `onChange` |
| Toast (sonner) | Aparece embaixo, no centro, **por cima do botão Salvar**, e a página não rola para liberar o botão | Mover para `top-right` ou dar padding inferior ao form |
| Mensagem de erro do servidor | "Não foi possível salvar. Código: W7G-XAVL. Código: W7G-XAVL." (código repetido) e nenhuma explicação útil | Mostrar o código uma vez e traduzir erros de banco conhecidos (data futura, duplicidade) |
| Botão salvar | O toast de sucesso aparece e o botão continua "Salvando…" por mais 3 a 5 s até o redirect | Mostrar o toast depois do redirect, ou redirecionar no servidor com `redirect()` |
| Campos de telefone, CPF, CEP | `type="text"` sem máscara, sem `inputMode="numeric"`, sem `autocomplete`; UF aceita "SAOPAULO" até o envio | Máscara, `inputMode`, `maxLength={2}` na UF ou select de UF |
| Campos numéricos (fisio) | Sem `min`/`max`: aceita valor -50 e 150% até o servidor recusar | `min=0` e `max=100` no percentual |
| "ID do usuário do sistema" | Pede um UUID cru do Supabase Auth, que ninguém na clínica conhece | Convite por e-mail ou select de usuários |
| Selects customizados (Nova consulta) | Lista de pacientes vazia sem nenhuma mensagem; rótulos não ligados aos selects | Estado vazio com link "Cadastrar paciente"; ligar `aria-labelledby` |
| Botão "Criar pacote e sessões" | Fica desabilitado sem dizer o que falta | Texto de ajuda, ou habilitar e mostrar os erros |
| Detalhe do fisioterapeuta | Não mostra valor por turno nem % por consulta, justamente os dados financeiros | Exibir os valores vigentes |
| Chip da escala | Mostra só o primeiro nome ("TESTE"), então dois fisios com o mesmo nome ficam iguais | Nome + inicial do sobrenome, nome completo no hover |
| Remover turno | O "×" remove na hora, sem confirmação nem desfazer (arquivar tem confirmação, aqui não) | Toast com "Desfazer" |
| Tabela da escala | A 1030 px de largura, o domingo fica fora da tela e exige rolagem lateral | Colunas mais estreitas ou vista compacta |
| Filtro do Financeiro | Aceita "De 31/12" e "Até 01/01" sem aviso; o filtro não vai para a URL; a mesma mensagem vazia serve para "sem dados" e "filtro sem resultado" | Validar o intervalo, refletir o filtro na URL, mensagem específica |
| Repasses | Anos fixos 2024–2027 no select; rótulo "Mês" desalinhado; botão "Ir" pequeno | Gerar os anos dinamicamente; aplicar ao mudar o select |
| Consistência | Novo serviço tem botão voltar; novo/editar fisio não tem | Padronizar o cabeçalho |
| Menu lateral | Ao passar o mouse, expande por cima do conteúdo e cobre os nomes da lista | Empurrar o conteúdo ou abrir com atraso |

## Erros, segurança e acessibilidade

Nenhum erro de JavaScript apareceu no console durante os testes. Os problemas estão no tratamento de erros do servidor e na acessibilidade.

### Tratamento de erros

- **ID inválido derruba a página com erro 500:** `/app/pacientes/nao-existe` e `/app/fisioterapeutas/cf75245e` mostram "This page couldn't load" (tela em branco, em inglês). Validar o UUID antes da consulta, chamar `notFound()` e criar `error.tsx` nas rotas do app.
- **404 padrão do Next**, em inglês e fora do layout do sistema. Criar `app/not-found.tsx` em português com link para a Agenda.
- Mensagens do zod sem tradução: "Invalid UUID" e "Too big: expected number to be <=100". Definir as mensagens em português em todos os campos ou usar `z.config(z.locales.pt())`.

### Segurança

- Nenhuma chave do Supabase nem `service_role` no JavaScript do navegador; todo o acesso ao banco passa pelo servidor. Isso está bem feito.
- Texto como `%' or 1=1 --` no filtro não causou erro.
- Faltam cabeçalhos: `Content-Security-Policy`, `X-Frame-Options` (ou `frame-ancestors`), `X-Content-Type-Options` e `Referrer-Policy`. Só existe HSTS. Configurar em `next.config` › `headers()`. Para dados de saúde (LGPD), vale fazer isso.
- O teste rodou em **produção, com dados reais** de fisioterapeutas visíveis. Vale ter um ambiente de homologação para testes.

### Acessibilidade

- Os 7 links do menu lateral e o botão Sair são só ícones, **sem `aria-label`**: o leitor de tela anuncia "link" sem nome.
- Erros de campo sem `aria-invalid` e sem `aria-describedby`, então o leitor de tela não sabe qual campo falhou.
- O seletor de data da Agenda é anunciado pelo valor ("2026-12-02"), sem rótulo.
- Botões "×" de remover (escala, sessões do pacote) sem texto acessível.

## Plano de correção

Comece pelos dois itens que destravam o uso: o cadastro de paciente e a região do servidor. Juntos, levam menos de um dia.

### Agora (bloqueadores)

- [ ] Ver nos logs do servidor os requestIds W7G-XAVL, MB5-57HC e GHY-PUSH e corrigir o insert de pacientes
- [ ] Mover a função da Vercel para `gru1` (mesma região do Supabase)
- [ ] Corrigir a gravação ou a leitura de valor por turno e % por consulta
- [ ] Corrigir o fuso nas datas de turno (Repasses mostra 1 dia antes)

### Esta semana

- [ ] Manter os valores do formulário quando houver erro (React 19 reseta o form)
- [ ] Renovar a chave de idempotência após erro
- [ ] `loading.tsx` e `<Suspense>` em todas as rotas
- [ ] Consultas em paralelo com `Promise.all` e usuário em cache por requisição
- [ ] Trocar o `revalidatePath` amplo pelo da rota afetada; `prefetch={false}` no menu
- [ ] `notFound()` para IDs inválidos, `error.tsx` e `not-found.tsx` em português

### Próximas semanas

- [ ] Validação no cliente com o mesmo schema; limpar erros ao digitar; mensagens em português
- [ ] Toast no topo; máscaras de telefone, CPF e CEP; validar data de nascimento
- [ ] `useOptimistic` na escala e "Desfazer" ao remover turno
- [ ] Cabeçalhos de segurança (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy)
- [ ] `aria-label` nos ícones e `aria-invalid`/`aria-describedby` nos campos
- [ ] Ambiente de homologação separado da produção

### Pontos positivos

- Chave de idempotência em todos os formulários (evita cadastro duplicado por duplo clique).
- Controle de concorrência na edição (`atualizado_em`).
- Arquivamento com diálogo de confirmação claro e opção de reativar.
- Erros de duplicidade do banco traduzidos ("Este fisio já está escalado neste turno").
- O gerador de datas do pacote funciona bem, e o preço é preenchido automaticamente ao escolher o serviço.
- Visual limpo e consistente; estados vazios com chamada para ação.

### Dados de teste

Criados e já limpos: fisioterapeuta "TESTE Claude Fisio" (arquivado), serviço "TESTE Claude Pilates" (arquivado) e turno em 01/12 (removido). Nenhum paciente foi criado, por causa do bug 1.
