# 6.204 Instruções: a foto obrigatória no registro e o registro até o fim do dia de serviço Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O registro da instrução do dia passa a exigir pelo menos uma foto de comprovação (reduzida no celular), o gestor e a SICT excluem fotos, a SICT apaga as fotos de um mês da unidade, e quem não é gestor registra até o fim do dia de serviço (08h às 08h).

**Architecture:** Uma tabela nova de fotos da aplicação (migração 0107), sobre o depósito de arquivos da 0057. A API das Instruções exige a foto ao enviar, guarda quem enviou e quem apagou, e ganha o zeramento por mês. A tela reduz a foto no navegador antes de enviar. A 6.205 (a saída do Laboratório) vem depois desta: o real já nasce com a foto obrigatória.

**Tech Stack:** Hono, Postgres (PGlite nos testes), zod, React, Vitest.

**Spec:** `docs/ideias/instrucoes.md`, seção "Saída do Laboratório", decisões 12 a 17, "O que muda na estrutura" e "Para o plano" (modelagem fechada com o usuário em 14/12, pela CONCEPÇÃO). Mockups das Instruções (v2, 28/11): `docs/telas/refatoracao/instrucoes/` (guia, não gabarito; as fotos não estão neles: seguir o estilo da tela do registro de hoje).

## Global Constraints

- Migração **0107** (`0107_foto_da_aplicacao.sql`). Nenhuma outra entrega aberta tem migração.
- A foto é reduzida **no navegador** antes do envio: lado maior com **1600 px**, JPEG (qualidade perto de 0,8), cerca de 300 KB. O depósito aceita até 4 MB por arquivo e guarda no banco.
- Sem limite de fotos por registro, por enquanto (decisão 14).
- Quem exclui uma foto: o gestor da unidade e o efetivo da SICT (a competência Instrução, `podeNoAssunto(…, 'instrucao', …)`) (decisão 15). O zeramento mensal é da SICT, por unidade (decisão 16).
- O zeramento apaga só as fotos (o conteúdo do arquivo), nunca o registro nem o material; o registro mostra `"foto apagada em {dd/mm/aaaa}"`.
- Regras: só as das Instruções. Não mexer no quiz, em `lib/modulos.ts`, na Gestão à vista nem em `apps/api/src/laboratorio/` (a 6.205, com a DESENVOLVIMENTO 2).
- Nomes fictícios nos testes; fotos de teste geradas no teste (nunca foto real). Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Enviar o registro sem foto: recusado com `"Ponha pelo menos uma foto da instrução."`; também quando o gestor registra depois do prazo.
2. O adjunto que não é gestor registra a instrução das 21h às 01h30 do dia seguinte: aceito (dia de serviço das 08h às 08h); às 08h01: recusado com a frase de hoje do prazo.
3. A foto de 5 MB tirada no celular chega ao servidor com menos de 1 MB (reduzida); a de 300 KB passa como está.
4. A SICT apaga as fotos de novembro da unidade: os registros de novembro continuam enviados, com "foto apagada em …"; os de dezembro não mudam; o material não é tocado.
5. Quem não é gestor nem SICT não exclui foto (403).

---

### Task 1: A tabela e a API das fotos

**Files:**
- Create: `apps/api/banco/migracoes/0107_foto_da_aplicacao.sql` (`instrucao_foto (id, aplicacao_id references <a tabela da aplicação da 0057> on delete cascade, arquivo_id references arquivo on delete set null, enviada_por uuid references usuario, enviada_em timestamptz default now(), apagada_por uuid references usuario, apagada_em timestamptz)`, com o gatilho de auditoria; `check ((arquivo_id is null) = (apagada_em is not null))`)
- Modify: `apps/api/src/instrucoes/aplicacao.ts` e `apps/api/src/instrucoes/rotas.ts` (enviar foto, listar as do registro, excluir uma; o envio do registro exige pelo menos uma foto; o zeramento `POST /unidades/:u/instrucoes/fotos/apagar-mes` com `{ mes: "aaaa-mm" }`, só a SICT)
- Modify: `pacotes/contratos/` (a foto na leitura do registro: `{ id, enviadaEm, enviadaPor, apagadaEm: string | null }`)
- Test: `apps/api/test/instrucoes-aplicacao.test.ts`, `apps/api/test/migracao-0107.test.ts`

- [ ] **Step 1: Testes que falham:** Review Focus 1, 4 e 5; a foto de mais de 4 MB recusada pelo servidor com a frase do depósito.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.204: as fotos da instrução, obrigatórias ao enviar (migração 0107)`).

### Task 2: O registro até o fim do dia de serviço

**Files:**
- Modify: `apps/api/src/instrucoes/aplicacao.ts` (perto das linhas 184, 196 e 197: o `hojeRecife() === d.data` vira "agora está no dia de serviço de `d.data`", das 08h de `d.data` às 08h do dia seguinte, por Recife)
- Test: `apps/api/test/instrucoes-aplicacao.test.ts`

- [ ] **Step 1: Testes que falham:** Review Focus 2; corrigir o próprio registro às 07h59 do dia seguinte: aceito.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar (uma função pura `noDiaDeServico(data, agora): boolean`, com teste próprio); **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.204: o registro do adjunto vale até o fim do dia de serviço`).

### Task 3: A tela: pôr, ver e apagar fotos; o zeramento

**Files:**
- Create: `apps/web/src/lib/reduzir-foto.ts` (`reduzirFoto(arquivo: File): Promise<Blob>`, com canvas: lado maior 1600 px, JPEG 0,8; a foto menor que isso passa só reconvertida)
- Modify: a tela do registro da instrução do dia (procurar "Registrar a instrução de hoje" em `apps/web/src/componentes/instrucoes/`): o campo "Fotos" (botão `"Pôr foto"`, aceita `image/*` e abre a câmera no celular), as miniaturas com `"Apagar"` para quem pode, o botão de enviar desligado sem foto, com a dica `"Ponha pelo menos uma foto da instrução."`
- Modify: a tela "Cronograma" da SICT: o botão `"Apagar as fotos de {mês}"` com confirmação (`"Apagar as fotos de {mês} da {sigla}?"` / `"Os registros continuam valendo. As fotos não voltam."` / "Cancelar" e "Apagar")
- Test: os testes das Instruções no site e um de `reduzir-foto`

- [ ] **Step 1: Testes que falham:** Review Focus 3 (com um arquivo de teste gerado), o envio desligado sem foto, a miniatura apagada com "foto apagada em …", o zeramento com a confirmação.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar com a skill de design front-end, no estilo da tela do registro de hoje; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.204: as fotos na tela do registro e o zeramento do mês`).

### Fim

- [ ] Regras das Instruções (a do registro e a da foto) e `docs/ideias/instrucoes.md` apontando para a 6.204.
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI. DER regenerado.
- [ ] Fotografar a tela do registro com fotos (computador e celular, dados fictícios).
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.204, no Laboratório até a 6.205 entrar):**
1. Registrar a instrução do dia sem foto: o botão não envia e diz por quê. Ponha uma foto tirada no celular: ela sobe reduzida e o registro envia.
2. Como adjunto (sem nível de gestor), registre a instrução das 21h depois da meia-noite: aceita até as 08h.
3. Como gestor, apague uma foto: o registro continua enviado, com "foto apagada em …".
4. Como SICT, "Apagar as fotos de {mês}": só as fotos daquele mês somem; os registros e o material ficam.
