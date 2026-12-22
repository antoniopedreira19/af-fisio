# Feature — Exportação de prontuário em PDF

Entregue em 2026-12-22.

## O que esta feature permite

- Botão "Exportar PDF" no topo de `/app/pacientes/[id]/prontuario` abre modal com filtros (incluir avaliação/evoluções, período de evoluções, cadastro completo/resumido).
- Download server-side via `POST /api/pacientes/[id]/prontuario/pdf` — Content-Disposition carrega nome formatado `prontuario-{slug}-{YYYYMMDD}.pdf`.
- PDF usa identidade visual da clínica (logo, nome fantasia, CNPJ, endereço, telefone, responsável técnico) vinda da nova tabela singleton `configuracao_clinica`.
- Nova tela `/app/configuracoes/clinica` permite gestor/admin configurar a identidade e fazer upload da logo (PNG/JPG/WEBP até 1MB) no bucket público `branding`.
- Rodapé de cada página mostra: (1) "Fisioterapeuta responsável: {nome} · CREFITO {registro}" — determinado por `paciente.fisioterapeuta_dono_id`, ou pelo fisio com mais consultas com o paciente, ou pelo exportador como fallback; (2) "Exportado por {nome} em {data/hora}" como rastreio de auditoria; (3) marca d'água "Documento confidencial — LGPD · dados pessoais sensíveis" e paginação "X · Página N de M".
- Evoluções listadas em ordem **crescente** por data da consulta, coerente com o resto do produto.
- Markdown do prontuário e das evoluções é convertido em elementos React-PDF (headings, listas, bold, itálico, code, blockquote).

## Garantias

- RLS: só pode exportar quem já tem capacidade de leitura (`temAcessoAoProntuario`) — mesma regra da tela.
- Auditoria LGPD: toda exportação grava linha em `eventos_leitura_prontuario` com `motivo='export_pdf'` **antes** da renderização. Falha no insert = 403 sem PDF servido.
- Clínica sem o campo obrigatório `nome_fantasia` = API retorna 500 `clinica_nao_configurada`. Demais campos da clínica (CNPJ, endereço, responsável técnico) são opcionais — aparecem no cabeçalho se preenchidos.
- Singleton de `configuracao_clinica` garantido por CHECK no id fixo + INSERT/DELETE negados por policy; linha seeded na migration.
- Logo lida via wrapper `carregarLogoClinica` (URL pública, troca para signed URL sem afetar renderização).
- Runtime explícito `nodejs` no route handler — `@react-pdf/renderer` usa Node streams.
- Coluna nova `motivo` em `eventos_leitura_prontuario` com CHECK `('leitura_tela', 'export_pdf')`. Insert existente passa `motivo='leitura_tela'` explicitamente.

## Limitações herdadas para outras TASKs

- Assinatura digital certificada (ICP-Brasil) — não implementada; segue como assinatura visual.
- Envio automático por e-mail/WhatsApp — não implementado.
- Exportação em lote — não implementada.
- Templates alternativos de PDF (ex.: ficha reduzida pra convênio) — não implementados; filtros do modal cobrem casos simples.
- Compressão/resize de logo no servidor — upload já valida 1MB.

## Arquivos principais

- **Banco:** `supabase/migrations/20261222100000_configuracao_clinica_e_motivo_leitura.sql`.
- **Domínio clinic-config:** `src/modules/clinic-config/domain/` (types, schema Zod, validação).
- **Domínio clinical (export):** `src/modules/clinical/domain/export-pdf-schema.ts`, `src/modules/clinical/domain/slugify-paciente.ts`.
- **Server:** `src/modules/clinic-config/server/` (queries + action + logo loader) e `src/modules/clinical/server/export-pdf.ts`.
- **PDF (componentes React-PDF):** `src/modules/clinical/pdf/`.
- **API route:** `src/app/api/pacientes/[id]/prontuario/pdf/route.ts`.
- **UI:** `src/app/app/configuracoes/clinica/` e `src/app/app/pacientes/[id]/prontuario/botao-exportar-pdf.tsx`.
- **Capacidades:** `prontuarios.exportar.vinculados`, `prontuarios.exportar.todos`, `clinica.configurar` em `src/modules/identity/domain/capacidades.ts`.

## Referências

- Spec: `docs/superpowers/specs/2026-12-22-export-prontuario-pdf-design.md`.
- Plan: `docs/superpowers/plans/2026-12-22-export-prontuario-pdf.md`.
- Feature base: `docs/features/prontuario-clinico.md`.
