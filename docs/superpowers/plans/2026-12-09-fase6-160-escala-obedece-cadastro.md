# 6.160: a escala aberta obedece ao cadastro — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ativar também a skill `frontend-design:frontend-design`.

**Goal:** a escala aberta na Visualização (`/escalas-da-corporacao/$id`) passa a ler três campos do cadastro da escala: "Título no documento", "Militares no documento" e "Dias no documento". Hoje nenhuma tela os lê.

**Architecture:** a leitura da Visualização (`GET /visualizacao/escalas/:id/mes/:mes`) passa a devolver também os três campos. A tela usa o título e esconde os dias e os turnos sem serviço quando o cadastro pede "só os dias com escalados". "Militares no documento" só vale para o PDF (6.161); aqui ele só aparece na linha do estado. Sem migração.

**Tech Stack:** Hono, React, Vitest.

**Spec:** o mockup aprovado em 09/12/2026, seção "A escala aberta e o cadastro (160)" de `docs/telas/refatoracao/visualizacao/` (a função `telaAberta` do `visualizacao.js`), na branch `docs-manual-visualizacao`. A decisão está em `docs/decisoes.md`, 09/12/2026, item 160.

## Global Constraints

- **Os campos** ficam na tabela `escala`, nas colunas `titulo`, `militares_doc` (`'todos' | 'escalados'`) e `dias_doc` (`'todos' | 'com_escalados'`). Os enums estão em `pacotes/contratos/src/escalas.ts` (`MilitaresDoc`, `DiasDoc`).
- **O título da tela** é o `titulo` do cadastro, como está escrito, sem trocar maiúsculas. O nome da escala continua na lista "Escalas".
- **"Dia com escalado"** é o dia em que alguma faixa tem ao menos um ocupante numa função ou em `semPosto`. Com `com_escalados`:
  - o dia sem escalado some;
  - dentro do dia que fica, a faixa sem ninguém também some.
  - Com `todos`, tudo aparece, como hoje.
- **A linha do estado**, como no mockup: a etiqueta; "Publicada em 28/11. Dezembro de 2026." (o mês por extenso entra depois da frase de hoje); e, à direita, o ícone do cadastro com "Só os dias com escalados" ou "Todos os dias do mês", mais " · todos os militares no documento" ou " · só os escalados no documento".
- **O botão "Gerar PDF"** do mockup entra com a 6.161. Aqui ele não existe, e isso vai na lista de desvios.
- **A tela de montagem** (Escala do mês da Confecção) não muda.
- **Fidelidade:** máxima ao mockup. Todo desvio vai na lista do resumo.

## Review Focus

1. **"Só os dias com escalados" num mês sem nenhum escalado:** a tela diz "Nenhum dia com escalado neste mês." e não fica em branco.
2. **Faixa só com `semPosto`:** ela conta como faixa com serviço e fica.
3. **Escala adaptada de outra unidade (6.98.4):** valem os campos da escala que a leitura monta, o `id` da rota.
4. **Título vazio:** não acontece, porque `DadosEscala` exige o título. Se vier vazio, a tela usa o `nome`.
5. **Retificada e remessada:** a linha do estado continua com a frase de hoje, mais o mês e o cadastro.

---

### Task 1: os campos na leitura

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts`. Acrescentar `documento?: { titulo: string; militares: MilitaresDoc; dias: DiasDoc }` em `EscalaDoMes`. Só a leitura da Visualização o preenche.
- Modify: `apps/api/src/escala/visualizacao-rotas.ts`, na rota `/visualizacao/escalas/:id/mes/:mes`.
- Test: no teste já existente da rota (`grep -rl "visualizacao/escalas" apps/api/test`). Se não houver, criar `apps/api/test/escala-aberta-cadastro.test.ts`.

- [ ] **Step 1:** escrever o teste falhando. Uma escala com `titulo 'ESCALA DEFENSORIA PÚBLICA'`, `militares_doc 'escalados'` e `dias_doc 'com_escalados'` devolve `documento` com esses três valores.
- [ ] **Step 2:** rodar o teste. Esperado: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar o teste. Esperado: PASS.
- [ ] **Step 5:** commit `6.160: a leitura da escala aberta traz o cadastro do documento`.

### Task 2: a tela obedece

**Files:**
- Modify: `pacotes/contratos/src/escala-do-mes.ts`, com `export function diasDoDocumento(dias: DiaDaEscala[], regra: DiasDoc): DiaDaEscala[]`. A função é pura e fica nos contratos porque o PDF da 6.161 a usa também no servidor.
- Modify: `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx`, no título, na `linhaDoEstado` e na lista de dias.
- Test: `pacotes/contratos/test/dias-do-documento.test.ts` (ou onde os contratos já testam funções) e o teste da tela (`grep -rl "escalas-da-corporacao" apps/web/src/__testes__`).

- [ ] **Step 1: os testes falhando.**
  - `diasDoDocumento` com `com_escalados` tira o dia sem ninguém e, no dia que fica, a faixa vazia. Mantém a faixa só com `semPosto`. Com `todos`, devolve a lista igual.
  - A tela mostra o título do cadastro como `heading`.
  - A linha do estado traz "Dezembro de 2026" e "Só os dias com escalados · todos os militares no documento".
  - Com `com_escalados`, o dia 8 sem escalado não aparece.
  - Num mês sem escalados, aparece "Nenhum dia com escalado neste mês.".
- [ ] **Step 2:** rodar os testes. Esperado: FAIL.
- [ ] **Step 3:** implementar, fiel ao mockup: os dias entram em cascata quando o mês muda, e não entram para quem pede menos movimento.
- [ ] **Step 4:** rodar os testes. Esperado: PASS.
- [ ] **Step 5:** commit `6.160: a escala aberta obedece ao cadastro`.

### Task 3: conferência

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` verdes.
- [ ] Fotografar a escala aberta com os dois valores de "Dias no documento" e pôr as fotos lado a lado com o mockup.
- [ ] Resumo à PLANEJAMENTO: a branch `fase6-160-escala-obedece-cadastro` e os desvios do mockup (o "Gerar PDF" fica para a 6.161).
