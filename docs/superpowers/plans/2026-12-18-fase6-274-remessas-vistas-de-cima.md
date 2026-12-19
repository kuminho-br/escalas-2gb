# 6.274 — As remessas vistas de cima (Escalas da corporação): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Ative também frontend-design:frontend-design.

**Goal:** Em Escalas da corporação, num mês já terminado, a unidade de cima vê quantas escalas da unidade do filtro (e das de baixo) já foram remessadas, quantas faltam e até quando. Um filtro mostra só as que faltam.

**Architecture:** A conta é feita no site, sobre a lista que a tela já recebe (`GET /visualizacao/escalas/:mes`). A rota só ganha um campo por escala, o prazo da remessa, lido numa consulta só para todas as unidades da lista (`parametroEmVigorDasUnidades`). A etiqueta "Não publicada" marca a prévia depois do fim do mês.

**Tech Stack:** Hono, zod (`pacotes/contratos`), React com TanStack Router/Query e Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-remessa-e-escala-executada-design.md`, seção 6 e "Decisões minhas" 7.

## Global Constraints

- **Depende da 6.273**, mesclada: precisa do parâmetro `REMESSA_DIA_LIMITE` e do estado "remessada" alcançável. Branch `fase6-274-remessas-vistas-de-cima`, a partir da origin/main com a 6.273.
- **Sem migração e sem rota nova.**
- **"O mês terminou" na lista** é a data de hoje (Recife) a partir do dia 1º do mês seguinte (`hojeRecife() >= somarMeses(mes,1)+'-01'`). Não há consulta por escala do fim do último turno: essa conta precisa vale só no botão da 6.273. Isso é decisão da PLANEJAMENTO, para não pesar na lista.
- **O prazo do resumo** é o menor `prazoDaRemessa` entre as escalas contadas. Como o parâmetro é herdado de cima, no comum todas têm o mesmo.
- **Arquivos da DESENVOLVIMENTO em paralelo:**
  - a 6.266 mexe em `escala/efetivo-da-corporacao.ts` e em `routes/_app/efetivo-da-corporacao.tsx`, mas não nesta tela;
  - a 6.267 mexe em `escala/alocacoes.ts` e em `contratos/escala-do-mes.ts`;
  - aqui só se tocam `contratos/visualizacao.ts` (o tipo `EscalaVisivel`), `escala/visualizacao-rotas.ts` (a rota da lista, linhas 133-157), `routes/_app/escalas-da-corporacao.tsx` e `componentes/visualizacao/EtiquetaDoEstado.tsx`.
- Nomes fictícios. `pnpm test && pnpm typecheck && pnpm build:vercel` antes de enviar.

## Review Focus

1. **Sem filtro de unidade** ("Todas as unidades"), a conta vale para toda a lista que a conta vê. A prévia de outras unidades que a conta não vê não entra, porque a lista já não a traz.
2. **A escala que desce para a unidade de baixo** conta uma vez por unidade (uma linha da lista por unidade). O teste usa duas unidades.
3. **Mês corrente ou futuro:** a linha do resumo e o filtro não aparecem.
4. **Tudo remessado:** a linha diz "Remessadas: 8 de 8", sem "faltam", e o filtro some.
5. **O filtro ligado e a troca de mês:** trocar o mês desliga o filtro, para não abrir um mês corrente com a lista vazia.

---

### Task 1: O prazo na lista das escalas

**Files:**
- Modify: `pacotes/contratos/src/visualizacao.ts:12`, onde `EscalaVisivel` ganha `prazoDaRemessa: string` (`'aaaa-mm-dd'`).
- Modify: `apps/api/src/escala/visualizacao-rotas.ts:133-157`.
- Test: `apps/api/test/visualizacao-escalas.test.ts`, ou o teste que já cobre a rota da lista (procure por `/visualizacao/escalas/`).

**Interfaces:**
- Consumes: `parametroEmVigorDasUnidades(c, unidadeIds, 'REMESSA_DIA_LIMITE', mes)` (`cadastros/configuracoes.ts:81`) e `somarMeses`.
- Produces: cada item de `GET /api/visualizacao/escalas/:mes` traz `prazoDaRemessa`, que é o dia N do mês seguinte, com N vindo do parâmetro da unidade da linha (o padrão é 5).

- [ ] **Step 1: Escreva o teste que falha.** `lista traz o prazo da remessa por unidade`:
  - a unidade A não tem parâmetro, e a lista dá `prazoDaRemessa = '<mês+1>-05'`;
  - a unidade B tem `REMESSA_DIA_LIMITE = 7` em vigor, e a lista dá `'<mês+1>-07'`;
  - o número de consultas da rota cresce em 1, e não em uma por escala. Use o contador de consultas dos testes de tráfego, se houver; senão, confira pelo código.
- [ ] **Step 2: Rode e veja falhar.** `pnpm --filter api test visualizacao-escalas` deve falhar porque o campo não existe.
- [ ] **Step 3: Implemente.** Depois do filtro `pode`, uma chamada a `parametroEmVigorDasUnidades` com as unidades distintas da `lista` monta o campo. Com a lista vazia, não chame.
- [ ] **Step 4: Rode e veja passar.** `pnpm --filter api test visualizacao-escalas so-consulta isolamento-entre-unidades` deve passar.
- [ ] **Step 5: Commit.** `escalas da corporação: o prazo da remessa na lista (6.274)`.

### Task 2: O resumo, o filtro e a etiqueta "Não publicada"

**Files:**
- Create: `apps/web/src/lib/remessas.ts`, com a função pura da conta.
- Modify: `apps/web/src/routes/_app/escalas-da-corporacao.tsx`.
- Modify: `apps/web/src/componentes/visualizacao/EtiquetaDoEstado.tsx`, que ganha a prop opcional `naoPublicada?: boolean`.
- Test: `apps/web/src/__testes__/remessas-vistas-de-cima.test.tsx` e o que já existe em `escalas-da-corporacao.test.tsx`.

**Interfaces:**
- Produces:
  ```ts
  export type ResumoDasRemessas = { total: number; remessadas: number; faltam: number; prazo: string | null };
  /** null quando o mês ainda não terminou (hoje < dia 1º do mês seguinte) ou a lista está vazia. */
  export function resumoDasRemessas(escalas: EscalaVisivel[], mes: string, hoje: string): ResumoDasRemessas | null;
  export function textoDoResumo(r: ResumoDasRemessas, hoje: string): { texto: string; atrasado: boolean };
  ```
- Textos (com `dd/mm` de `diaEMesBr`):
  - `"Remessadas: 5 de 8 · faltam 3 (prazo 05/01)"`;
  - tudo remessado: `"Remessadas: 8 de 8"`;
  - `atrasado` quando `hoje > prazo` e `faltam > 0`;
  - filtro: o checkbox "Só as que faltam remessar".
- A etiqueta "Não publicada" (`tipo="falta"`) vai no lugar de "Prévia" quando o mês terminou e o estado é `previa`.

- [ ] **Step 1: Escreva os testes que falham.**
  - `resumoDasRemessas conta por linha`: com 1 remessada, 1 publicada, 1 prévia e a mesma escala em duas unidades (uma remessada e a outra retificada), o resultado é `{ total: 5, remessadas: 2, faltam: 3 }`.
  - `null antes do fim do mês`: com `hoje` no último dia do mês, o resultado é `null`.
  - `prazo é o menor`: com 05 e 07, `prazo` é `'…-05'`.
  - `texto e atraso`: no dia 6, `atrasado: true`; com tudo remessado, o texto não tem "faltam".
  - Na tela: com o mês passado, o filtro de unidade escolhido e o resumo visível, ligar "Só as que faltam remessar" esconde as remessadas; a prévia mostra "Não publicada"; trocar de mês desliga o filtro.
  - Na tela: com o mês corrente, não há resumo nem checkbox.
- [ ] **Step 2: Rode e veja falhar.** `pnpm --filter web test remessas-vistas-de-cima` deve falhar.
- [ ] **Step 3: Implemente.**
  - A conta vem de `aMostrar`, a lista já filtrada pela unidade.
  - A linha do resumo vai logo abaixo dos campos Mês e Escalas da unidade, com o checkbox ao lado, e no tom de atenção quando `atrasado`.
  - O filtro esconde `estado === 'remessada'`.
  - Use `hojeRecife` do site, se houver; senão, a data local de Recife que a tela já usa em `mesAtual`.
- [ ] **Step 4: Rode e veja passar.** `pnpm --filter web test remessas-vistas-de-cima escalas-da-corporacao` deve passar.
- [ ] **Step 5: Commit.** `escalas da corporação: remessadas e faltam no mês terminado (6.274)`.

### Task 3: Documentação

**Files:**
- Modify: `docs/negocio/regras/estados-e-visualizacao.md`: a RN-177 ganha a frase da vista de cima. É a lista de Escalas da corporação: a conta por unidade, a prévia depois do fim do mês como "Não publicada" e o prazo como aviso.
- Modify: `docs/telas/remessa-da-escala.md`, criado na 6.273, que ganha a seção "Vista de cima".
- Modify: `docs/decisoes.md`: uma linha só se houver decisão nova. A conta sem o rascunho e o "menor prazo" são da PLANEJAMENTO e ficam no texto da RN.

- [ ] **Step 1: Escreva.**
- [ ] **Step 2: Commit.** `remessas vistas de cima: documentação (6.274)`.

### Fechamento

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` deve passar.
- [ ] Revisão (Opus medium, com o model explícito) com o Review Focus.
- [ ] Push e o resumo nas 8 partes para a PLANEJAMENTO, com o roteiro para a VALIDAÇÃO.
