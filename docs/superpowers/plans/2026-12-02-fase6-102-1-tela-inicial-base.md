# 6.102.1: a base da tela inicial v4 — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tela inicial passa a ser a da proposta F. Ela tem:
- o tema escuro;
- no alto, a foto com a saudação e a busca, e os avisos ao lado;
- as placas dos próximos serviços, com a placa do serviço em andamento acesa;
- o mosaico dos módulos com os nomes novos;
- o rodapé.

O quadro que encolhe ao rolar e o detalhe do primeiro serviço saem.

**Architecture:**
- **Tema escuro:** é um escopo de tokens (`:root[data-tema='escuro']`), ligado pela tela inicial enquanto ela está aberta. Assim, o Topo, a página e as janelas trocam de cor juntos, sem mudar as outras telas.
- **API:** só uma rota nova, a do rodapé, com o endereço que vale e o nome da unidade.
- **O resto é do site:** a busca usa a rota da Consulta que já existe (`GET /consulta/militares`), e a saúde usa `GET /api/saude`.

**Tech Stack:** React + TanStack Router/Query, Tailwind v4 (tokens em `estilo.css`), Hono (uma rota), Vitest + Testing Library, `@fontsource`.

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`. É a parte 1 do fatiamento. Valem as decisões 1 a 4, 9 a 12, 16 e 18 a 22. O mockup é `docs/telas/refatoracao/inicio-v4/index.html`, proposta F (`propostaE(perfil, est, F = true)` em `inicio-v4.js` e as seções "Proposta E" e "Proposta F" de `inicio-v4.css`). O mockup é guia, não gabarito.

## Global Constraints

- **Tema escuro só na tela inicial** (decisão 1). Ao sair dela, o Topo e as outras telas voltam ao claro.
- **Cores do tema escuro** (bloco `.ti` do mockup):
  - noite `#0E1216`;
  - casco `#161C22`, casco2 `#1E252D` e casco3 `#262F39`;
  - fio `#2C3641`;
  - claro `#EEF1F4`, médio `#A9B3BF` e fraco `#77828F`;
  - sinal `#E2483A`;
  - vinho `#8E1B1B`;
  - brasa `#FF8A3D`;
  - limão `#C8EE3C` e prata `#C9CED4`;
  - ok `#3FB37F` e falta `#E7A33E`.
- **Fontes:** Barlow e Barlow Semi Condensed, como hoje. Os números grandes (o dia da placa) usam Big Shoulders Display 700, pelo pacote `@fontsource/big-shoulders-display`.
- **Foco visível em limão, com 2 px.** Tudo que se toca tem pelo menos 44 px de altura no celular. A 390 px a página não rola para o lado.
- **Menos movimento** (`prefers-reduced-motion` e `pedeMenosMovimento`): a lâmpada da placa não pulsa, e nenhuma animação nova roda.
- **Pontos de quebra:** os do site, `md` e `lg`. O "abaixo de 900 px" do mockup vira "abaixo de `lg`".
- **As cores das placas vêm do cadastro** (Configurações), como hoje. A DESIGN não as redesenha.
- **Dados de teste fictícios.** Nenhuma matrícula `990`.
- **Fora desta parte**, com a parte que cuida de cada um:
  - links úteis: parte 3;
  - tamanho do módulo pelo uso, entrada e volta do módulo, e a faixa refletiva como carga: parte 2;
  - missões: parte 4;
  - publicações: parte 5;
  - gestão à vista: parte 6;
  - mapa e "Ver no mapa": parte 7;
  - últimas pesquisas e busca de escalas e documentos: parte 8;
  - botão com peso, som e vibração (inclusive a chave do rodapé): parte 9;
  - a ordem da chegada pela animação do login: parte 10;
  - o sino.
