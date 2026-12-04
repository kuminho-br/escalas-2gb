# 6.111: unidades de baixo na Grade, equipes alinhadas e a escala de lá em rascunho — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Grade de uma unidade pode mostrar e editar os militares das unidades de baixo, agrupados por unidade ou por equipe; a unidade de cima marca uma vez em que dia cada equipe do Pronto trabalha, e isso desce como as outras configurações de equipe; e o serviço de outra unidade leva a marca "em rascunho" quando a escala de lá não está publicada.

**Architecture:**
- **Banco:** a migração `0077_ancora_do_ciclo.sql` (use o próximo número livre) cria `ancora_do_ciclo (id, unidade_id, posicao int, data date, definida_por, definida_em)`: "a equipe da posição P trabalha no dia D". Uma por unidade (a mais nova vale). Entra no assunto de trava das equipes (6.98).
- **API:**
  - `montarGradeDoMes` ganha `opcoes.abaixo?: boolean` e `opcoes.agrupar?: 'unidade' | 'equipe'`. Com `abaixo`, entram os lotados nas unidades de baixo, com os serviços lançados pela unidade deles; cada linha leva `unidadeId` e `unidadeSigla`.
  - O painel do dia, o lote e as ações da Grade passam a usar a unidade da linha (`linha.unidadeId`) quando ela é de baixo: o serviço é lançado na escala da unidade do militar. Pode quem tem nível na unidade da Grade (a hierarquia: quem pode mais pode menos).
  - A pré-escala acha a equipe do dia 1 pela âncora: a da própria unidade; senão, a da unidade mais próxima acima, se o ciclo for o mesmo (mesmo tamanho e nenhuma equipe desligada pela unidade); senão, o jeito de hoje (pelo mês anterior, `detectarEquipeInicial`).
  - O bloco `deOutraUnidade` ganha `emRascunho: boolean`.
- **Site:** o botão "Unidades de baixo" e a troca "Por unidade | Por equipe" na Grade; a âncora na tela das equipes; a marca "em rascunho".

**Tech Stack:** Hono + Postgres (PGlite nos testes), React + TanStack Query, zod em `pacotes/contratos`, Vitest.

**Spec:** itens 119 e 118 do pool da VALIDAÇÃO (grupo J), decisões do usuário de 2 e 3/12/2026 em `docs/decisoes.md`; linha 6.111 do roadmap; `docs/ideias/heranca-de-configuracoes.md` (a trava por assunto, 6.98); a regra da 6.104 (o poder da competência sobe e não desce).

## Global Constraints

**Unidades de baixo (119, decisão de 2/12):**
- A Grade ganha o botão "Unidades de baixo" (ver ou esconder). Ligado, entram os militares lotados nas unidades subordinadas, com os serviços deles. Desligado por padrão. O navegador lembra a escolha por unidade.
- Eles não passam por "militar de outra unidade": o externo é só para quem está fora da cadeia de baixo.
- De cima também edita (quem pode mais pode menos): quem tem nível de acesso na unidade da Grade escala os militares de baixo, na escala da unidade deles.
- Dois agrupamentos, com um botão para trocar: "Por unidade" (um grupo por seção, grupamento ou diretoria, na ordem da árvore, com a própria unidade primeiro) e "Por equipe" (os grupos de equipe de hoje, juntando as unidades).
- Visto na DivOp, que vinha vazia: a DivOp sem lotados próprios, com o botão ligado, mostra as seções.

**Equipes alinhadas (opção A, confirmada em 3/12):**
- A unidade de cima marca uma vez em que dia cada equipe trabalha (ex.: "Alfa trabalha em 1/12/2026"). Guarda-se uma âncora (a posição da equipe no ciclo e a data); as outras equipes seguem o ciclo.
- Isso desce como as outras configurações de equipe, com trava (a trava do assunto das equipes, 6.98).
- A seção que mudou o tamanho do ciclo ou desligou uma equipe tem a sua própria âncora: a de cima não vale para ela (a tela diz "Esta seção tem um ciclo diferente: marque em que dia uma equipe trabalha.").
- Sem âncora que valha, fica o jeito de hoje (a equipe do dia 1 pelo mês anterior, ou "escolha a equipe do dia 1").
- Quem marca: o gestor da unidade (como as outras configurações de equipe).

