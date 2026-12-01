# 6.97 Acabamentos de tela (retorno do teste real da 1ª SB): plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** seis acabamentos de tela, numa entrega só, a pedido do usuário.
- No Efetivo por dia, a patente, o nome e a matrícula ficam sempre inteiros, e o trecho que emenda dois turnos pode voltar para "Alocados sem função".
- A permuta fica visível em qualquer largura, na Escala do mês e no Efetivo por dia.
- "Adicionar serviço" sempre diz o nome do serviço.
- A Grade ganha uma segunda caixa de busca.
- O "Acesso ao sistema" da ficha passa a usar o rótulo novo da lotação.

**Arquitetura:**
- Quase tudo é só de tela.
- Duas mudanças pequenas na API:
  - a operação `POST /alocacoes/movimentos` (6.76) aceita tirar a função de mais de uma alocação do mesmo militar em turnos diferentes;
  - os contratos passam a levar a permuta para a Escala do mês e o rótulo da lotação para os níveis de acesso.
- Sem migração.

**Tecnologia:** API Hono + Postgres (PGlite nos testes), contratos zod, React 19, Vitest + Testing Library.

**Spec:** as linhas de 01/12/2026 em `docs/decisoes.md` sobre o Efetivo por dia, a permuta visível, o "Adicionar serviço", a segunda busca e o rótulo no Acesso ao sistema, e a linha 6.97 do roadmap.

## Restrições gerais

- Branch `fase6-97-acabamentos-de-tela`, a partir da main depois da 6.96. Uma entrega e um PR.
- No Efetivo por dia, nenhum dado fica escondido: a patente, o nome de guerra e a matrícula aparecem sempre inteiros, em qualquer largura. Isso desfaz a escolha da 6.90 de esconder a matrícula abaixo de 9rem. Se for preciso, o cartão cresce: dois cartões por linha a partir de `lg`, e um por linha abaixo disso.
- Textos fixos:
  - a segunda caixa: "Buscar outro militar";
  - a dica do trecho que emenda, sobre uma vaga: "Mude pela Escala do mês: ele emenda mais de um turno nesta função." (a de hoje);
  - a permuta: ⇄, o nome de quem saiu riscado e o de quem entrou ao lado.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`.
- Telas: ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px, sem rolagem lateral.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Turno de 4 horas com nome longo e permuta no celular:** patente, nome, matrícula e permuta aparecem inteiros. A linha da régua tem altura para isso.
2. **Trecho que emenda dois turnos solto em "Alocados sem função":**
   - o militar continua nos dois turnos, sem função, e aparece no grupo de cada turno;
   - o Desfazer devolve os dois à vaga;
   - se outra pessoa mudou um dos dois no meio, a resposta é 409 com a frase de sempre, e nada é gravado pela metade.
3. **Trecho que emenda e tem acúmulo:** continua parado, com a dica do acúmulo, como hoje.
4. **Segunda busca vazia:** a Grade se comporta como hoje. Com as duas preenchidas, mostra quem combina com uma OU com a outra.
5. **A segunda busca e o endereço:** o valor fica no endereço, como a primeira (`busca2`). Voltar no navegador põe as duas de novo.

---

### Tarefa 1: Efetivo por dia com os dados inteiros e o cartão maior

**Arquivos:**
- Modificar: `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx` e `apps/web/src/componentes/Placa.tsx` (a variante `empilhada` da 6.90).
  - A matrícula não some mais abaixo de 9rem.
  - A linha da régua passa de `h-12` para `h-16` (três linhas: nome, matrícula e a permuta da Tarefa 3) em toda guarnição.
  - O nome continua quebrando no meio da palavra (`overflow-wrap: anywhere`) quando não cabe.
- Modificar: `apps/web/src/routes/_app/efetivo-por-dia.tsx:214`. Os cartões passam a ocupar metade da largura a partir de `lg`, com `grid-cols-1 lg:grid-cols-2`, no lugar de `minmax(24rem, 1fr)`.
- Teste: `apps/web/src/__testes__/efetivo-por-dia.test.tsx`.

- [ ] **Passo 1: os testes que falham**
  - `it('a matrícula aparece em qualquer largura do trecho')`: com o trecho estreito, a matrícula está à vista e não só na dica.
  - `it('a linha da régua tem h-16')`.
  - `it('os cartões ficam em duas colunas a partir de lg')`: confere a classe da grade.
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador, com um turno de 4 horas e nome longo, nas três larguras.
- [ ] **Passo 5:** commit `6.97: Efetivo por dia com patente, nome e matrícula sempre inteiros`.

### Tarefa 2: o trecho que emenda dois turnos volta para "Alocados sem função"

**Arquivos:**
- Modificar: `pacotes/contratos/src/escala-do-mes.ts:198`, onde `Movimentos` passa de `max(2)` para `max(4)`.
- Modificar: `apps/api/src/escala/alocacoes.ts:311` (`moverNoTurno`). A exigência de "mesmo dia, mesma escala e mesma faixa" passa a valer só quando algum movimento tem `para`.
  - Quando todos os movimentos têm `para: null` e são do mesmo militar, eles podem ser de faixas diferentes, inclusive do dia anterior que passa da meia-noite.
  - O resto da conferência continua: a posição de agora igual a `de`, sem acúmulo, numa transação só.
- Modificar: `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx` e `apps/web/src/componentes/dar-funcao/` (o `Pegavel` ganha `alocacoes`, a lista das alocações do trecho, e `soSemFuncao: boolean`).
  - O trecho que emenda e não tem acúmulo passa a ser pegável.
  - Ele só pode ser solto em "Alocados sem função", em qualquer grupo de um dos turnos dele. Sobre uma vaga, ele fica apagado com a dica de hoje.
  - Soltar chama `mover` com um movimento `para: null` por alocação. O Desfazer devolve as duas.
  - "Remover", no painel, continua tirando o serviço inteiro, como hoje.
- Teste: `apps/api/test/movimentos-no-turno.test.ts` e `apps/web/src/__testes__/efetivo-por-dia-arrastar.test.tsx`.

- [ ] **Passo 1: os testes que falham**
  - API: `it('tirar a função de duas alocações do mesmo militar em turnos emendados, numa operação só')`.
  - API: `it('com algum para, continua exigindo o mesmo turno')`.
  - API: `it('se um dos dois mudou, 409 e nada gravado')`.
  - Site: `it('o trecho que emenda se pega e só acende "Alocados sem função"')`.
  - Site: `it('solto, ele aparece nos dois turnos da faixa; o Desfazer devolve os dois')`.
  - Site: `it('o trecho que emenda com acúmulo continua parado')`.
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.97: o trecho que emenda dois turnos volta para Alocados sem função`.