- **Textos exatos:**
  - busca: `"Buscar militar ou módulo"`, com a dica `"Ctrl K"`, que só aparece a partir de `md`;
  - faixa dos serviços: `"Seus próximos serviços"`, com o link `"Ver a minha escala"` (`/minha-escala`); placa acesa: `"Em serviço agora"`; sem serviço: `"Nenhum serviço marcado para você."`;
  - painel de avisos: `"Avisos"`, o número de avisos e `"Novo aviso"` (quem pode publicar); sem aviso: `"Nenhum aviso."`;
  - módulos: título `"Módulos"`; marca `"Sua função"`;
  - rodapé: `"Telefones de emergência"`, com `193` Bombeiros, `192` SAMU, `190` Polícia Militar e `199` Defesa Civil; `"O sistema"`; `"Tudo funcionando"`, `"Instabilidade"` e `"Verificando o sistema"`; `"Sair"`.

## Escolhas deste plano (da PLANEJAMENTO)

1. **Busca da parte 1** (decisão 21): militares, pela Consulta que todos podem usar, e módulos, filtrados no próprio site. Por isso o texto da caixa é "Buscar militar ou módulo". O texto da spec ("…escala, documento ou sistema") entra com a busca completa, na parte 8.
2. **"Tudo funcionando"** (decisão 22): `GET /api/saude` a cada 60 s, sem nova tentativa. A rota só confirma que a API responde: não consulta o banco, e a checagem das migrações a pula. Quando falha, aparece "Instabilidade" em âmbar.
3. **Versão:**
   - O texto é "Versão 1f6a4a6, de 02/12/2026": o commit curto (`VERCEL_GIT_COMMIT_SHA`) e o dia do build (hora de Recife). O sistema não guarda o número da entrega ("6.98" da spec).
   - Fora da Vercel, o texto é "Versão local".
4. **Os avisos viram lista** (mockup F, "alinhados no topo do painel; se não couberem, o painel rola por dentro"). As setas e os pontos saem. O fixado leva a marca em brasa antes do título. As regras e a janela de publicar, editar e retirar (6.56) não mudam.
5. **Pecúlio Digital e Pecúlio Geral são duas cartas.**
   - O módulo do endereço `/peculio/...` continua um só (`peculio`, visto por todos). Assim, a barreira e o trilho não mudam.
   - A carta "Pecúlio Digital" leva a `/peculio/pesquisar`.
   - A carta "Pecúlio Geral" só aparece para quem cuida do assunto Pecúlio.
   - "Pesquisar militares" passa a se chamar "Pecúlio Digital" em todo lugar em que aparece: no item do trilho, no título da aba e no título da página. "Estrutura" passa a "Árvore hierárquica" no módulo, no título da aba e no título da página.
6. **O tamanho da carta pela posição:**
   - na ordem padrão, a 1ª carta é grande (2×2), a 2ª e a 3ª são largas (2×1) e as outras são normais;
   - a ordem padrão é: primeiro as da função (Confecção de escalas, Pecúlio Geral, Árvore hierárquica), depois Visualização de escalas, Minha ficha, Instruções, Pecúlio Digital e Configurações, depois Retornos do Laboratório (só o administrador), e o Laboratório sempre no fim;
   - a parte 2 só troca essa ordem pela do uso.
7. **Fora da parte 1, no mosaico:** o número de pendências (losango) não entra, porque ainda não tem fonte; vem com as missões.
8. **Fora da parte 1, no rodapé:** "O que há de novo" e "Ajuda" ainda não têm tela e não entram.
9. **"Você entrou como":** o texto é "Você entrou como CB ALMEIDA (Escalante, 1ª SB)." Sem nível de acesso, é "Você entrou como CB ALMEIDA (1ª SB).". O formato evita o artigo, que erraria o gênero ("da 2º GB").
10. **Telefones de emergência:** são links `tel:`.

## Review Focus