**A escala de lá em rascunho (118, decisão de 3/12):** o serviço de outra unidade aparece sempre (como já aparece, 6.96), e a marca diz "em rascunho" quando a escala de lá não está publicada (estado rascunho ou prévia). A dica e o painel também dizem "em rascunho".

**Limites:** com o botão desligado, a Grade faz as mesmas consultas de hoje (o teste de contagem não muda). Ligado, no máximo +3 consultas, sem consulta por unidade de baixo.

**Dados:** nenhum dado pessoal real; matrículas de teste no padrão de cada arquivo, nunca `990xxx-x`.

## Review Focus

1. **O militar de baixo escalado pela Grade de cima:** a alocação fica com `unidade_id` da unidade dele, na escala dela, e aparece igual na Grade da seção. O teste fica na Task 2.
2. **Quem tem nível só na seção abre a Grade de cima** (pela navegação): não edita os militares das outras seções. O teste fica na Task 2.
3. **Âncora da DivOp e seção com ciclo de 3 equipes:** a seção não usa a âncora de cima e pede a sua. O teste fica na Task 3.
4. **Âncora no meio do mês anterior:** a equipe do dia 1 sai certa pelo ciclo (a conta é por dias corridos, com módulo positivo para datas antes da âncora). O teste fica na Task 3.
5. **Serviço de outra unidade em prévia:** aparece com "em rascunho"; publicada: sem a marca. O teste fica na Task 4.

---

### Task 1: As unidades de baixo na API da Grade

**Files:** Modify `apps/api/src/grade/grade.ts`, `apps/api/src/grade/rotas.ts`, `pacotes/contratos/src/grade.ts`. Test `apps/api/test/grade-unidades-de-baixo.test.ts`.

**Interfaces:**
- Produces: `GET /unidades/:u/grade?mes=&abaixo=1&agrupar=unidade|equipe`; `LinhaDaGrade.unidadeId: string` e `unidadeSigla: string` (em toda linha; a da própria unidade também); `GrupoDaGrade.chave` ganha `'unidade:{id}'` no agrupamento por unidade.

- [ ] **Step 1:** Testes que falham: a DivOp sem lotados, com `abaixo=1&agrupar=unidade`, devolve um grupo por seção, na ordem da árvore, com os serviços de cada um; `agrupar=equipe` junta as seções nos grupos de equipe; sem `abaixo`, nada muda e o número de consultas é o de hoje; com `abaixo`, no máximo +3; um militar de baixo trazido como externo para a unidade de cima aparece só uma vez.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `pnpm --filter api test -- grade`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.111: a Grade com as unidades de baixo"`

### Task 2: Editar de cima

**Files:** Modify o painel do dia (`apps/api/src/grade/dia.ts`), o lote (`apps/api/src/escala/lote.ts`), as rotas de escalar e remover que recebem a unidade, e o site (`routes/_app/grade.tsx`, `PainelDoDia.tsx`). Test `apps/api/test/grade-editar-de-cima.test.ts`.

- [ ] **Step 1:** Testes que falham: o gestor da DivOp escala no painel do dia um militar da 1ª SB no Pronto da 1ª SB (a alocação tem a unidade e a escala da 1ª SB); o auxiliar só da 2ª SB, abrindo a Grade da DivOp com o botão ligado, recebe 403 ao escalar alguém da 1ª SB; o lote de cima escala a linha de baixo na unidade dela.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente: as chamadas do site passam a unidade da linha; a API confere o nível na unidade da linha (`temPapel` já aceita nível acima).
- [ ] **Step 4:** Rode `pnpm --filter api test -- grade lote escala`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.111: de cima também edita"`

