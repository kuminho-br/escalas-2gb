# 6.160.1: os dias compactos da escala aberta, e dois consertos

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela:** ativar também a skill `frontend-design:frontend-design`.

**Objetivo:**
- Na Visualização, a escala aberta (`/escalas-da-corporacao/$id`) mostra cada dia no **painel compacto do mockup aprovado**, no lugar do cartão de dia da montagem: o número, uma barra, o turno com as horas, e as linhas função e nome.
- Junto, dois consertos de antes da 6.160:
  - trocar de mês perde o `?unidade=`;
  - o rascunho cairia em "Publicada em .".

**Origem:** o desvio 1 da 6.160 (#575). O plano da 6.160 não pediu o painel, e o mockup o desenha. Vai no roadmap em 10/12, a pedido do usuário ("prepare os planos das entregas que ainda não possuem um").

**Spec:** o mockup aprovado em 09/12/2026, seção "A escala aberta e o cadastro (160)" de `docs/telas/refatoracao/visualizacao/`, na branch `docs-manual-visualizacao`:
- o markup está na função `telaAberta` do `visualizacao.js` (linhas 187 a 199);
- o estilo está nas classes `.vz-dias` e `.vz-ddia` do `visualizacao.css` (linhas 239 a 251).

Para abrir: `git show origin/docs-manual-visualizacao:docs/telas/refatoracao/visualizacao/index.html`.

**Branch:** `fase6-160-1-dias-compactos`. Sem migração e sem API nova.

## Global Constraints

- **Fidelidade máxima ao mockup**; todo desvio vai na lista do resumo. As cores e as fontes do mockup se trocam pelos tokens equivalentes do site (`estilo.css`): `--linha`, `--apagado`, `--alerta`, a fonte condensada, o fundo do fim de semana que a Grade já usa.
- **O painel, como no mockup:**
  - a grade dos dias é `repeat(auto-fill, minmax(min(100%, 300px), 1fr))`, com 10 px entre eles;
  - cada dia tem três colunas, `52px 6px minmax(0, 1fr)`: o número (32 px, condensada, 600) e o dia da semana curto embaixo (`dom`, `seg`…, 12 px, apagado); a barra de 6 px (`--linha`, cantos de 3 px); e a faixa;
  - o feriado deixa o número em `--alerta` e mostra o nome embaixo; o fim de semana muda o fundo;
  - a faixa começa com "1º turno · 7h às 19h" (12 px, apagado) e segue com uma linha por pessoa: a função (70 px, apagada) e "posto nome" (15 px, condensada, 600);
  - a função sem ninguém tem uma linha com "Sem escalado", em peso normal e na cor de encaixe;
  - a entrada em cascata da 6.160 continua, só para quem não pede menos movimento.
- **O que o cartão de hoje mostra e o painel não leva:** as metas abaixo, os removidos, as faltas da guarnição e os controles. A tela é só leitura.
- **A tela de montagem** (Escala do mês da Confecção) não muda: `DiaDaEscalaVista` continua lá como está.

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. Mais de uma faixa no dia:** cada faixa vira um bloco, um embaixo do outro, na mesma coluna da direita. O número do turno ("1º turno", "2º turno") é a posição da faixa no dia, e as horas vêm de `inicio` e `fim` ("7h", "19h", "7h30").
- **B. Mais de uma guarnição na faixa:** o mockup (a Defensoria) tem uma só. Com duas ou mais, cada uma tem o nome numa linha pequena, apagada, antes das linhas dela. Com uma, o nome não aparece, como no mockup. Isto é desvio e vai na lista.
- **C. Quem está no turno sem posto** (`semPosto`) entra no fim da faixa, com a função "Sem função".
- **D. A marca de permuta:** o ocupante numa permuta autorizada (`permuta`) não ganha marca no painel, porque o mockup não tem. Vai na lista de desvios para o usuário decidir.

## Review Focus

1. **Dia com duas faixas e duas guarnições** (a escala ordinária): nada se perde em relação ao cartão de hoje, a não ser o que as Global Constraints tiram.
2. **"Todos os dias" num dia sem serviço nenhum**, em que a escala não tem faixa: o painel mostra o número e a barra, com a faixa vazia e sem o texto do turno.
3. **Nome longo** ("2º SGT MARCONDES DE ALBUQUERQUE"): quebra dentro da coluna, sem rolagem para o lado em 390 px.
4. **Trocar de mês na escala adaptada** (`?unidade=` de uma unidade de baixo): o mês novo continua sendo o da adaptada.
5. **Escala retificada e escala remessada:** a linha do estado traz a frase, o mês e o cadastro. Esses são os testes que faltaram na 6.160.

---

### Task 1: o painel compacto

**Arquivos:**
- Criar: `apps/web/src/componentes/visualizacao/DiaCompacto.tsx`, com `DiaCompacto({ dia, indice }: { dia: DiaDaEscala; indice: number })`. O `indice` é o da cascata.
- Modificar: `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx`, que troca o `DiaDaEscalaVista` pelo `DiaCompacto` dentro da grade dos dias.
- Modificar: `apps/web/src/estilo.css`, se a grade e o dia precisarem de classe.
- Teste: `apps/web/src/__testes__/escala-aberta-compacta.test.tsx`.

- [ ] **Step 1: os testes falhando.**
  - Dia com uma faixa 07:00–19:00 e uma guarnição: Chefe com 3º SGT ROCHA e Auxiliar sem ninguém. Aparecem "1º turno · 7h às 19h", "Chefe" e "3º SGT ROCHA", e "Auxiliar" com "Sem escalado".
  - Feriado "Natal": o nome aparece, e o número tem a classe de alerta.
  - Duas guarnições na faixa: os dois nomes aparecem (decisão B). Com uma, o nome não aparece.
  - `semPosto` com SD LIMA: a linha "Sem função · SD LIMA" (decisão C).
  - Duas faixas: "1º turno" e "2º turno" (decisão A).
  - Dia sem faixa: o número sem texto de turno (Review Focus 2).
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar.
- [ ] **Step 3:** conferir no navegador ao lado do mockup, em 1440 e 390 px, sem rolagem lateral (Review Focus 3), com dados fictícios.
- [ ] **Step 4:** commit `6.160.1: os dias da escala aberta no painel compacto`.

### Task 2: os dois consertos e os testes que faltaram

**Arquivos:**
- `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx`:
  - o `CampoDeMes` navega mantendo a busca: `search: (s) => ({ ...s, mes: m })`;
  - `linhaDoEstado` ganha o caso `rascunho`: "Rascunho, ainda não publicado.";
  - sem data (`em` nulo), a frase fica sem " em …": "Publicada.", "Republicada.", "Remessada.".
- Testes:
  - no site (`escala-aberta-compacta.test.tsx` ou o teste da escala aberta que já existe):
    - trocar de mês com `?unidade=u-baixo` pede a leitura com `unidade=u-baixo` (Review Focus 4);
    - retificada e remessada mostram a frase com o mês e o cadastro (Review Focus 5);
    - rascunho e data nula;
  - na API, no teste da 6.160 da rota `/visualizacao/escalas/:id/mes/:mes`: a escala adaptada lida com `?unidade=` de baixo devolve o `documento` da escala do id da rota (Review Focus 3 da 6.160).

- [ ] **Step 1:** os testes falhando.
- [ ] **Step 2:** implementar; ver passar.
- [ ] **Step 3:** commit `6.160.1: o mês trocado mantém a unidade, e a frase do rascunho`.

---

**Para a VALIDAÇÃO:**
- A Defensoria de dezembro, com "Só os dias com escalados" e com "Todos os dias", ao lado do mockup.
- A escala ordinária, com duas faixas e várias guarnições.
- Trocar de mês numa escala adaptada.