1. **Foco do teclado numa carta de cantos chanfrados.** O `clip-path` corta o `outline`, então o anel de foco precisa ficar visível por dentro. Teste `a carta com foco mostra o anel` na T4, que confere a classe do anel interno.
2. **Serviço que vira a noite:** começou ontem às 19h, termina hoje às 7h, e agora são 2h. A placa dele fica acesa, e só ela. Teste `acende o serviço que começou ontem e ainda não acabou` na T3.
3. **Busca:** digitar rápido não dispara uma consulta por tecla. A recusa por excesso (429) aparece como mensagem e não quebra a tela. Testes `espera parar de digitar` e `mostra a frase do 429` na T5.
4. **Sair da tela inicial:** o atributo do tema escuro sai, e o Topo das outras telas volta ao claro. Teste `ao sair da tela inicial o tema volta ao claro` na T2.
5. **Sem aviso e sem poder publicar:** o painel não aparece, e a foto ocupa a largura toda sem buraco. Teste `sem avisos a foto ocupa a linha` na T2.

---

### Task 1: a rota do rodapé

**Files:**
- Modify: `apps/api/src/cadastros/estrutura.ts` (a rota e o caminho na lista de `r.use(..., sessao)`, linha ~232)
- Modify: `pacotes/contratos/src/estrutura.ts`
- Test: `apps/api/test/rodape-da-unidade.test.ts`

**Interfaces:**
- Produz `GET /unidades/:id/rodape` → `RodapeDaUnidade = { sigla: string; nome: string; endereco: Endereco | null; daUnidade: string | null }`.
  - `daUnidade` é a sigla da unidade de onde o endereço vem, e só vem quando não é a própria.
  - A rota usa `enderecoEmVigor` (de `endereco-da-unidade.ts`).
  - Pede só a sessão, sem `exigirPapel`: o endereço do quartel não é sigiloso.
  - Responde 404 com `MSG_NAO_ENCONTRADA` quando a unidade não existe.

- [ ] **Step 1: Testes que falham:**
  - `o militar sem nível de acesso lê o rodapé da lotação`: 200, com `sigla`, `nome` e o endereço próprio, e `daUnidade` nulo.
  - `sem endereço próprio vem o da unidade de cima, com a sigla dela`
  - `sem endereço na cadeia, endereco e daUnidade nulos`
  - `sem sessão é 401`
  - `unidade que não existe é 404`
- [ ] **Step 2:** `pnpm --filter api test rodape-da-unidade`. Esperado: FAIL (404 na rota).
- [ ] **Step 3:** Implementar a rota e o tipo.
- [ ] **Step 4:** Rodar de novo. Esperado: PASS.
- [ ] **Step 5:** Commit `6.102.1: a rota do rodapé, com o endereço que vale para a unidade`.

### Task 2: o tema escuro e o alto da tela

Ativar a skill `frontend-design:frontend-design` nesta tarefa e nas tarefas T3 a T6.

**Files:**
- Modify:
  - `apps/web/src/estilo.css`: os tokens novos no `@theme` e o escopo `:root[data-tema='escuro']`; sai o bloco `.cena-inicial`.
  - `apps/web/src/main.tsx`: a fonte Big Shoulders Display 700.
  - `apps/web/package.json`: a dependência da fonte.
  - `apps/web/src/routes/_app/index.tsx`.
  - `apps/web/src/componentes/inicio/QuadroDeAvisos.tsx`.
- Create:
  - `apps/web/src/lib/tema-da-inicial.ts`
  - `apps/web/src/componentes/inicio/AltoDaInicial.tsx`
- Delete:
  - `apps/web/src/lib/cena-inicial.ts`
  - `apps/web/src/__testes__/cena-inicial.test.tsx`
  - `apps/web/src/componentes/inicio/SeuProximoServico.tsx`
  - o que testava o encolher e o detalhe em `inicio.test.tsx` e `inicio-proximos.test.tsx`
- Test: `apps/web/src/__testes__/inicio-v4.test.tsx`

