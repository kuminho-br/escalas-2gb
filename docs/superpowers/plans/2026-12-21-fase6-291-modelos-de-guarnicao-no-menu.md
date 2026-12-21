# 6.291 — Modelos de guarnição voltam ao menu lateral, como cadastro — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tela: ative também frontend-design:frontend-design.

**Goal:** a lista "Modelos de guarnição" sai da aba de Configurações da escala e volta a ser um item do menu lateral da Confecção de escalas, no grupo dos cadastros, entre Turnos e Escalas. O endereço `/guarnicoes` volta a ser o da lista, e `/guarnicoes/:id` o da ficha. Os endereços de hoje levam ao lugar novo, e os avisos que dizem "Configurações › Modelos de guarnição" passam a dizer o lugar novo.

**Architecture:** só o site. A tela não muda: são os componentes que já existem (`ListaDeModelos`, `AcoesDosModelos`, `AvisoDeTrava assunto="guarnicoes"` e a ficha de `configuracoes_.modelos-de-guarnicao.$id.tsx`). O que muda:
- as rotas trocam de papel: o que hoje redireciona vira a tela, e o endereço de Configurações passa a redirecionar;
- a aba sai;
- o item entra em `modulos.ts`;
- os textos são corrigidos.

**Tech Stack:** React, TanStack Router (geração da `routeTree.gen.ts` pelo build), Vitest.

**Spec:** item 252 do Pool da validação (decisão do usuário de 21/12/2026).

## Global Constraints

- **Nome do item:** "Modelos de guarnição", no grupo Militares, Turnos, Escalas e Feriados, entre Turnos e Escalas.
- **Quem vê e quem altera não muda.** O item herda a regra de quem vê da aba de hoje, e as permissões continuam dentro dos componentes (`AcoesDosModelos`, a trava `guarnicoes`).
  - A aba ficava em Configurações da escala, que todo usuário do módulo abre (`pe` sem `ve`).
  - Os vizinhos Turnos e Escalas usam `ve: foraDaConsulta`.
  - Decisão: usar `ve: foraDaConsulta`, como os vizinhos do grupo, e registrar isso como provisório. Quem só consulta não montava modelo nem precisava da lista para trabalhar.
- **Endereços:**
  - `/guarnicoes` é a lista e `/guarnicoes/$id` é a ficha;
  - `/configuracoes-da-escala?aba=modelos` redireciona para `/guarnicoes`;
  - `/configuracoes/modelos-de-guarnicao/$id` redireciona para `/guarnicoes/$id`;
  - todos com `replace: true`.
- Nomes fictícios nos testes.

## Review Focus

1. **O módulo aceso no menu**: `modulos.ts:291-292` decide o módulo pelo endereço. `/guarnicoes` e `/guarnicoes/:id` têm de acender a Confecção de escalas, e o item "Modelos de guarnição".
2. **Todo link para o lugar antigo** tem de mudar: `ListaDeModelos.tsx:73` e `:113`, `Matriz.tsx:167`, `Adaptacao.tsx:22` (`FICHA_DE.guarnicoes`) e o "voltar" da ficha (linhas 42 e 77).
3. **A aba `modelos` sai de `ABAS_DA_ESCALA`** (`lib/configuracoes.ts:5`). Só que um link salvo com `?aba=modelos` não pode cair em "Regras" calado: precisa redirecionar.
4. **As travas**: o teste `travas-nas-telas.test.tsx:20` aponta `/configuracoes-da-escala?aba=modelos` e passa a apontar `/guarnicoes`.
5. **As Ocorrências** têm a rota própria `ocorrencias/guarnicoes.tsx`, de outro assunto. Ela não muda e não pode colidir com `/guarnicoes`.

---

### Task 1: as rotas, o menu e a aba

**Files:**
- Modify: `apps/web/src/routes/_app/guarnicoes/index.tsx`. Hoje ele só redireciona, e passa a ser a tela da lista, com `Moldura` e título "Modelos de guarnição". O conteúdo é o que está hoje no `TabsContent value="modelos"` de `configuracoes-da-escala.tsx`, linhas 80-90.
- Modify: `apps/web/src/routes/_app/guarnicoes/$id.tsx`. Passa a ser a ficha: mova para cá o corpo de `configuracoes_.modelos-de-guarnicao.$id.tsx`, com o "voltar" para `/guarnicoes`.
- Modify: `apps/web/src/routes/_app/configuracoes_.modelos-de-guarnicao.$id.tsx`. Vira só o `redirect` para `/guarnicoes/$id`.
- Modify: `apps/web/src/routes/_app/configuracoes-da-escala.tsx`.
  - Sai a seção `{ valor: 'modelos', … }` da linha 62 e o `TabsContent value="modelos"`.
  - Os imports `ListaDeModelos` e `AcoesDosModelos` saem, se não sobrar uso.
  - `beforeLoad`: se `search.aba === 'modelos'`, `throw redirect({ to: '/guarnicoes', replace: true })`. Leia `aba` cru, antes do `validateSearch` filtrar.
