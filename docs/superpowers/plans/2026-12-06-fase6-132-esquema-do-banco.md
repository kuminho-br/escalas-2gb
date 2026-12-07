# 6.132: o esquema do banco explicado até a migração atual — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoje o documento do esquema (`docs/superpowers/specs/2026-11-16-esquema-banco.md`) só explica as tabelas criadas até a migração 0034, e 52 tabelas estão sem seção (levantamento da DOCUMENTAÇÃO, 06/12). Cada tabela que falta ganha uma seção curta com o sentido dela. O diagrama não entra no documento: ele fica em `docs/der/`, gerado das migrações (atualização geral de 06/12, #487).

**Architecture:** só documentação; sem código e sem migração. Quem escreve é a DESENVOLVIMENTO, porque conhece o sentido de cada tabela.

**Tech Stack:** Markdown.

**Spec:** o pedido 2 da DOCUMENTAÇÃO (06/12), aceito pelo usuário em 06/12 para o fim da fila; o relatório `docs/relatorio-documentacao.md`; a régua de qualidade em `docs/LEIAME.md`.

## Global Constraints

- **Uma seção por tabela,** no padrão das seções que já existem no documento: o que a tabela guarda, as colunas que têm regra (o que o `check` ou a chave garante), as relações e a migração que a criou.
- **O sentido vem do domínio,** em linguagem do escalante e sem jargão. Use os termos do glossário (`docs/negocio/glossario.md`).
- **Nada de dado real:** nenhum exemplo com nome ou matrícula.
- **O documento respeita a régua de tamanho** da DOCUMENTAÇÃO. Se passar do limite, divida por assunto (cadastros, escala, Pecúlio, acesso, comunicação) e deixe um índice no arquivo principal.
- **Fora desta entrega:** o diagrama, que é gerado.

## Review Focus

1. **Tabela que existe nas migrações e não tem seção:** o roteiro do Step 1 deve sair vazio no fim.
2. **Tabela que já foi apagada por uma migração:** não ganha seção. Se tiver uma, a seção diz que saiu e em qual migração.
3. **As tabelas do espelho do Laboratório (schema `laboratorio`):** uma nota só, sem repetir as seções.

---

### Task 1: O levantamento e as seções

**Files:**
- Modify: `docs/superpowers/specs/2026-11-16-esquema-banco.md` (e os arquivos por assunto, se for preciso dividir)

- [ ] **Step 1:** Liste as tabelas criadas nas migrações (`git grep -h "create table" apps/api/banco/migracoes`) e as que têm seção no documento. A diferença é a lista de trabalho; confira se ela bate com as 52 do relatório.
- [ ] **Step 2:** Escreva as seções, em grupos por assunto, e faça um commit por grupo: `6.132: o esquema, <assunto>`.
- [ ] **Step 3:** Rode de novo o levantamento do Step 1. Esperado: nenhuma tabela sem seção (Review Focus 1).
- [ ] **Step 4:** Envie a branch e o resumo à PLANEJAMENTO. A DOCUMENTAÇÃO confere pela régua antes do merge.