**Interfaces:**
- **Os tokens:**
  - `@theme` ganha `--color-brasa`, `--color-limao`, `--color-prata`, `--color-ok`, `--color-falta`, `--color-casco2`, `--color-casco3` e `--font-numero` (Big Shoulders Display). Os valores claros são os mesmos do escuro; só as telas escuras os usam.
  - `:root[data-tema='escuro']` redefine:
    - `--color-fundo` = noite;
    - `--color-superficie`, `--color-background`, `--color-card` e `--color-popover` = casco;
    - `--color-passa`, `--color-accent`, `--color-secondary` e `--color-muted` = casco2;
    - `--color-linha` e `--color-border` = fio;
    - `--color-tinta` e os `*-foreground` = claro;
    - `--color-apagado` e `--color-muted-foreground` = médio;
    - `--color-encaixe` e `--color-input` = fraco;
    - `--color-alerta` = sinal;
    - `--color-ring` = limão;
    - `color-scheme: dark`;
    - o `outline` de foco em limão, com 2 px.
- **`usarTemaDaInicial(): void`**, em `lib/tema-da-inicial.ts`: ao montar, põe `document.documentElement.dataset.tema = 'escuro'`, e ao desmontar, tira o atributo.
- **`AltoDaInicial`**, com as props `{ eu: Eu; agora: Date; avisos?: QuadroDeAvisos; painelDosAvisos; chegadaDaSaudacao; chegadaDosCartoes; busca: ReactNode }`:
  - **Uma linha a partir de `lg`:** a foto (`minmax(0,1fr)`) e o painel de avisos (340 px), da mesma altura e com pelo menos 400 px.
  - **Abaixo de `lg`:** a foto ocupa a largura toda, com pelo menos 330 px e o corte em `68% 66%`, e o painel fica logo abaixo.
  - **A foto:** `boas-vindas.jpg`, com `rounded-superficie` e corte em `center ${POSICAO_VERTICAL*100}%`. O degradê escuro vai da esquerda para a direita e de cima para baixo; abaixo de `lg`, só de cima para baixo.
  - **Dentro da foto:** a saudação (`saudacao` e `dataPorExtenso`) em cima e a busca embaixo. A busca vem da T5; até lá, `busca` é `null`.
  - **As marcas `data-faixa-boas-vindas` e `data-saudacao-da-faixa`** ficam no quadro da foto e no bloco da saudação. A animação do login pousa por elas.
- **`QuadroDeAvisos` vira lista:**
  - todos os avisos, empilhados no topo do painel;
  - o painel rola por dentro quando os avisos não cabem;
  - o fixado leva a marca em brasa antes do título;
  - "Editar" e "Retirar" ficam em cada aviso que a pessoa pode alterar;
  - no cabeçalho, "Avisos", o número de avisos e "Novo aviso", que abre a janela de publicar (6.56);
  - saem as setas, os pontos e o `aria-live` da troca de aviso;
  - as props `idAtual` e `aoMudarId` saem.
- **`index.tsx`:**
  - saem `useQuadroQueEncolhe`, o espaçador, a barra do serviço, `SeuProximoServico` e o `sticky`;
  - a página passa a ser a sequência alto → placas (T3) → mosaico (T4) → rodapé (T6);
  - a coreografia de chegada continua: a saudação e a busca com `chegadaDaSaudacao`, e os avisos, as placas e as cartas com `chegadaDosCartoes`.

- [ ] **Step 1: Testes que falham** em `inicio-v4.test.tsx`:
  - `a tela inicial liga o tema escuro`: `document.documentElement.dataset.tema === 'escuro'`.
  - `ao sair da tela inicial o tema volta ao claro`: desmontar ou navegar para `/minha-ficha`, e o atributo some.
  - `a foto tem a saudação e as marcas da animação`: o h1 com `Boa noite, CB ALMEIDA` (com `agora` fixo às 21h) e os elementos com `data-faixa-boas-vindas` e `data-saudacao-da-faixa`.
  - `os avisos vêm todos em lista, o fixado primeiro com a marca`
  - `quem pode publicar vê "Novo aviso", que abre a janela de publicar`
  - `sem avisos a foto ocupa a linha`: sem aviso e sem `podePublicar`, o painel não existe.
  - `não há mais o detalhe do primeiro serviço nem a barra ao rolar`: o texto "Próximo serviço:" não aparece, e rolar não muda a altura do quadro.