- Modify: `apps/web/src/lib/configuracoes.ts:5`. Tire `'modelos'` de `ABAS_DA_ESCALA`.
- Modify: `apps/web/src/lib/modulos.ts`.
  - Entra o item `{ nome: 'Modelos de guarnição', icone: <o ícone que a ficha já usa, ou Shield do lucide>, para: '/guarnicoes', ve: foraDaConsulta }` entre Turnos e Escalas.
  - Nas linhas 291-292, a regra do módulo pelo endereço passa a cobrir `guarnicoes`. O ramo de `configuracoes/modelos-de-guarnicao` só vale para o redirecionamento.
- Modify: os links `ListaDeModelos.tsx:73` e `:113`, `escalas/Matriz.tsx:167` e `Adaptacao.tsx:22`, todos para `/guarnicoes/$id`.
- Test: `apps/web/src/__testes__/guarnicoes.test.tsx` (perto da linha 807), `configuracoes.test.tsx:143`, `configuracoes-gerais.test.tsx:203`, `travas-nas-telas.test.tsx:20` e o teste do menu (procure `'Turnos'` em `__testes__/menu*.test.tsx` ou `modulos*.test.ts`).

**Interfaces:**
- Consumes: `ListaDeModelos({ unidadeId })`, `AcoesDosModelos({ unidadeId })` e `AvisoDeTrava`, sem mudar.
- Produces: as rotas `/guarnicoes` e `/guarnicoes/$id` como telas.

- [ ] **Step 1: Escrever os testes que falham**
  - Menu: `o grupo dos cadastros tem Militares, Turnos, Modelos de guarnição, Escalas e Feriados, nessa ordem`.
  - `abrir /guarnicoes mostra a lista dos modelos com Importar e Novo modelo`, no lugar de hoje, em `guarnicoes.test.tsx`.
  - `/configuracoes-da-escala?aba=modelos leva a /guarnicoes`.
  - `/configuracoes/modelos-de-guarnicao/X leva a /guarnicoes/X`.
  - `as abas de Configurações da escala são Regras do processo, Equipes, Voluntariado, Meta de ativação e Ajuda`, nos dois testes de abas.
  - Na travas-nas-telas, a linha dos modelos aponta `/guarnicoes`.
- [ ] **Step 2: Rodar e ver falhar.** Run: `pnpm --filter web exec vitest run src/__testes__/guarnicoes.test.tsx src/__testes__/configuracoes.test.tsx src/__testes__/configuracoes-gerais.test.tsx src/__testes__/travas-nas-telas.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar as rotas, a aba, o menu e os links**, conforme a lista Files acima. Rode o build do site para regenerar a `routeTree.gen.ts` e confira que ela entra no commit.
- [ ] **Step 4: Rodar e ver passar.** Run: os mesmos testes, mais `src/__testes__/menu*.test.tsx` e `src/__testes__/escalas*.test.tsx`. Expected: PASS.

### Task 2: os avisos e os textos que citam o lugar antigo

**Files:**
- Modify: `apps/web/src/componentes/escalas/Matriz.tsx:185`, que passa de "…Cadastre em Configurações › Modelos de guarnição." para "…Cadastre em Modelos de guarnição, no menu da Confecção.".
- Modify: `apps/web/src/componentes/efetivo-por-dia/EditorDaMeta.tsx:38`, que passa de "Cadastre na aba \"Modelos de guarnição\"." para "Cadastre em Modelos de guarnição, no menu da Confecção.".
- Modify: `docs/negocio/regras/servicos-e-guarnicoes.md:38`, que passa de "Fica em Configurações › Modelos de guarnição" para "Fica em Modelos de guarnição, no menu da Confecção de escalas (6.291)".
- Modify: a ajuda de Configurações da escala. Procure, em `apps/api/src/ajuda/textos-iniciais.ts` e nos textos de ajuda do site, quem cita a aba e corrija. A linha 129 ("Modelos de guarnição: o que cada guarnição leva") fica, se for a lista dos cadastros.
- Rode `git grep -n "Modelos de guarnição" -- apps/web/src apps/api/src` e corrija o que ainda citar a aba ou "Configurações ›". Os documentos históricos de `docs/telas/` não mudam.
- Test: os testes que conferem essas frases. Ajuste a expectativa.

- [ ] **Step 1: Atualizar as expectativas dos testes que citam as frases e ver falhar.**
- [ ] **Step 2: Trocar os textos.**
- [ ] **Step 3: Rodar e ver passar**: os arquivos afetados.
- [ ] **Step 4: Documentação.** Uma linha em `docs/decisoes.md`, de 21/12/2026: "Modelos de guarnição saem de Configurações da escala e voltam ao menu lateral da Confecção, como cadastro, entre Turnos e Escalas; /guarnicoes volta a ser a lista e os endereços antigos levam a ela (item 252); quem só consulta deixa de ver o item, como nos vizinhos (provisório)". "Onde está": a seção Modelos de guarnição de `servicos-e-guarnicoes.md`.
- [ ] **Step 5: Verificação e commit.** Run: `pnpm test && pnpm typecheck && pnpm build:vercel`. Commit: `6.291: Modelos de guarnição voltam ao menu lateral, como cadastro`.

Sem migração e sem API.
