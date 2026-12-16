# 6.222: a tela inicial sem as missões de vagas e de telefone e sem a Gestão à vista — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pedido do usuário de 15/12: tirar da tela inicial as missões automáticas "Preencher as vagas vazias de <mês>" e "Atualizar o telefone na ficha", e o bloco "Gestão à vista". Ficam as missões automáticas "Aprovar a permuta nº N" e "Ler a instrução …", e as missões cadastradas.

**Architecture:** Isto é remover código, sem mudar o que fica. Na API:
- `missoesAutomaticas` deixa de calcular as vagas e o telefone;
- a rota `GET /api/inicio/gestao-a-vista` sai;
- `vagasDaUnidadeNoMes`, que montava a Escala do mês de todas as escalas, nos dois meses, a cada abertura da tela inicial, sai com as duas. É também um corte de tráfego do banco.

No site saem o componente, as consultas, os textos e o CSS.

**Tech Stack:** Hono, React + TanStack Query, zod, Vitest.

**Spec:** as palavras do usuário (15/12): "remova esse missões automáticas de preenchimento de vagas de escalas, deixe apenas aquelas que avisam permutas pendentes e outras". Na lista que ele recebeu, escolheu manter "Aprovar a permuta" e "Ler a instrução". Também disse: "remova também o bloco de gestão à vista, não quero". Regras: RN-145 (a tela inicial v5) em `docs/negocio/regras/sistema-e-interface.md`, e a 6.102.4 (as missões automáticas).

## Global Constraints

- **Ficam como estão:**
  - as missões automáticas de permuta (quem tem gestão na unidade) e de instrução (todo militar);
  - as missões cadastradas;
  - a contagem do selo de "Missões", que passa a contar só o que fica;
  - o resto da tela inicial.
- **O espaço que a Gestão à vista ocupava fecha.** Não entra nada no lugar e nenhum outro bloco muda de tamanho, a não ser para ocupar o espaço como a grade de colunas já faz.
- **Sai o que só servia ao que foi tirado:**
  - na API: `vagasDoMes`, `vagasDaUnidadeNoMes`, `gestao-a-vista.ts` e a rota;
  - nos contratos: os tipos `'vagas'` e `'telefone'` de `MissaoAutomatica` e os tipos da Gestão à vista em `pacotes/contratos/src/inicio.ts`;
  - no site: `GestaoAVista.tsx`, a consulta em `api/inicio.ts`, o CSS, a entrada em `chegada.ts`, o comentário em `lib/modulos.ts:162`, e os ramos `vagas` e `telefone` de `lib/missoes.ts`;
  - a barra de progresso da missão de vagas, se só ela a usava.

  O que outra tela ainda usa fica. Nos comentários de `escala/visualizacao-rotas.ts:86` e `instrucoes/painel.ts:19` sai a menção à Gestão à vista; o código não muda.
- Sem migração.
- **Arquivos de outras entregas abertas:**
  - da 6.219 (DESENVOLVIMENTO 2), `grade/` e `efetivo/` da API: não tocar;
  - da 6.221 (DESENVOLVIMENTO), `escala/elegibilidade.ts`, `EscolherMilitar.tsx` e `TrocarServico.tsx`: não tocar;
  - em `escala/visualizacao-rotas.ts`, só a linha do comentário.

## Review Focus

1. **O selo de "Missões"** conta exatamente as que aparecem: as cadastradas, as de permuta e as de instrução.
2. **A tela inicial sem nível de acesso nenhum** (o militar comum) continua com as missões de instrução.
3. **O Laboratório**, fechado mas com os testes que o abrem por injeção, não quebra sem a Gestão à vista.
4. **Um endereço ou uma aba antiga que ainda chame `/api/inicio/gestao-a-vista`** recebe 404, e a tela não mostra erro: o site novo não chama.

### Task 1: Saem as missões de vagas e de telefone

**Files:**
- Modify: `apps/api/src/missoes/automaticas.ts`, `pacotes/contratos/src` (o tipo `MissaoAutomatica`) e `apps/web/src/lib/missoes.ts`
- Test: o teste das missões automáticas (API) e o do cartão de Missões (site). Saem os casos de vagas e de telefone. Entra `as automáticas são só as de permuta e de instrução`.

- [ ] **Step 1:** Escreva os testes novos. Esperado: FAIL.
- [ ] **Step 2:** Remova.
- [ ] **Step 3:** Rode os testes das missões, `inicio-v4`, `inicio-v5` e `mosaico-da-inicial`. Esperado: PASS.
- [ ] **Step 4:** Faça o commit: `6.222: as missões automáticas ficam só as de permuta e de instrução`.

### Task 2: Sai a Gestão à vista

**Files:**
- Delete: `apps/api/src/inicio/gestao-a-vista.ts`, `apps/web/src/componentes/inicio/GestaoAVista.tsx` e `apps/web/src/__testes__/gestao-a-vista.test.tsx`
- Modify: `apps/api/src/inicio/rotas.ts` (sem rotas restantes, o arquivo sai e o registro dele também), `TelaInicial.tsx`, `chegada.ts`, `api/inicio.ts`, `estilo.css`, `pacotes/contratos/src/inicio.ts`, os comentários citados
- Test: `inicio-v4`/`inicio-v5`, onde a Gestão à vista não aparece, e um teste de API para a rota que responde 404

- [ ] **Step 1:** Escreva os testes. Esperado: FAIL.
- [ ] **Step 2:** Remova.
- [ ] **Step 3:** Rode os testes da inicial (`inicio*`, `mosaico-da-inicial`, `acessos-da-inicial`, `tela-inicial-clara`, `tema-escuro`), `laboratorio*`, as guardas, o tsc e o `pnpm build:vercel`. Esperado: PASS.
- [ ] **Step 4:** Faça o commit: `6.222: sai a Gestão à vista da tela inicial`.

### Task 3: A regra e a decisão

**Files:**
- `docs/negocio/regras/sistema-e-interface.md`: a RN-145, sem a Gestão à vista, e a regra das missões automáticas (procure "automáticas" nas regras), só com permuta e instrução. Tudo no texto, sem adendo.
- `docs/decisoes.md`: uma linha de 15/12. "Tela inicial: saem as missões automáticas de vagas vazias e de telefone na ficha (ficam as de permuta e de instrução) e o bloco Gestão à vista (pedido do usuário)", com o "Onde está": Entrega 6.222; RN-145.
- O manual e a Ajuda, se citarem a Gestão à vista ou essas missões: `docs/manual` e `apps/api/src/ajuda/textos-iniciais.ts`.

- [ ] **Step 1:** Escreva e rode os guardas e as varreduras.
- [ ] **Step 2:** Faça o commit: `6.222: a regra da tela inicial sem a Gestão à vista`.

## Roteiro para a VALIDAÇÃO

1. Tela inicial com nível de cadastro:
   - sem "Preencher as vagas vazias…";
   - sem o bloco "Gestão à vista";
   - o selo de Missões conta só o que aparece.
2. Com uma permuta aguardando, aparece "Aprovar a permuta nº N".
3. Com uma instrução não lida, aparece "Ler a instrução …".
4. Sem telefone na ficha, não aparece mais a missão do telefone.