- [ ] **Step 2:** `pnpm --filter web test inicio-v4`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Atualizar `quadro-de-avisos.test.tsx` para a lista: sai o que testava as setas e os pontos, e o resto fica.
- [ ] **Step 4:** `pnpm --filter web test`. Esperado: PASS, com `transicao-login.test.tsx` e `cenario-do-login.test.tsx` passando sem mudança.
- [ ] **Step 5:** Commit `6.102.1: a tela inicial no tema escuro, com a foto, a saudação e os avisos ao lado; o quadro não encolhe mais`.

### Task 3: as placas dos próximos serviços

**Files:**
- Modify:
  - `apps/web/src/lib/proximos-servicos.ts`
  - `apps/web/src/componentes/inicio/ProximosServicos.tsx`
- Test:
  - `apps/web/src/__testes__/proximos-servicos.test.tsx`
  - `inicio-v4.test.tsx`

**Interfaces:**
- **`emServicoAgora(s: Pick<MeuServico, 'data' | 'inicio' | 'fim'>, agora: Date): boolean`.**
  - O início e o fim vêm do dia mais a hora, em `-03:00`.
  - Quando o fim não é depois do início, o fim é no dia seguinte. É a mesma regra de `jaAcabou`, na API.
  - É verdadeira quando `início <= agora < fim`.
- **`ProximosServicos({ servicos, agora }: { servicos: MeuServico[]; agora: Date })`:**
  - a faixa fica fora da foto, logo abaixo do alto;
  - leva o título e "Ver a minha escala";
  - as placas rolam para o lado;
  - cada placa tem o dia da semana curto, o dia do mês em `font-numero` (34 px), o serviço, o horário e o fio de cima na cor do serviço (`s.cor`), sobre casco;
  - a placa acesa tem fundo e brilho em brasa e "Em serviço agora". A lâmpada pulsa devagar (`motion-safe:`), sem contagem regressiva;
  - sai o contorno branco do primeiro;
  - o `sr-only` com `rotuloDoCartao` continua, e a placa acesa acrescenta ", em serviço agora".
- Sem resposta da API (404 ou erro), a faixa some, como hoje.

