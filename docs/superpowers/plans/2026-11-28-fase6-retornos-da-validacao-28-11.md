# Lote 6.64.1 + 6.63.1 + 6.78 + 6.79 (retornos da validação de 28/11): plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** fechar os quatro retornos que a VALIDAÇÃO decidiu com o usuário em 28/11:
- a ADM padrão sem o botão Excluir;
- a linha "Pesquisar por" acima da busca, sem o seletor "Lotados em";
- as fichas do Pecúlio da unidade com plaquinhas que copiam e a caixa "Só com pendência de cadastro";
- a caixa "Mostrar os desativados" em Tipos de afastamento.

**Arquitetura:**
- Uma branch só, `fase6-retornos-28-11`, num PR só, como o lote 6.74 + 6.75.
- Só a 6.64.1 toca a API: um campo a mais na equipe. O resto é tela.
- Sem migração.

**Tecnologia:** React 19 + TanStack Router/Query, Vitest + Testing Library (`apps/web/src/__testes__`), API Hono + PGlite nos testes (`apps/api/test`), contratos em `pacotes/contratos`.

**Spec:** não há spec separada. As decisões são as linhas de 28/11/2026 em `docs/decisoes.md` e as linhas 6.64.1, 6.63.1, 6.78 e 6.79 do roadmap `docs/superpowers/plans/2026-11-16-roadmap-migracao.md`, ambas no PR #325. O pacote da VALIDAÇÃO está resumido nelas.

## Restrições gerais