### Task 3: A âncora do ciclo

**Files:** Create `apps/api/banco/migracoes/0077_ancora_do_ciclo.sql`. Modify `apps/api/src/cadastros/equipes.ts`, `apps/api/src/escala/pre-escala.ts`, `apps/api/src/travas/` (o assunto das equipes), contratos, a tela das equipes no site. Test `apps/api/test/ancora-do-ciclo.test.ts`, o teste web das equipes.

**Interfaces:**
- Produces: `GET/PUT /unidades/:u/ancora-do-ciclo` (`{ posicao: number; data: string }`, só o gestor, respeitando a trava); `ancoraQueVale(c, unidadeId, mes): Promise<{ posicao: number; data: string; deUnidade: string } | { cicloDiferente: true } | null>`; e, no domínio, `equipeNoDia(ancora: { posicao: number; data: string }, data: string, tamanho: number): number` (a posição).

- [ ] **Step 1:** Testes que falham: âncora da DivOp "posição 1 em 2026-12-01" com ciclo de 4: a 1ª SB tem a posição 1 em 01/12, 2 em 02/12, 1 em 05/12 e 4 em 30/11; a seção com ciclo de 3 recebe `cicloDiferente`; a seção que desligou uma equipe também; a própria âncora vence a de cima; com a trava da DivOp ligada, a seção não grava a sua (a frase da trava de hoje); sem âncora nenhuma, a pré-escala faz como hoje.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente; na tela das equipes, "Em que dia trabalha a equipe {nome}?" com a data e a frase de quando vem de cima ("Vem da DivOp: Alfa trabalha em 01/12/2026.").
- [ ] **Step 4:** Rode `pnpm --filter api test -- ancora pre-escala equipes travas` e o teste web. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.111: a âncora do ciclo desce da unidade de cima"`

### Task 4: A marca "em rascunho" e os botões da Grade

**Files:** Modify `apps/api/src/grade/grade.ts` (o `emRascunho`), `CelulaDaGrade.tsx`, `PainelDoDia.tsx`, `routes/_app/grade.tsx`, `LegendaDaGrade.tsx`. Test `apps/api/test/grade-outras-unidades.test.ts`, `apps/web/src/__testes__/grade-unidades-de-baixo.test.tsx`.

- [ ] **Step 1:** Testes que falham: o bloco de outra unidade com a escala de lá em rascunho e em prévia traz `emRascunho: true`; publicada, `false`; a célula e a dica dizem "em rascunho"; o botão "Unidades de baixo" liga e desliga e é lembrado; "Por unidade | Por equipe" troca os grupos.
- [ ] **Step 2:** Rode e confira que falham.
- [ ] **Step 3:** Implemente (o estado das escalas de lá numa consulta só, junto da janela).
- [ ] **Step 4:** Rode `pnpm --filter api test -- grade` e `pnpm --filter web test -- grade`. Expected: PASS.
- [ ] **Step 5:** Commit. `git commit -am "6.111: os botões das unidades de baixo e a marca em rascunho"`

### Task 5: Verificação e revisão

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: saída 0.
- [ ] **Step 2:** No site local, com dados fictícios: a Grade da DivOp com as seções, por unidade e por equipe, escalando uma seção de cima; a âncora na DivOp e a seção com ciclo diferente; em 1440, 768 e 390 px.
- [ ] **Step 3:** Revisão final no Opus medium; corrija os críticos e importantes, cada um com um teste.
- [ ] **Step 4:** Envie a branch `fase6-111-unidades-de-baixo` à PLANEJAMENTO, com o resumo, os tempos da Grade (com e sem o botão) e as escolhas. Não aplique a migração no banco real.

## Fora desta entrega

- A tela Militares com as unidades de baixo (é a 6.112, que usa esta API).