- [ ] **Step 1: Testes que falham:**
  - `emServicoAgora`:
    - `acende o serviço em andamento`: `2026-12-02`, de 07:00 às 19:00, agora às 10h de 02/12 → verdadeiro.
    - `não acende antes do início nem no fim`: 06:59 → falso; 19:00 → falso.
    - `acende o serviço que começou ontem e ainda não acabou`: `2026-12-01`, de 19:00 às 07:00, agora às 02h de 02/12 → verdadeiro.
    - `o de 24 h, das 07:00 às 07:00, vale até as 07:00 do dia seguinte`
  - `só a placa em andamento acende`: com dois serviços, um em andamento, um único "Em serviço agora", na placa certa.
  - `a faixa leva para a minha escala`: o link "Ver a minha escala" tem `href="/minha-escala"`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.1: as placas dos próximos serviços, com a do serviço em andamento acesa`.

### Task 4: o mosaico dos módulos e os nomes novos

**Files:**
- Modify:
  - `apps/web/src/lib/modulos.ts`
  - `apps/web/src/routes/_app/index.tsx`
  - `apps/web/src/componentes/instrucoes/AtalhoDeInstrucoes.tsx`
  - `apps/web/src/laboratorio/CartaoLaboratorio.tsx`
  - `apps/web/src/lib/titulo-da-aba.ts`
  - `apps/web/src/routes/_app/estrutura.tsx` (título)
  - `apps/web/src/routes/_app/peculio_.pesquisar.tsx` (título)
- Create:
  - `apps/web/src/componentes/inicio/CartaDoModulo.tsx`
  - `apps/web/src/lib/cartas-da-inicial.ts`
- Test:
  - `apps/web/src/__testes__/mosaico-da-inicial.test.tsx`
  - `modulos.test.tsx` (os nomes)

**Interfaces:**
- **`Modulo` ganha dois campos:**
  - `daFuncao?: true`: a marca "Sua função". Vai na Confecção de escalas, no Pecúlio Geral e na Árvore hierárquica.
  - `naInicial?: (eu: Eu) => boolean`: a carta aparece na tela inicial. Sem o campo, vale `ve`.
- **`IdModulo` ganha `'peculio-digital'`:**
  - `{ nome: 'Pecúlio Digital', situacao: () => 'Contatos e dados dos militares', rota: '/peculio/pesquisar', icone: Search, ve: () => true, itens: [] }`.
  - `moduloDoEndereco` nunca o devolve: o endereço é do módulo `peculio`. Escrever isso num comentário.
- **`peculio`:**
  - `naInicial: (eu) => temAssunto(eu, 'peculio')`;
  - situação: `'Contatos e cadastros'`;
  - o item do trilho "Pesquisar militares" passa a "Pecúlio Digital".
- **`estrutura`:**
  - nome `'Árvore hierárquica'`;
  - situação `'Do CBMPE até a sua seção'`.
- **`cartasDaInicial(eu: Eu, emLaboratorio: boolean): Carta[]`**, com `Carta = { modulo: Modulo | 'laboratorio' | 'retornos'; tamanho: 'grande' | 'largo' | 'normal' }`.
  - A ordem é a da escolha 6 do plano.
  - O tamanho vem da posição: 0 é grande; 1 e 2 são largas; o resto é normal.
  - O Laboratório fica fora quando a tela já está no Laboratório. Os Retornos são só do administrador.
- **`CartaDoModulo`**, com as props `{ nome; situacao; Icone; foto: 'quartel' | null; tamanho; suaFuncao?: boolean; marca?: ReactNode; destaque?: boolean; para?: LinkProps['to']; aoClicar?: () => void }`.
  - **Cantos chanfrados de 14 px**, por `clip-path`. O anel de foco é interno (`inset`, limão, 2 px) e marcado com `data-anel-interno`, porque o `outline` seria cortado.
  - **A arte:**
    - com `foto`, é `quartel.jpg` com uma camada vinho;
    - sem foto, é o ícone grande em marca d'água;
    - usam a foto a Confecção de escalas, as Instruções e o Pecúlio Geral.
  - **O conteúdo:** o ícone, o nome, a situação, "Sua função" e a `marca`.
  - **Ao apontar:** um brilho passa e a carta sobe 2 px (`motion-safe`).
  - **Sem rota:** a carta não é link e fica tracejada, como hoje.
  - **`AtalhoDeInstrucoes`** passa a desenhar a `CartaDoModulo`, com a marca âmbar (o número para ler) e `destaque` (o contorno vinho do adjunto no dia dele, 6.88).
  - **`CartaoLaboratorio`** também passa a desenhar a `CartaDoModulo`, com `aoClicar` abrindo a janela que já abre hoje.
- **A grade:**
  - 4 colunas a partir de `lg`, 3 em `md` e 2 abaixo;
  - as linhas têm 132 px (104 px abaixo de `md`) e se preenchem sem buracos (`grid-auto-flow: dense`);
  - a carta grande ocupa 2×2, a larga 2×1 e a normal 1×1;
  - abaixo de `md`, a grande ocupa a largura toda;
  - no Laboratório, o mosaico fica na coluna da esquerda e as ferramentas em teste à direita, como hoje.

- [ ] **Step 1: Testes que falham:**
  - `o escalante vê as cartas da função primeiro, a primeira grande e as duas seguintes largas`
  - `o militar sem nível de acesso não vê Pecúlio Geral nem Árvore hierárquica e vê Pecúlio Digital`
  - `quem cuida do Pecúlio vê as duas cartas do Pecúlio`
  - `o Laboratório é a última carta, e no Laboratório não aparece`
  - `"Sua função" só nas cartas da função`
  - `a carta com foco mostra o anel`: a carta focada tem `data-anel-interno`.
  - `Pecúlio Digital leva a /peculio/pesquisar`
  - `a aba e o título dizem "Árvore hierárquica" e "Pecúlio Digital"`
  - `a carta das Instruções mantém a marca para ler e o contorno do adjunto`: o caso de `inicio.test.tsx` levado para cá.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar. Atualizar os testes que procuram "Estrutura" e "Pesquisar militares" pelo nome.
- [ ] **Step 4:** `pnpm --filter web test`. Esperado: PASS.
- [ ] **Step 5:** Commit `6.102.1: o mosaico dos módulos, com o Pecúlio Digital e a Árvore hierárquica`.

### Task 5: a busca da tela inicial

**Files:**
- Create:
  - `apps/web/src/componentes/inicio/BuscaDaInicial.tsx`
  - `apps/web/src/lib/busca-da-inicial.ts`
- Modify: `apps/web/src/routes/_app/index.tsx`, que passa a busca ao `AltoDaInicial`.
- Test: `apps/web/src/__testes__/busca-da-inicial.test.tsx`

**Interfaces:**
- **`modulosQueCasam(eu: Eu, texto: string, agora: Date): { id: string; nome: string; situacao: string; para: LinkProps['to'] }[]`**, em `lib/busca-da-inicial.ts`.
  - Procura nas cartas que a pessoa vê (a lista da T4, `cartasDaInicial`).
  - Casa o nome e a situação por `correspondeABusca` (`lib/texto.ts`).
  - O texto vazio não devolve nada.
- **`BuscaDaInicial({ eu, agora })`:**
  - **A caixa:** `role="combobox"`, com `aria-expanded`, `aria-controls` e `aria-activedescendant`. Tem 50 px de altura abaixo de `md`.
  - **Ctrl K** (ou ⌘K) põe o foco nela, só enquanto a tela inicial está aberta.
  - **Grupo "Módulos":** até 5 módulos que casam com o texto.
  - **Grupo "Militares":**
    - só a partir de 3 letras, depois de 300 ms sem digitar, por `consultaDaBusca(texto, '')` (`api/consulta.ts`);
    - até 5 militares, com `postoGrad nomeGuerra`, a matrícula e `lotacaoCaminho` (ou "Sem lotação");
    - mais o item "Ver todos no Pecúlio Digital", que leva a `/peculio/pesquisar?texto=…`.
  - **Mensagens do grupo "Militares":**
    - "Buscando militares…" enquanto a consulta não volta;
    - "Nenhum militar com esse nome." quando não acha ninguém;
    - quando a API recusa, a `message` do `ErroApi`, como o 429 "Muitas buscas em pouco tempo…".
  - **Teclado:** as setas andam pelas opções, Enter abre a opção, e Esc fecha a lista e limpa a escolha.
  - **Destinos:** o militar abre `/peculio/militar/$id` com a busca `{ de: 'pesquisa', texto }`, para "voltar" cair na pesquisa. O módulo abre a rota da carta.

- [ ] **Step 1: Testes que falham** em `busca-da-inicial.test.tsx`:
  - `com 2 letras só aparecem módulos e nenhuma consulta sai`: a falsa da API não é chamada.
  - `espera parar de digitar`: digitar "fal", "falc" e "falca" seguidos, com timers falsos, dispara uma consulta só, com `texto=falca`.
  - `mostra até 5 militares e "Ver todos no Pecúlio Digital"`: o link é `/peculio/pesquisar?texto=falca`.
  - `mostra a frase do 429`: a API responde 429 com `{ erro: 'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.' }`, e a frase aparece.
  - `Ctrl K põe o foco na busca`
  - `a seta e o Enter abrem a ficha do militar`: navega para `/peculio/militar/<id>?de=pesquisa&texto=falca`.
  - `"árvore" acha a Árvore hierárquica só para quem tem nível de acesso`
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.1: a busca da tela inicial acha militares e módulos`.