- Sem migração e sem mudança de regra de negócio além do que cada tarefa diz.
- Os textos entre aspas neste plano são fixos: copie como estão.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`.
- Toda tarefa de tela: ative a skill de design front-end (frontend-design) e siga o padrão visual das telas vizinhas. Confira no navegador em 1440, 768 e 390 px, sem rolagem lateral.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. Clicar numa plaquinha da ficha copia e **não abre** a ficha do militar. Hoje a linha inteira é um link.
2. A cópia recusada pelo navegador mostra "Não foi possível copiar." no lugar de "Copiado", sem quebrar a tela.
3. Desativar um tipo de afastamento com a caixa desmarcada faz o tipo sumir da lista. O rótulo da caixa passa a contar os escondidos, para a pessoa saber para onde ele foi.
4. Na corporação com duas ADM ativas, as duas mostram Excluir. Excluída uma, a que sobra vira padrão e perde o Excluir. A tela e a API usam a mesma regra.
5. Endereço antigo com `?unidade=` (o redirecionamento de `/consulta` o repassa) abre a pesquisa sem erro e sem filtro de unidade.

---

### Tarefa 1: 6.64.1, a equipe padrão sem Excluir

Hoje [EquipesDaUnidade.tsx:110](../../../apps/web/src/componentes/configuracoes/EquipesDaUnidade.tsx#L110) calcula `podeExcluir = podeMudar && equipe.tipo === 'adm'`. O administrador pode mudar todas, então o botão aparece na ADM da corporação, e a API recusa com "As equipes padrão da corporação não se excluem: só se renomeiam."

A regra de "padrão" já existe na API, em `ehPadrao` (`apps/api/src/cadastros/equipes.ts:102`): é da unidade raiz e é do Pronto, ou é a Externa, ou é a única ADM ativa da raiz. A tela passa a receber essa resposta pronta, para não repetir a regra.

**Arquivos:**
- Modificar: `pacotes/contratos/src/militares.ts:187` (o tipo `Equipe`)
- Modificar: `apps/api/src/cadastros/equipes.ts` (`SELECT`, `ehPadrao`)
- Modificar: `apps/web/src/componentes/configuracoes/EquipesDaUnidade.tsx:110`
- Testes: `apps/api/test/equipes.test.ts`, `apps/web/src/__testes__/equipes.test.tsx`
- Ajustar: os objetos `Equipe` montados nos testes do site (o `typecheck` aponta quais)

**Interfaces:**
- Produz: o tipo `Equipe` ganha `padrao: boolean`, que diz se é uma das padrão da corporação: a tela não oferece Excluir nem Desativar.

- [ ] **Passo 1: os testes que falham**

API (`equipes.test.ts`):
- `it('GET /equipes marca as padrão da corporação')`: Alfa, Bravo, Charlie, Delta, Externa e a ADM única da raiz vêm com `padrao: true`. Uma ADM criada pela unidade vem com `padrao: false`.
- `it('com duas ADM ativas na corporação, nenhuma é padrão; excluída uma, a outra volta a ser')`: as duas vêm `false` e o DELETE de uma dá 200. Depois, a que sobra vem `true` e o DELETE dela dá 409 com "As equipes padrão da corporação não se excluem: só se renomeiam."

Site (`equipes.test.tsx`):
- `it('o administrador vê só Renomear na ADM da corporação')`: a lista traz a ADM com `daCorporacao: true, padrao: true`. Existe o botão "Renomear ADM", e "Excluir ADM" não existe.
- `it('a ADM criada pela unidade continua com Excluir')`: com `padrao: false`, "Excluir <nome>" existe.

- [ ] **Passo 2:** rodar `pnpm --filter api test equipes` e `pnpm --filter web test equipes`. Esperado: FALHA (o campo não existe).

- [ ] **Passo 3: implementar**
- No `SELECT`, acrescentar a coluna `padrao`: `un.mae_id is null and (e.tipo <> 'adm' or not exists (select 1 from equipe o where o.unidade_id = e.unidade_id and o.tipo = 'adm' and o.ativa and o.id <> e.id))`.
- `ehPadrao` passa a ler essa coluna pela `equipeVista`, para ficar uma regra só. As recusas do DELETE e do PATCH `ativa: false` continuam iguais.
- No site, `podeExcluir = podeMudar && equipe.tipo === 'adm' && !equipe.padrao`.

- [ ] **Passo 4:** rodar os mesmos testes. Esperado: PASSA. Rodar também `pnpm typecheck` e corrigir os objetos de teste sem `padrao`.

- [ ] **Passo 5:** commit `6.64.1: a equipe padrão da corporação não mostra Excluir`.

---

### Tarefa 2: 6.63.1, "Pesquisar por" na barra e sem "Lotados em"

Situação hoje:
- **Onde o texto procura:** os campos Matrícula, Nome de guerra e Nome completo ficam na aba "Nome e matrícula" do painel de critérios (`AbaNomeEMatricula`, em [CriteriosDePesquisa.tsx](../../../apps/web/src/componentes/peculio/CriteriosDePesquisa.tsx)).
- **"Lotados em":** a barra de [peculio_.pesquisar.tsx](../../../apps/web/src/routes/_app/peculio_.pesquisar.tsx) tem o seletor "Lotados em", que é o estado `escolhida`, gravado no endereço como `?unidade=`. A aba "Pela árvore" faz o mesmo.

O que muda:
- Os três campos viram uma linha logo acima da caixa de busca.
- O seletor "Lotados em" sai. A lotação fica só na aba "Pela árvore" e na etiqueta "Lotação: …".

**Arquivos:**
- Modificar: `apps/web/src/componentes/peculio/CriteriosDePesquisa.tsx`
- Modificar: `apps/web/src/routes/_app/peculio_.pesquisar.tsx`
- Testes: `apps/web/src/__testes__/pesquisar-criterios.test.tsx` (os testes que abrem a aba "Nome e matrícula" passam a usar a linha) e `pesquisar-filtros.test.tsx` se ele usar "Lotados em"

**Interfaces:**
- Produz: `export function PesquisarPor({ valor, aoMudar }: { valor: ProcurarEm; aoMudar: (p: ProcurarEm) => void })` em `CriteriosDePesquisa.tsx`, no lugar de `AbaNomeEMatricula`.
- Muda: `type Aba = 'arvore' | 'arquivo' | 'outros'`. `contasDasAbas` perde a chave `texto`. A aba inicial é `'arvore'`.
- Muda: `filtrosDe(campo, c, nivel)` perde o parâmetro `escolhida`. O endereço guarda só `texto`, e a chave do estado passa a ser o texto.

- [ ] **Passo 1: os testes que falham**
- `it('a linha "Pesquisar por" fica acima da busca, com Matrícula e Nome de guerra ligados e Nome completo desligado')`:
  - existe o grupo com o nome "Pesquisar por";
  - as três caixas existem, com os estados `true`, `true` e `false`;
  - a caixa "Nome completo" tem a dica "Vem desligado: com ele, um sobrenome comum traz muita gente.";
  - a nota não aparece como texto na tela.
- `it('a última caixa ligada não se desliga')`: desligar Matrícula deixa Nome de guerra desabilitada.
- `it('ligar Nome completo vale no Buscar, com a etiqueta')`: ligar, clicar em Buscar e conferir a etiqueta "Procura também no nome completo" e o filtro `procurarEm` enviado à API.
- `it('"Voltar ao padrão" aparece só fora do padrão e volta às três caixas de antes')`.
- `it('o painel de critérios tem 3 abas para quem tem nível de acesso')`: as abas são `['Pela árvore', 'Arquivo de matrículas', 'Outros filtros']`. Ajustar o teste da folha do celular, hoje na linha 290.
- `it('a barra não tem mais "Lotados em"')`: não existe o rótulo "Lotados em".
- `it('endereço antigo com ?unidade= abre sem erro e sem filtro de unidade')`.
- `it('sem texto e sem critério, Buscar mostra a frase nova')`: a frase é "Digite pelo menos 3 letras ou escolha uma unidade em “Critérios de pesquisa”.".

- [ ] **Passo 2:** rodar `pnpm --filter web test pesquisar`. Esperado: FALHA.

- [ ] **Passo 3: implementar**

Linha "Pesquisar por":
- Fica dentro do `<form>` da barra, acima da caixa. É um `fieldset` com a legenda visível "Pesquisar por:" e as três caixas (`Checkbox` do projeto) na mesma linha, quebrando no celular.
- A regra do último ligado e o botão discreto "Voltar ao padrão" (só fora do padrão) saem de `AbaNomeEMatricula` como estão.
- A nota do Nome completo vira dica de passar o mouse (`title` no rótulo, como faz a `EtiquetaDeDado`).
- A caixa de busca perde o `Label` visível e ganha `aria-label={rotuloDoCampo(criterios.procurarEm)}`.
- O que a linha muda é rascunho, como era na aba: só vale no "Buscar".

Barra e textos:
- A barra fica com a caixa, o botão "Critérios de pesquisa" e "Buscar". A grade passa a ser `sm:grid-cols-[minmax(0,1fr)_auto_auto]`.
- Sai o `EscolherUnidade` "Lotados em" e o estado `escolhida`. `validateSearch` passa a ler só `texto`.
- A frase da aba "Pela árvore" passa a ser só "Marque várias unidades.".
- `DICA_DA_BUSCA` passa a ser "Busque pela matrícula ou pelo nome de guerra. Para ver quem está lotado numa unidade, abra “Critérios de pesquisa” e marque a unidade na aba “Pela árvore”.".
- `MSG_BUSCA_CURTA` passa a ser "Digite pelo menos 3 letras ou escolha uma unidade em “Critérios de pesquisa”.".
- Atualizar o comentário de `filtrosDe` e o de `Criterios` (`EstadoDaPesquisa.tsx:11`), que citam "Lotados em".

- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador:
  - quem tem nível de acesso vê 3 abas;
  - o militar comum vê só "Pela árvore";
  - em 390 px a linha quebra sem rolagem lateral.

- [ ] **Passo 5:** commit `6.63.1: "Pesquisar por" acima da busca e sem "Lotados em"`.

---

### Tarefa 3: 6.78, fichas do Pecúlio da unidade

Hoje cada ficha de [peculio.tsx](../../../apps/web/src/routes/_app/peculio.tsx) (`ItemDoPeculioNaLista`) é um `<Link>` inteiro, com as plaquinhas `EtiquetaDeDado` dentro dele. Um botão dentro de um link não é permitido, e o clique abriria a ficha.

**Arquivos:**
- Modificar: `apps/web/src/routes/_app/peculio.tsx`
- Criar: `apps/web/src/componentes/PlaquinhaQueCopia.tsx`
- Teste: `apps/web/src/__testes__/peculio-da-unidade.test.tsx`

**Interfaces:**
- Produz: `export function PlaquinhaQueCopia({ icone, rotulo, children }: { icone: LucideIcon; rotulo: string; children: string })`.
  - É um `<button type="button">` com o mesmo visual da `EtiquetaDeDado` neutra.
  - `rotulo` diz o que é o dado ("matrícula", "telefone", "e-mail"). O nome acessível fica "Copiar {rotulo} {texto}".

Mudanças em `peculio.tsx`:
- **Ficha:**
  - O `<li>` passa a ser o cartão.
  - O `<Link>` cobre só a parte de cima: posto, nome de guerra, ⚠, lotação e nome completo.
  - A linha das plaquinhas fica abaixo, fora do link, com o mesmo recuo.
  - O destaque (`aria-current`) e o Enter que abre o resultado único continuam no link.
- **Plaquinhas:**
  - Matrícula, telefone e e-mail copiam.
  - "Sem telefone", "Sem e-mail" e "Lotação a partir de …" continuam como `EtiquetaDeDado` e não copiam. "Sem telefone" é escolha deste plano, pela mesma razão do "Sem e-mail".
- **Copiar:**
  - `navigator.clipboard.writeText` dentro do clique.
  - Deu certo: a plaquinha mostra "Copiado" por 1,5 s, anunciado por `aria-live="polite"`.
  - Recusado: mostra "Não foi possível copiar." pelo mesmo tempo.
- **Responsiva:**
  - A linha de cima ganha `flex-wrap` e `min-w-0`, e a lotação segue à direita quando couber.
  - As plaquinhas quebram a linha, e o e-mail longo corta com reticências (a `max-w-full` que a etiqueta já tem).
- **"Só com pendência de cadastro":**
  - É uma `Checkbox` com esse rótulo, no `acaoPrincipal`, antes de Importar, visível para todos que veem a lista.
  - Vem desmarcada a cada visita, sem lembrança no navegador.
  - Marcada, `filtrados` mantém só quem tem `pendencias.length > 0`, junto com a busca e a lotação, e o `limite` volta a 100.
  - Com a caixa marcada e nada a mostrar, a lista diz "Nenhum militar com pendência de cadastro.".

- [ ] **Passo 1: os testes que falham**
- `it('clicar na matrícula copia e não abre a ficha')`:
  - com `navigator.clipboard.writeText` simulado, clicar em "Copiar matrícula 100123-4";
  - `writeText` é chamado com "100123-4";
  - "Copiado" aparece;
  - o endereço continua em `/peculio`.
- `it('"Copiado" some depois de 1,5 s')`, com relógio falso.
- `it('cópia recusada mostra "Não foi possível copiar."')`.
- `it('"Sem e-mail" e "Sem telefone" não são botões')`.
- `it('"Só com pendência de cadastro" mostra só quem tem ⚠')`: de três militares fictícios, um com pendência. Marcada, sobra um. Com busca que não o pega, aparece "Nenhum militar com pendência de cadastro.".
- `it('o nome ainda abre a ficha')`.

- [ ] **Passo 2:** rodar `pnpm --filter web test peculio-da-unidade`. Esperado: FALHA.

- [ ] **Passo 3:** implementar como descrito acima.

- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador:
  - em 390 px as plaquinhas quebram a linha, sem rolagem lateral;
  - o Tab passa pelo link e depois por cada plaquinha.

- [ ] **Passo 5:** commit `6.78: as plaquinhas da ficha copiam e a caixa "Só com pendência de cadastro"`.

---

### Tarefa 4: 6.79, "Mostrar os desativados" em Tipos de afastamento

Hoje a aba mostra todos os itens, com a marca "desativado" e o botão Reativar nos desativados (`ListaDoCatalogo` e `ItemDoCatalogo`, em [configuracoes.tsx:104-189](../../../apps/web/src/routes/_app/configuracoes.tsx#L104-L189)). A `ListaDoCatalogo` só é usada nessa aba, então a mudança vale só ali, como foi decidido.

**Arquivos:**
- Modificar: `apps/web/src/routes/_app/configuracoes.tsx`
- Teste: `apps/web/src/__testes__/configuracoes.test.tsx`

**O que muda:**
- **A caixa:**
  - Há uma `Checkbox` "Mostrar os desativados", na faixa de cima da lista, ao lado da frase "Lista do sistema todo…".
  - Ela vem desmarcada e não fica lembrada.
  - Com desativados escondidos, o rótulo leva a contagem: "Mostrar os desativados (2)".
  - Sem nenhum desativado, a caixa não aparece.
- **A lista:**
  - Desmarcada, só os ativos aparecem.
  - Marcada, aparecem todos, como hoje: marca "desativado" e Reativar.
  - Desativar com a caixa desmarcada faz o item sumir, e a contagem sobe.
  - Se tudo estiver desativado e a caixa desmarcada, a lista diz "Nenhum tipo ativo. Marque “Mostrar os desativados” para ver os outros.".
- **Fora desta entrega:** Funções, Situações e Equipes ficam como estão (sugestão da VALIDAÇÃO, sem decisão).

- [ ] **Passo 1: os testes que falham**
- `it('Tipos de afastamento esconde os desativados e a caixa os mostra')`:
  - com três tipos, um desativado, aparecem dois e a caixa "Mostrar os desativados (1)";
  - marcada, aparecem três, com "desativado" e "Reativar".
- `it('desativar com a caixa desmarcada tira o item da lista e aumenta a contagem')`.
- `it('sem desativados, a caixa não aparece')`.
- `it('tudo desativado mostra a frase para marcar a caixa')`.

- [ ] **Passo 2:** rodar `pnpm --filter web test configuracoes`. Esperado: FALHA.

- [ ] **Passo 3:** implementar como descrito acima, com o estado `mostrarDesativados` dentro de `ListaDoCatalogo`.

- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.

- [ ] **Passo 5:** commit `6.79: Tipos de afastamento escondem os desativados`.

---

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Conferir as quatro telas no navegador em 1440, 768 e 390 px.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, com as escolhas que não estão neste plano.
