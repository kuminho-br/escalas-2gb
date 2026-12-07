# 6.136: o detalhe do próximo serviço e o encaixe ao arrastar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas peças de "game feel", com o som e a vibração que as duas usam:
- **Item 150, forma B:** na tela inicial, a placa de "Seus próximos serviços" abre o detalhe do serviço num painel logo abaixo das placas.
- **Item 155:** o encaixe ao arrastar na Confecção de escalas. Foi aprovado em 02/12 na Tela inicial v4 e nunca foi feito.

**Architecture:** sem migração e sem mudar a API. Tudo o que o painel mostra já vem em `MeuServico` (`pacotes/contratos/src/visualizacao.ts:12-31`).
- **Item 150:** `apps/web/src/componentes/inicio/ProximosServicos.tsx`, com um componente novo, `DetalheDoServico.tsx`, ao lado, e as funções de texto em `apps/web/src/lib/proximos-servicos.ts`.
- **Item 155:** um módulo novo em `apps/web/src/lib/sensacao.ts`, com o som, a vibração e a preferência, e as animações nos pontos de soltar da Confecção de escalas. Ache esses pontos com `git grep -n "onDrop" apps/web/src/componentes`: a Escala do mês, o Efetivo por dia e a Grade.
- **A chave "Som e vibração"** fica na aba Preferências de Configurações (`apps/web/src/routes/_app/configuracoes.tsx`).

**Tech Stack:** React, Web Audio API, `navigator.vibrate`, CSS, Vitest.

**Spec:**
- **Itens 150 e 155** do pool da VALIDAÇÃO, enviados em 07/12.
- **Mockup aprovado do 150 (quase gabarito):** `docs/telas/refatoracao/proximo-servico/index.html`, forma B. Entra na main pelo PR #497.
- **Mockup do 155:** `docs/telas/refatoracao/inicio-v4/index.html`, na seção "O encaixe ao arrastar" (com a demonstração, linhas ~94–103) e na lista do game feel aprovado (linha ~161).
- **Linhas de 02/12 e de 06/12** em `docs/decisoes.md`.

## Global Constraints

**150, forma B:**
- **A placa vira botão** e abre um painel logo abaixo das placas, com o bico apontando para ela.
  - Outra placa troca o conteúdo.
  - A mesma placa, ou Esc, fecha o painel e devolve o foco à placa.
- **O painel mostra:**
  - o dia, o horário e o turno;
  - o serviço com a cor dele;
  - o estado: Publicada, Prévia ou "Escala em retificação";
  - a escala acima da guarnição;
  - a "Guarnição" com o nome, cada militar com a função, e "Você" no lugar da pessoa;
  - sem guarnição: "Guarnição · A definir".
- **Não mostra viatura nem local.**
- **O game feel da forma B,** pela prancha. Nada anima para quem pede menos movimento (`prefers-reduced-motion`).

**155, o encaixe:**
- **Encaixe:** um quique e um anel verde na vaga.
- **Recusa:** a vaga treme, a placa volta e a tela diz o motivo. A regra é a que já existe ("não cabe nesta vaga", com o motivo); nada de regra nova.
- **Tempo:** menos de meio segundo. Nada anima para quem pede menos movimento.
- **Não entram:** os números que rolam, a tela de "Escala publicada", as sequências e as insígnias (negados em 02/12).
- **Já existem e ficam:** o carimbo, a volta do módulo e a placa acesa.
- **O "botão com peso"** (aprovado em 02/12) é conferido. Se não existir, entra aqui, pela demonstração do mockup.

**Som e vibração:**
- Não existem hoje no site; entram aqui.
- A chave "Som e vibração" fica nas Preferências, desligada de início.
- O som serve ao encaixe, à recusa e ao abrir do painel do 150.