### Task 6: o rodapé

**Files:**
- Create:
  - `apps/web/src/componentes/inicio/RodapeDaInicial.tsx`
  - `apps/web/src/api/inicio.ts`
- Modify:
  - `apps/web/vite.config.ts` (`define`)
  - `apps/web/src/vite-env.d.ts` (ou o arquivo de declarações do site)
  - `apps/web/src/routes/_app/index.tsx`
- Test: `apps/web/src/__testes__/rodape-da-inicial.test.tsx`

**Interfaces:**
- **Em `api/inicio.ts`:**
  - `consultaRodape(unidadeId: string)`, que chama `GET /api/unidades/:id/rodape` e devolve `RodapeDaUnidade` (T1);
  - `consultaSaude`, que chama `GET /api/saude` com `refetchInterval: 60_000` e `retry: false`.
- **`__VERSAO__: { commit: string | null; data: string }`**, definido no `vite.config.ts`:
  - `commit` = os 7 primeiros de `process.env.VERCEL_GIT_COMMIT_SHA`, ou `null`;
  - `data` = o dia do build em Recife (`aaaa-mm-dd`).
- **`textoDaVersao(v: typeof __VERSAO__): string`**, que devolve `"Versão 1f6a4a6, de 02/12/2026"` ou, sem commit, `"Versão local"`.
- **`RodapeDaInicial({ eu })`:**
  - em cima, a faixa refletiva fina (limão, prata e limão), parada;
  - três colunas a partir de `md` e uma no celular.
