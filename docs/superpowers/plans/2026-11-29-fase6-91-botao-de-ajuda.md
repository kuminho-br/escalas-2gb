# 6.91 O botão de ajuda nas telas de escalas (plano de implementação)

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** um botão "?" ao lado do título de cada tela do módulo de escalas.
- Ele abre uma janela flutuante no canto, com a ajuda daquela tela, sem travar a tela.
- As funções complexas (permutas, escalar e remover em lote e pré-escala) têm uma ajuda própria, que só aparece quando a função está ligada.
- Os textos ficam nas Configurações. O sistema já vem com um texto inicial, e o gestor de cada unidade pode adaptá-lo para a sua unidade e as de baixo.

**Arquitetura:**
- **Banco:** uma tabela de textos por unidade e chave (`ajuda_texto`).
- **Texto em vigor:** o da própria unidade, ou o da unidade de cima mais próxima que tenha, ou o texto inicial que vem no código. É a herança de hoje dos parâmetros, mas sem vigência por mês.
- **Rotas:** a leitura dos textos em vigor de uma unidade, e a escrita (e o "voltar ao de cima") só para quem tem gestão naquela unidade.
- **Site:**
  - um componente `BotaoDeAjuda`, que a `Moldura` mostra quando a tela passa a chave;
  - uma janela flutuante não modal;
  - uma seção "Ajuda" nas Configurações da escala.

**Tecnologia:** API Hono + Postgres (PGlite nos testes), contratos zod, React 19 + TanStack, Vitest + Testing Library.

**Spec:** as linhas de 29/11/2026 em `docs/decisoes.md` sobre o botão de ajuda, e a linha 6.91 do roadmap.

## Restrições gerais

- Branch `fase6-91-botao-de-ajuda`. Uma entrega e um PR.
- Migração `0059_ajuda_texto.sql`, ou o próximo número livre. Uma transação só, idempotente e sem `public.` (vale para o real e para o espelho). Com a auditoria da tabela, no padrão das outras.
- **As chaves** (lista fixa em `pacotes/contratos`, com o rótulo de cada uma):
  - telas do módulo de escalas:
    - `grade` ("Grade geral");
    - `escala-do-mes` ("Escala do mês");
    - `efetivo-por-dia` ("Efetivo por dia");
    - `oficiais` ("Escala dos oficiais");
    - `voluntariado` ("Voluntariado");
    - `cotas` ("Cotas");
    - `militares` ("Militares");
    - `turnos` ("Turnos");
    - `escalas` ("Escalas");
    - `feriados` ("Feriados");
    - `configuracoes-da-escala` ("Configurações da escala");
  - funções:
    - `permutas` ("Permutas");
    - `lote` ("Escalar e remover em lote");
    - `pre-escala` ("Pré-escala").
  - O "dar função arrastando" não tem chave: a ajuda da Escala do mês e a do Efetivo por dia o explicam.
- **O formato do texto:** texto simples. Linhas em branco separam parágrafos, e cada linha começando com "1.", "2." e assim por diante, ou com "- ", é um item. Nada de HTML, nem de Markdown. A tela mostra com `whitespace-pre-line`, sem `dangerouslySetInnerHTML`. Máximo de 4000 caracteres.
- **Quem muda:**
  - o gestor da unidade (papel `GESTAO` naquela unidade, ou acima dela) muda o texto da unidade e vale para as de baixo;
  - o administrador, na raiz, muda o texto da corporação;
  - ninguém muda o texto de outra unidade fora da sua árvore.
- **Quem lê:** qualquer conta com sessão. A ajuda não é dado sensível, e quem só consulta uma unidade (as camadas de visão) também vê a Grade. Se a leitura exigisse `CADASTRO`, essa pessoa receberia 403.
- **Textos iniciais:**
  - ficam todos em `apps/api/src/ajuda/textos-iniciais.ts`, num lugar só, para o usuário rever;
  - a DESENVOLVIMENTO escreve um rascunho curto de cada um, em português simples e sem jargão, a partir dos documentos do repositório: `docs/negocio/glossario.md`, as regras e as decisões;
  - o da Grade geral segue as etapas de produzir a escala do mês, na ordem em que o sistema as pede hoje; o rascunho é conferido pela VALIDAÇÃO e pelo usuário antes do piloto.