**Decisões leves minhas:**
- **A chave vale para o aparelho** (guardada no navegador), não para a conta: o som é coisa do aparelho, e assim não precisa de migração. O texto embaixo da chave diz "Vale para este aparelho.".
- **O som** é gerado pela Web Audio API, sem arquivo de áudio: um toque curto e grave no encaixe, e dois toques descendentes na recusa. O volume é baixo.
- **A vibração** usa `navigator.vibrate` onde houver (10 ms no encaixe, 30-20-30 na recusa). Onde não houver, nada acontece, sem erro.
- **Com a chave desligada,** nada toca e nada vibra; as animações continuam, porque seguem só o "menos movimento" do sistema.

**Mockup quase gabarito:** fidelidade máxima, com cada desvio listado e a razão dele. Ative a skill de design front-end.

**Dados:** nada pessoal nos testes; nomes fictícios.

## Review Focus

1. **O painel aberto e a lista que se atualiza** (um serviço passa ou some): o painel fecha sem erro, ou mostra o serviço certo, e nunca mostra o de outra placa. O teste fica na Task 1.
2. **Teclado:** Tab chega à placa, Enter abre, Esc fecha e o foco volta à mesma placa. Com dois painéis seguidos (outra placa), o foco fica na placa nova. O teste fica na Task 1.
3. **"Menos movimento" ligado no sistema:** nenhuma animação nova roda, e o encaixe e a recusa continuam funcionando, com o motivo na tela. O teste fica na Task 2.
4. **A chave desligada (o começo):** nenhum `AudioContext` é criado, e `navigator.vibrate` não é chamado. O teste fica na Task 2.
5. **A recusa pela API depois de soltar** (o servidor recusa o que a tela aceitou): a placa volta, e a vaga treme com o motivo do servidor. O teste fica na Task 2.

---

### Task 1: O detalhe do próximo serviço

**Files:**
- Create: `apps/web/src/componentes/inicio/DetalheDoServico.tsx`
- Modify: `ProximosServicos.tsx` e `apps/web/src/lib/proximos-servicos.ts`
- Test: `apps/web/src/__testes__/detalhe-do-proximo-servico.test.tsx`

- [ ] **Step 1: Os testes que falham.**
  - `tocar na placa abre o painel com o dia, o horário, o turno, o serviço e o estado`;
  - `a guarnição lista a função de cada um e "Você" no lugar da pessoa`;
  - `sem guarnição: "Guarnição · A definir"`;
  - `outra placa troca o conteúdo; a mesma placa fecha`;
  - Review Focus 1 e 2.
- [ ] **Step 2:** Rode `pnpm --filter web test -- detalhe-do-proximo-servico`. Esperado: FALHA.
- [ ] **Step 3: Implemente pelo mockup da forma B.**
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.136: o detalhe do próximo serviço`.

### Task 2: O som, a vibração e o encaixe

**Files:**
- Create: `apps/web/src/lib/sensacao.ts`
- Modify: os pontos de soltar da Confecção de escalas e a aba Preferências
- Test: `apps/web/src/__testes__/encaixe-ao-arrastar.test.tsx` e `apps/web/src/__testes__/som-e-vibracao.test.ts`

**Interfaces:**
- Produces:
  - `somEVibracaoLigados(): boolean`;
  - `ligarSomEVibracao(ligado: boolean): void`;
  - `sentir(tipo: 'encaixe' | 'recusa' | 'abrir'): void`, que não faz nada com a chave desligada.

- [ ] **Step 1: Os testes que falham.**
  - `soltar numa vaga que aceita marca o encaixe`;
  - `soltar numa vaga que recusa: a vaga treme, a placa volta e o motivo aparece`;
  - `a chave começa desligada e fica guardada no aparelho`;
  - Review Focus 3, 4 e 5.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3: Implemente.**
  - As animações são CSS, com `@media (prefers-reduced-motion: reduce)` desligando-as.
  - O painel do 150 chama `sentir('abrir')`.
  - Confira o "botão com peso"; se faltar, faça-o pela demonstração.
- [ ] **Step 4:** Rode e rode `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.136: o encaixe ao arrastar, com som e vibração`.

### Task 3: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px:
  - abra o detalhe de duas placas;
  - arraste um militar para uma vaga que aceita e para uma que recusa;
  - fotografe ao lado dos mockups.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO, com os desvios dos mockups e o que foi feito do "botão com peso".
