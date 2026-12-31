# 9.4.2: o brasão do CBMPE em resolução maior Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Sonnet (high) executa; Opus (medium) revisa, com o modelo explícito. Sem migração.

**Goal:** Trocar o brasão do CBMPE de 96 px pelo arquivo maior que o usuário mandou (31/12), sem pesar a tela de entrar nem os PDFs.

**Architecture:** Só arquivos e o base64 do PDF. A decisão N4 da 9.3 (`2026-12-31-fase9-3-marca-nexus.md`) já previa: "quando ele chegar, só se troca o arquivo".

**Spec:** a mensagem da UNIVERSIDADE de 31/12, com o sim do usuário para trocar no site. O arquivo de origem: `C:/projetos/escalas-2gb-universidade/.videos/atualizacao-nexus/brasao-cbmpe-555x538.png` (PNG de 555 × 538 px, fundo transparente, 424 KB, fora do git).

## Decisões pequenas (PLANEJAMENTO)

- **B1** O arquivo do site não é o de 555 px (424 KB pesaria a tela de entrar): é ele reduzido a **256 px de largura** (três vezes os 81 px da tela de entrar, nítido em tela de alta definição), mantendo a proporção e a transparência, e otimizado (alvo: até 60 KB).
- **B2** O PDF (`apps/api/src/documentos/brasao.ts`, o base64 do cabeçalho) passa a usar o mesmo arquivo de 256 px.
- **B3** As cópias em `docs/telas/*/img/brasao-cbmpe.png` (mockups) não mudam.

## Tasks

### Task 1: O arquivo e o base64

**Files:** Modify `apps/web/public/brasao-cbmpe.png`, `apps/api/src/documentos/brasao.ts`.

- [ ] **Step 1:** gerar o PNG de 256 px a partir do arquivo de origem (com `sharp`, que o projeto já usa, ou outro redimensionador com reamostragem de qualidade), otimizar e gravar em `apps/web/public/brasao-cbmpe.png`. Conferir a transparência e o tamanho do arquivo (dizer no resumo).
- [ ] **Step 2:** regerar o base64 de `brasao.ts` a partir do arquivo novo (como o comentário do topo dele explica) e conferir que o PDF da escala do mês e o do Efetivo do dia saem com o brasão (os testes de documentos que já existem, e uma foto de cada um com dados fictícios).
- [ ] **Step 3:** fotos (dados fictícios) da tela de entrar no computador e no celular, do rodapé da tela inicial e da Minha ficha, onde o brasão aparece (`MoldeDoAcesso.tsx`, `RodapeDaInicial.tsx`, `FolhaDaFicha.tsx`), para conferir a nitidez.
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm build:vercel` (ou por arquivo, listando) e a varredura guarda-de-estilo.
- [ ] **Step 5: Commit** `9.4.2: o brasão do CBMPE em resolução maior`. Resumo à PLANEJAMENTO (branch, HEAD, o tamanho do arquivo novo e o do base64, as fotos), sem PR e sem aviso à VALIDAÇÃO.