- **Coluna 1, a identificação:**
  - `brasao-cbmpe.png`, "Sistema de Gestão - 2º GB" e o nome da unidade de trabalho (`rodape.nome`);
  - o endereço em uma ou duas linhas (logradouro, número, complemento, bairro, cidade/UF e CEP, sem os vazios);
  - quando o endereço vem de cima, ele leva depois "(de <daUnidade>)", em médio, por exemplo "(de 2º GB)";
  - sem endereço na cadeia, a linha some.
- **Coluna 2:** "Telefones de emergência", com os quatro números em links `tel:`. O 193 fica em sinal.
- **Coluna 3, "O sistema":**
  - a luz verde com "Tudo funcionando", quando a saúde responde;
  - a luz âmbar com "Instabilidade", quando falha;
  - "Verificando o sistema", em fraco, enquanto espera;
  - o `textoDaVersao`.
- **Embaixo:** "Você entrou como …" (escolha 9 do plano) e o botão "Sair", pelo `useSair`.

- [ ] **Step 1: Testes que falham:**
  - `mostra o endereço da unidade de trabalho`
  - `o endereço de cima diz de qual unidade vem`: aparece "(de 2º GB)".
  - `sem endereço a linha some`
  - `"Instabilidade" quando a saúde falha e "Tudo funcionando" quando responde`
  - `o 193 é um link tel:193`
  - `textoDaVersao com e sem commit`
  - `"Você entrou como" com e sem nível de acesso`
  - `Sair chama a saída`
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.1: o rodapé da tela inicial, com o endereço, os telefones de emergência e a situação do sistema`.

### Task 7: verificação, revisão e envio

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, todos com saída 0.
- [ ] Rodar o site local com dados fictícios e conferir as telas:
  - em 1440, 1024, 768 e 390 px;
  - como escalante, como militar sem nível de acesso e no Laboratório;
  - com e sem avisos, com uma placa acesa (relógio do teste) e com o teclado (Tab até as cartas e Ctrl K);
  - pedindo menos movimento ao sistema.
- [ ] Entrar pelo login: a animação pousa na foto, e a saudação recebe o foco.
- [ ] No diff, nenhuma matrícula `990`, nenhum `.env` e nenhuma migração.
- [ ] Revisão final do branch com o Opus medium (model explícito). Corrigir os Critical e os Important, cada um com um teste que falhava antes.
- [ ] Push da branch `fase6-102-1-tela-inicial-base`. Mandar à PLANEJAMENTO o resumo: as escolhas (com o custo, se erradas), o que ficou de fora de propósito e os minors adiados.
