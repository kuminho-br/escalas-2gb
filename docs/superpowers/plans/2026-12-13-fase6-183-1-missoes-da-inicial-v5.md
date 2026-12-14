# 6.183.1: as Missões da tela inicial v5 (a coluna e a tela com duas abas)

> **Para quem executa:** use superpowers:executing-plans. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Telas:** ative também a skill `frontend-design:frontend-design`. Mockup aprovado, quase gabarito: `docs/telas/refatoracao/inicio-v5/index.html`, nas peças "A tela inicial" (só a coluna de missões) e "A tela de Missões".

**Objetivo:** a parte das missões da 6.183 sai antes, numa entrega sem migração, para correr em paralelo com a 6.182.
- A coluna de missões da tela inicial passa a mostrar as pendentes e as cumpridas nas últimas 24 horas e termina em "Ver todas as missões".
- A tela de Missões ganha as abas "Para mim" e "Que cadastrei".

**Spec:** o plano da 6.183, `docs/superpowers/plans/2026-12-13-fase6-183-tela-inicial-v5.md`. Valem, de lá:
- as decisões do usuário 8 e 9, com o período decidido em 13/12;
- a decisão J;
- os textos exatos das missões no Global Constraints;
- a Review Focus;
- a **Tarefa 2** inteira (a API);
- a **Tarefa 4** inteira (a tela de Missões).

**Branch:** `fase6-183-1-missoes-da-inicial-v5`. Sem migração.

## O recorte

- **Da Tarefa 3 da 6.183,** só a coluna de missões (`apps/web/src/componentes/inicio/PainelDeMissoes.tsx`):
  - o título `Missões`, com o losango da contagem;
  - as pendentes, com o selo `Atrasada`;
  - `Cumpridas nas últimas 24 horas`, com o carimbo `Cumprida`;
  - `Ver todas as missões`, que leva a `/missoes`;
  - o link "Acompanhar as que cadastrei", que passa a levar a `/missoes?aba=cadastrei`.
- **Fica para a 6.183:**
  - o fogo da coluna em evidência;
  - as três colunas;
  - os blocos;
  - as Configurações.

  A coluna continua no lugar de hoje, à direita.
- **Não mexa** em `TelaInicial.tsx`, `CartaDoModulo.tsx`, `cartas-da-inicial.ts` nem `fogo.ts`, que são da 6.183. Também não mexa nos arquivos da 6.182, que está com a outra sessão de desenvolvimento: `escala/pre-escala.ts`, `escala/rotas.ts`, `escala/leitura.ts` e `componentes/escala-do-mes/`.

## Tarefas

1. **A Tarefa 2 da 6.183, a API das missões.**
   - Faça como o plano da 6.183 diz, com os testes e as mutações.
   - Commit: `6.183.1: as missões da coluna nas últimas 24 horas e a lista com os filtros`.
2. **A coluna de missões, o recorte acima.**
   - Ajuste `apps/web/src/__testes__/missoes-na-inicial.test.tsx` com os casos `o título Missões com o losango`, `Cumpridas nas últimas 24 horas` e `Ver todas as missões leva à tela`.
   - Commit: `6.183.1: a coluna de missões da tela inicial v5`.
3. **A Tarefa 4 da 6.183, a tela de Missões com as duas abas.**
   - Faça como o plano da 6.183 diz, com a conferência no navegador.
   - Commit: `6.183.1: a tela de Missões, com Para mim e Que cadastrei`.

## Para a VALIDAÇÃO (roteiro, 5 minutos; só dados fictícios)

1. **A coluna de missões, na tela inicial:**
   - mostra `Missões`, com o losango da contagem, as pendentes (as atrasadas com o selo), as `Cumpridas nas últimas 24 horas` e `Ver todas as missões`;
   - uma missão cumprida ontem cedo, há mais de 24 horas, não aparece.
2. **A tela de Missões:**
   - `Ver todas as missões` abre a tela na aba `Para mim`;
   - troque a situação (`Pendentes`, `Atrasadas`, `Cumpridas`, `Todas`) e o período. As contagens mudam;
   - as pendentes filtram pelo prazo, e as cumpridas pela data do cumprimento.
3. **A aba `Que cadastrei`:** é a tela de antes, "Missões que cadastrei".
4. **Nova missão:** aparece para quem pode cadastrar e abre o formulário de sempre.
