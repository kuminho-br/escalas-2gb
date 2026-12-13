# 6.102.8: a busca unificada e as últimas pesquisas

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela:** ativar também a skill `frontend-design:frontend-design`.

**Objetivo:** a busca da tela inicial, que hoje acha militares e módulos, passa a achar também:
- **escalas**;
- **documentos**;
- **sistemas** (os links úteis).

Debaixo dela aparecem as **últimas pesquisas**: até 4 atalhos.

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`: seção 3 ("Dentro da foto" e "A busca"), decisão 21, Dados novos 7. **Mockup:** proposta F de `docs/telas/refatoracao/inicio-v4/`.

**Branch:** `fase6-102-8-busca-unificada`. Sem migração.

**Depende da 6.161:** os documentos são os do histórico de documentos gerados (PDF) da 6.161. Sem a 6.161 em produção, esta entrega não começa. Plano pedido pelo usuário em 10/12; vai à DESENVOLVIMENTO só com a ordem dele.

**Como funciona hoje:**
- `apps/web/src/componentes/inicio/BuscaDaInicial.tsx` acha os módulos no site (`modulosQueCasam`, em `apps/web/src/lib/busca-da-inicial.ts`) e os militares pela Consulta (`consultaDaBusca`);
- os grupos são "Módulos" e "Militares";
- o texto é "Buscar militar ou módulo".

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. As fontes**, todas no site, das consultas que a pessoa já pode fazer (nada novo na API):

  | Grupo | Fonte | O que bate | Ao escolher |
  |---|---|---|---|
  | Escalas | `consultaEscalasVisiveis(mesAtual())` | o nome da escala e a sigla da unidade | abre `/escalas-da-corporacao/$id` com a unidade e o mês |
  | Documentos | o histórico da 6.161 (`GET /visualizacao/unidades/:u/documentos`) da unidade de trabalho | o título e o dia | abre o PDF numa aba nova |
  | Sistemas | `consultaLinks` (meus links) e `consultaLinksDaUnidade` | o nome | abre o endereço numa aba nova |

  As consultas só saem quando há texto digitado, e uma vez por sessão de busca, não a cada letra.
- **B. A ordem dos grupos:** Módulos, Militares, Escalas, Documentos e Sistemas. Até 5 de cada; o grupo sem nada não aparece.
- **C. As últimas pesquisas:**
  - guarda-se o **texto** buscado quando a pessoa escolhe um resultado;
  - são até 4, a mais recente primeiro, sem repetir;
  - ficam no navegador (`localStorage`, chave `busca-da-inicial:<id da conta>`), como a DESIGN propôs, dentro de `try/catch`: sem acesso ao armazenamento, a linha some;
  - cada atalho põe o texto na busca e abre a lista.
- **D. Os textos:**
  - o campo: "Buscar militar, escala, documento ou sistema", com a dica "Ctrl K" a partir de `md`;
  - a linha de baixo: "Últimas pesquisas";
  - sem resultado em nenhum grupo: "Nada encontrado com esse texto.".

## Review Focus

1. **Pessoa sem nível de acesso:** acha só o que já pode ver (as escalas abertas a ela, os documentos da unidade dela, os links dela e os da unidade), como a decisão 21 pede.
2. **Link de sistema** abre numa aba nova e não sai da tela inicial.
3. **Teclado:** setas, Enter e Esc continuam como hoje, agora passando por todos os grupos.
4. **Armazenamento bloqueado** (janela privada): a busca funciona e a linha das últimas some.
5. **Celular:** a busca fica com 50 px de altura, sem "Ctrl K", e os atalhos rolam para o lado sem rolar a página.

---

### Task 1: os grupos novos

**Arquivos:**
- `apps/web/src/lib/busca-da-inicial.ts`: funções puras `escalasQueCasam`, `documentosQueCasam` e `sistemasQueCasam`, com `correspondeABusca`, como `modulosQueCasam`.
- `apps/web/src/componentes/inicio/BuscaDaInicial.tsx`: os grupos (decisões A, B e D).
- Teste: `apps/web/src/__testes__/busca-da-inicial.test.tsx`.

- [ ] **Step 1: os testes falhando.**
  - "defen" acha a escala "Escala Defensoria Pública" e o documento "Escala Defensoria Pública — dezembro de 2026".
  - "sei" acha o link "SEI".
  - Escolher a escala navega para a escala aberta; escolher o sistema abre numa aba nova (Review Focus 2).
  - As setas passam de um grupo ao outro (Review Focus 3).
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar.
- [ ] **Step 3:** commit `6.102.8: a busca acha escalas, documentos e sistemas`.

### Task 2: as últimas pesquisas

**Arquivos:**
- Criar: `apps/web/src/lib/ultimas-pesquisas.ts`, com `lerUltimas(contaId): string[]` e `guardarPesquisa(contaId, texto): void`. Faz a decisão C.
- `BuscaDaInicial.tsx` e `AltoDaInicial.tsx`: a linha "Últimas pesquisas" debaixo da busca, dentro da foto, como no mockup.
- Teste: `apps/web/src/__testes__/ultimas-pesquisas.test.tsx`.

- [ ] **Step 1: os testes falhando.**
  - Guardar 5 textos deixa os 4 últimos, sem repetir.
  - Clicar no atalho preenche a busca.
  - Review Focus 4: com o `localStorage` lançando erro, nada quebra.
- [ ] **Step 2:** implementar; ver passar.
- [ ] **Step 3:** conferir no navegador ao lado do mockup, em 1440 e 390 px (Review Focus 5).
- [ ] **Step 4:** commit `6.102.8: as últimas pesquisas`.