### Tarefa 3: a permuta visível em qualquer largura

**Arquivos:**
- Modificar: `pacotes/contratos/src/escala-do-mes.ts`. `OcupanteDaVaga` ganha `permuta?: { numero: string; deixou: { posto: string; nomeGuerra: string } }`. A montagem da escala do mês passa a ler a permuta autorizada da alocação, como a Grade já faz.
- Modificar: `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx` (a `PlacaDoOcupante`). Mostra ⇄, o nome de quem saiu riscado e, ao lado, o de quem entrou, com a dica "Permuta nº {numero}".
- Modificar: `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx:141-142`. O `data-permuta-de` deixa de ser `hidden … @min-[16rem]:inline-flex` e passa a ocupar a terceira linha da placa, em qualquer largura.
- Teste: o teste da leitura da escala do mês na API, `apps/web/src/__testes__/escala-do-mes.test.tsx` e `efetivo-por-dia.test.tsx`.

- [ ] **Passo 1: os testes que falham**
  - API: `it('a escala do mês traz a permuta autorizada no ocupante')`.
  - Site: `it('a Escala do mês mostra ⇄, quem saiu riscado e quem entrou')`.
  - Site: `it('no Efetivo, a permuta aparece também no trecho estreito')`.
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.97: a permuta visível na Escala do mês e no Efetivo, em qualquer largura`.

### Tarefa 4: o nome do serviço, a segunda busca e o rótulo no Acesso ao sistema

**Arquivos:**
- Modificar: `apps/web/src/componentes/grade/AdicionarServico.tsx:54`. Com um serviço só, aparece o nome dele como texto, no mesmo lugar do seletor. Com mais de um, o seletor continua.
- Modificar: `apps/web/src/lib/busca-da-grade.ts` (`busca2` no endereço) e `apps/web/src/routes/_app/grade.tsx:149-159`.
  - A segunda caixa, "Buscar outro militar", fica ao lado da primeira.
  - O filtro vira "combina com a primeira OU com a segunda", pela mesma regra de nome e matrícula.
  - Com a segunda vazia, nada muda.
- Modificar: `pacotes/contratos/src/usuarios.ts`. O nível de acesso na ficha ganha `unidadeRotulo`, montado por `rotuloDaLotacao` (6.92) na rota.
- Modificar: `apps/web/src/componentes/militares/AcessoAoSistema.tsx:181` e `:184`. Passam a mostrar `unidadeRotulo` no lugar de `unidadeSigla`. A escolha da unidade ao dar um nível usa o `rotulo` de `unidadesParaPapel`, que já existe desde a 6.92.
- Teste: `apps/web/src/__testes__/grade-acabamento.test.tsx` (ou um arquivo novo `grade-segunda-busca.test.tsx`) e `apps/web/src/__testes__/acesso-ao-sistema.test.tsx`.

- [ ] **Passo 1: os testes que falham**
  - `it('com um serviço só, o nome aparece em Adicionar serviço')`.
  - `it('a segunda busca soma: mostra quem combina com a primeira ou com a segunda')`.
  - `it('busca2 fica no endereço')`.
  - `it('o Acesso ao sistema mostra "1ª SB / 2º GB"')`.
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir nas três larguras.
- [ ] **Passo 5:** commit `6.97: nome do serviço, segunda busca e rótulo no Acesso ao sistema`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