- **Textos fixos:**
  - botão: nome acessível "Ajuda: {nome da tela}" e dica "Ajuda";
  - janela: título "Ajuda: {nome}" e botão "Fechar";
  - Configurações: seção "Ajuda" na aba da escala, com "Mudar", "Voltar ao texto de cima" e a origem ("Texto inicial do sistema", "Vem do {sigla}" ou "Desta unidade").
- **Tela:** ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px.
- **Antes de entregar:** `pnpm test && pnpm typecheck && pnpm build:vercel`.
- **Modelos:** execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Texto com tags ou script:** aparece como texto, nunca como marcação. O teste usa `<img src=x onerror=...>` no texto.
2. **Gestor de outra unidade:** `PUT /unidades/:u/ajuda/:chave` com um gestor que não tem gestão em `:u` dá 403, e nada é gravado.
3. **Voltar ao texto de cima:** apagar o texto da unidade faz a tela mostrar o da unidade de cima, ou o inicial, sem recarregar a página.
4. **Janela aberta e a tela em uso:** a janela não prende o foco nem cobre o conteúdo no celular. Esc fecha a janela, mas só quando o foco está nela.
5. **Chave desconhecida:** a rota responde 400, e a tela nunca mostra um botão sem texto.

---

### Tarefa 1: o banco e as rotas dos textos de ajuda

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0059_ajuda_texto.sql`.
- Criar: `apps/api/src/ajuda/textos-iniciais.ts` e `apps/api/src/ajuda/rotas.ts` (registrar no app como os outros módulos).
- Criar: `pacotes/contratos/src/ajuda.ts` (exportar em `index.ts`).
- Teste: `apps/api/test/migracao-0059.test.ts` e `apps/api/test/ajuda.test.ts`.

**Interfaces:**
- Produz (migração): `ajuda_texto (id uuid pk, unidade_id uuid not null references unidade, chave text not null, texto text not null check (char_length(texto) between 1 and 4000), atualizado_por uuid references usuario, atualizado_em timestamptz not null default now(), unique (unidade_id, chave))`, com a auditoria.
- Produz (contratos):
  ```ts
  export const CHAVES_DE_AJUDA = [...] as const; // as 14 chaves da lista, com o rótulo de cada uma em `ROTULO_DA_AJUDA`
  export type TextoDeAjuda = { chave: ChaveDeAjuda; rotulo: string; texto: string; origem: 'inicial' | 'herdada' | 'propria'; deQuem: { id: string; sigla: string } | null };
  export const NovoTextoDeAjuda = z.object({ texto: z.string().trim().min(1).max(4000) });
  ```
- Produz (rotas):
  - `GET /unidades/:u/ajuda` (só sessão; 404 se a unidade não existe): os textos em vigor, um por chave, na ordem da lista.
  - `PUT /unidades/:u/ajuda/:chave` (`GESTAO`): grava o texto da unidade. Responde 400 para chave desconhecida ou texto vazio.
  - `DELETE /unidades/:u/ajuda/:chave` (`GESTAO`): volta ao texto de cima (apaga a linha da unidade; sem linha, responde 204 sem erro).
- A busca da unidade de cima segue o caminho da árvore (`caminho @>`), como os parâmetros.

- [ ] **Passo 1: os testes que falham**
  - `it('a 0059 roda duas vezes')`
  - `it('sem nenhum texto gravado, vale o inicial')`
  - `it('o texto da corporação vale para as unidades de baixo')`
  - `it('o texto da própria unidade vence o de cima')`
  - `it('o gestor muda o texto da unidade; o escalante recebe 403')`
  - `it('quem só consulta a unidade lê a ajuda')`
  - `it('o gestor de outra unidade recebe 403 e nada é gravado')`
  - `it('chave desconhecida e texto vazio dão 400; texto acima de 4000 caracteres dá 400')`
  - `it('DELETE volta ao texto de cima')`
  - `it('a varredura de isolamento passa com a rota nova')`: veja `registros-alheios.ts`.
- [ ] **Passo 2:** rodar `pnpm --filter api test ajuda migracao-0059`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os mesmos testes e `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.91: o banco e as rotas dos textos de ajuda`.

### Tarefa 2: o botão "?" e a janela flutuante

**Arquivos:**
- Criar: `apps/web/src/api/ajuda.ts` (a consulta dos textos).
- Criar: `apps/web/src/componentes/ajuda/BotaoDeAjuda.tsx` e `apps/web/src/componentes/ajuda/JanelaDeAjuda.tsx`.
- Modificar: `apps/web/src/componentes/Moldura.tsx`. Novo parâmetro `ajuda?: ChaveDeAjuda`. Quando existe, o `BotaoDeAjuda` aparece à direita do título. Com `tituloOculto` (a Grade em tela cheia), o botão não aparece.
- Modificar: `apps/web/src/componentes/ListaDetalhe.tsx`. Ganha o mesmo `ajuda` e o repassa à `Moldura`. Militares, Turnos e Escalas usam a `ListaDetalhe`, e não a `Moldura`.
- Modificar: as telas do módulo de escalas, uma linha em cada, passando a chave:
  - pela `Moldura`: `grade.tsx`, `escala-do-mes.tsx`, `efetivo-por-dia.tsx`, `oficiais.tsx`, `voluntariado.tsx`, `cotas.tsx`, `feriados.tsx` e `configuracoes-da-escala.tsx`;
  - pela `ListaDetalhe`: `militares.tsx`, `servicos.tsx` (Turnos) e `escalas.tsx`;
  - a tela de ordem de escalação (`escalas_.$id.ordem.tsx`) usa a chave `escalas`.
- A tela que tem duas `Moldura` (a do estado vazio, como "Nenhuma escala ativa") passa a chave nas duas.
- Teste: `apps/web/src/__testes__/ajuda.test.tsx`.

**Interfaces:**
- Consome: `GET /unidades/:u/ajuda`, pela unidade de trabalho (`eu.unidade.id`).
- Produz:
  ```ts
  BotaoDeAjuda({ chave }: { chave: ChaveDeAjuda })
  ```
  O botão pequeno com o "?". Ao clicar, abre a `JanelaDeAjuda`.
- Produz:
  ```ts
  JanelaDeAjuda({ chave, aoFechar }: { chave: ChaveDeAjuda; aoFechar: () => void })
  ```
  - É um painel fixo no canto de baixo à direita, `role="dialog"`, com `aria-modal="false"`.
  - Não tem fundo escurecido e não prende o foco: a tela atrás continua usável.
  - Tem o título "Ajuda: {nome}", o texto (`whitespace-pre-line`) e o botão "Fechar". Esc fecha quando o foco está dentro dele.
  - No celular, ocupa a largura da tela menos a margem, com altura máxima de 60% da tela e rolagem própria.
  - Abre uma janela por vez: abrir outra troca o conteúdo.

- [ ] **Passo 1: os testes que falham**
  - `it('a Moldura mostra o botão de ajuda quando a tela passa a chave')`
  - `it('clicar abre a janela com o texto da unidade')`
  - `it('a janela não tem fundo e não trava a tela')`: a página atrás continua clicável.
  - `it('Esc e Fechar fecham')`
  - `it('texto com tags aparece como texto')`
  - `it('toda tela do módulo de escalas tem o botão')`: percorra as rotas da lista.
  - `it('uma tela sem a chave não mostra o botão')`
  - `it('a Grade em tela cheia não mostra o botão')`
  - `it('Militares, Turnos e Escalas mostram o botão pela ListaDetalhe')`
  - `it('salvar o texto nas Configurações muda a janela sem recarregar')`: a consulta `['ajuda', unidadeId]` é invalidada.
- [ ] **Passo 2:** rodar `pnpm --filter web test ajuda`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir nas três larguras.
- [ ] **Passo 5:** commit `6.91: o botão de ajuda e a janela flutuante`.

### Tarefa 3: a ajuda das funções (permutas, lote e pré-escala)

**Arquivos:**
- Modificar: a faixa do lote (`apps/web/src/componentes/grade/lote/FaixaDoLote.tsx`), o modo Permutas (o botão do modo e a faixa de registrar, em `apps/web/src/componentes/permutas/`) e a pré-escala (`apps/web/src/componentes/escala-do-mes/GerarPreEscala.tsx`): cada um mostra o seu `BotaoDeAjuda` com a chave da função.
- **A pré-escala é uma janela modal** (`Dialog`): tudo o que fica fora dela fica inerte enquanto ela está aberta. Por isso, ali a ajuda não abre na janela flutuante, e sim dentro do próprio `Dialog`, como um bloco que abre e fecha logo abaixo do título. O `BotaoDeAjuda` ganha o modo `dentro` para isso.
- Do mesmo modo, no celular, se o painel da permuta abrir como `Dialog`, a ajuda das permutas usa o modo `dentro`.
- Teste: `apps/web/src/__testes__/ajuda-das-funcoes.test.tsx`.

O que muda:
- **O botão "?" de cada função só aparece quando a função está ligada.**
  - Para o lote e as permutas: com a faixa ou o modo ligados.
  - Para a pré-escala: com a área de gerar a pré-escala aberta.
- Cada um abre a ajuda só daquela função, e não a da tela.
- Com a função desligada, o botão some. A janela, se estiver aberta com a ajuda dela, fecha.

- [ ] **Passo 1: os testes que falham**
  - `it('a ajuda do lote só aparece com o lote ligado')`
  - `it('a ajuda das permutas só aparece com o modo Permutas ligado')`
  - `it('a ajuda da pré-escala só aparece na área de gerar')`
  - `it('a ajuda da pré-escala abre dentro da janela, e não atrás dela')`
  - `it('desligar a função fecha a janela da ajuda dela')`
  - `it('cada botão abre o texto da própria função')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.91: a ajuda própria das funções`.

### Tarefa 4: os textos nas Configurações

**Arquivos:**
- Modificar: `apps/web/src/routes/_app/configuracoes-da-escala.tsx` (nova seção "Ajuda" em `secoes`) e `apps/web/src/lib/configuracoes.ts` (a aba nova em `ABAS_DA_ESCALA`).
- Criar: `apps/web/src/componentes/configuracoes/TextosDeAjuda.tsx`.
- Teste: `apps/web/src/__testes__/configuracoes-ajuda.test.tsx`.

O que muda:
- **A seção "Ajuda":**
  - Lista as 14 chaves com o rótulo e a origem do texto ("Texto inicial do sistema", "Vem do {sigla}" ou "Desta unidade").
  - Cada linha tem "Mudar".
  - "Mudar" abre uma janela com um campo de texto grande e o contador de caracteres. Salvar grava o texto da unidade.
  - A linha que já tem texto próprio também tem "Voltar ao texto de cima".
- **Quem não tem gestão:** vê a lista, sem "Mudar" nem "Voltar ao texto de cima", como as outras abas.
- Depois de salvar, a janela de ajuda da tela mostra o texto novo sem recarregar.

- [ ] **Passo 1: os testes que falham**
  - `it('a seção Ajuda lista as 14 chaves com a origem')`
  - `it('o gestor muda o texto e a origem vira "Desta unidade"')`
  - `it('Voltar ao texto de cima mostra "Vem do {sigla}"')`
  - `it('quem não é gestor não tem Mudar')`
  - `it('o campo para em 4000 caracteres')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir nas três larguras.
- [ ] **Passo 5:** commit `6.91: os textos de ajuda nas Configurações`.

### Tarefa 5: os textos iniciais

**Arquivos:**
- Modificar: `apps/api/src/ajuda/textos-iniciais.ts` (o conteúdo das 14 chaves).
- Teste: `apps/api/test/ajuda-textos-iniciais.test.ts`.

O que fazer:
- Escrever o texto inicial de cada chave, em português simples e sem jargão, curto (até 1200 caracteres) e como passos quando a tela for uma sequência.
- O da Grade geral descreve as etapas de produzir a escala do mês, na ordem em que o sistema as pede hoje. Confira a ordem nas telas e nos documentos, e não invente etapa que o sistema não tem.
- Os das funções (permutas, lote e pré-escala) explicam só a função: o que ela faz, como se liga e como se desliga.
- Cada texto termina com a linha "Este texto pode ser mudado em Configurações da escala.".
- Os textos são um rascunho para o usuário conferir. Liste no resumo da entrega o que não deu para confirmar nos documentos.

- [ ] **Passo 1: os testes que falham**
  - `it('toda chave tem texto inicial')`
  - `it('nenhum texto passa de 1200 caracteres')`
  - `it('nenhum texto tem marcação (< ou >)')`
- [ ] **Passo 2:** rodar o teste. Esperado: FALHA.
- [ ] **Passo 3:** escrever os textos.
- [ ] **Passo 4:** rodar o teste. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.91: os textos iniciais da ajuda`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, com o aviso de que a 0059 deve ser aplicada no merge, e a lista do que os textos iniciais não confirmaram.
