# 6.158 — Efetivo do dia na Visualização

> **Para quem executa:** use superpowers:executing-plans. A tarefa de tela pede a skill frontend-design:frontend-design. Antes de abrir o PR: `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** uma tela nova na Visualização de escalas, para toda conta e só de leitura. Ela mostra a foto do dia: todas as escalas de uma unidade num dia de serviço (das 08h de D às 08h de D+1), com um bloco por turno, um cartão por guarnição e uma linha por função.

**Origem:** item 158 do pool da VALIDAÇÃO; decisão do usuário de 09/12/2026; mockup aprovado no mesmo dia.

**Mockup (quase gabarito):** `docs/telas/refatoracao/visualizacao/` (`index.html`, `visualizacao.css`, `visualizacao.js`), na seção "Efetivo do dia (158)".
- Os arquivos estão na branch `docs-manual-visualizacao`. Leia com `git show origin/docs-manual-visualizacao:docs/telas/refatoracao/visualizacao/index.html` (e os outros dois).
- No `.js`, a montagem está em `efetivoDoDia`, `telaEfetivo` e `cardGuar`.
- Siga a disposição, as medidas, as cores, os textos e os movimentos. Liste cada desvio no PR, com o motivo.

**Sem migração.**

## Como é hoje

- **O módulo Visualização** ([apps/web/src/lib/modulos.ts](../../../apps/web/src/lib/modulos.ts), id `visualizacao`) tem dois itens no trilho: "Minha escala" (`/minha-escala`) e "Escalas" (`/escalas-da-corporacao`).
- **A API da Visualização** está em [apps/api/src/escala/visualizacao-rotas.ts](../../../apps/api/src/escala/visualizacao-rotas.ts).
- **Quem vê cada estado da escala** está em [visibilidade.ts](../../../apps/api/src/escala/visibilidade.ts), na função `visibilidadeDoMes`:
  - a publicada, a retificada e a remessada: toda conta;
  - a prévia: quem é da unidade ou das de baixo, ou quem está escalado nela;
  - o rascunho: ninguém.
- **O endereço `/efetivo-do-dia` já existe:** ele leva ao Efetivo por dia da Confecção ([efetivo-do-dia.tsx](../../../apps/web/src/routes/_app/efetivo-do-dia.tsx)). **Não usar este endereço.**
- **A montagem da Confecção não serve aqui.** É a `montarEfetivoDoDia`, em [apps/api/src/efetivo/efetivo-do-dia.ts](../../../apps/api/src/efetivo/efetivo-do-dia.ts):
  - usa o dia do calendário (00h às 24h);
  - não filtra a escala pelo estado;
  - exige a leitura da escala na unidade.

  Ela não muda nesta entrega.

## Decisões (do usuário, 09/12)

1. **Quem usa:** toda conta, no módulo Visualização, só para ver. Sem arrastar, sem pool, sem cota e sem nenhum controle que grave.
2. **Unidade e dia:** a unidade abre na lotação da pessoa (sem lotação, na primeira unidade da árvore). O dia é o dia de serviço, das 08h de D às 08h de D+1.
3. **O que entra:** todas as escalas da unidade, por turno, guarnição e função.
4. **Quem vê cada escala:** vale a regra de `visibilidadeDoMes`. A escala que a pessoa não pode ver não entra na foto; o rascunho nunca entra.
5. **Afastado:** quem está afastado no dia não aparece.
6. **Não precisa ser igual ao Efetivo por dia da Confecção.**

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. O endereço é `/efetivo-da-corporacao`**, no padrão de `/escalas-da-corporacao`.
  - O título da tela e da aba é "Efetivo do dia".
  - O item do trilho se chama "Efetivo do dia" e fica abaixo de "Escalas".
  - O item "Grade" do mockup entra com a 6.159.
- **B. Sem o botão "Gerar PDF" nesta entrega.** O botão entra com a 6.161, que cria o PDF e o histórico. Aqui ele não aparece; é um desvio listado no PR.
- **C. A que dia de serviço pertence um serviço:** ao dia D, quando ele começa entre as 08h de D e as 08h de D+1 (`alocacao.data` mais `turno.inicio`).
  - O turno B das 20h às 08h, começando em D, é de D.
  - Um turno que começa às 06h de D+1 também é de D.
- **D. Os blocos de turno** juntam as alocações pelo turno (a letra, o início e o fim). Ficam em ordem de início, a partir das 08h.
  - Título: "Turno {letra}", com "{início} às {fim}".
  - Quando o fim cai no dia seguinte, ele aparece como "8h de qua 9", igual ao mockup.
  - A régua marca a posição do turno nas 24 h do dia de serviço.
- **E. O cartão da guarnição** aparece no bloco do turno quando há ao menos um militar nela naquele turno.
  - Mostra o nome, a descrição e a viatura da versão do mês.
  - "Ativada" quando toda função da composição tem pelo menos o mínimo ocupado no turno. Senão, "Não ativada", com o cartão cinza.
  - As vagas que faltam para o mínimo aparecem tracejadas e escritas "vaga".
  - É uma regra simples, por turno, e não a ativação da Confecção (decisão 6).
- **F. Ficam fora dos cartões**, porque a tela é "por guarnição e função":
  - a alocação sem guarnição ou sem função (por exemplo, o Pronto ainda sem vaga);
  - o serviço sem escala;
  - o expediente.
- **G. A linha da função** mostra, como no mockup:
  - a função e a patente;
  - o ponto na cor do serviço, com o nome do serviço na dica;
  - o nome de guerra e a matrícula.

  Quem ocupa por acúmulo aparece também na função acumulada.
  **Atenção:** hoje a escala aberta da Visualização esconde a matrícula (`paraACorporacao`). Aqui o mockup aprovado a mostra, e o PDF do modelo também.
- **H. A prévia aparece em três lugares:**
  - no cartão da escala em prévia: "{escala}, prévia", em âmbar;
  - no alto da tela: "Uma escala em prévia" (ou "N escalas em prévia");
  - no pé, na lista "Escalas do dia:", que tem uma etiqueta por escala, com a cor e o estado ("Publicada", "Prévia", "Em retificação").
- **I. Dia sem nada aberto para a pessoa:** a tela diz "Nenhuma escala da {sigla} está aberta para você neste dia." e, embaixo, "A prévia só aparece para a unidade e as de baixo; a publicada, para toda a corporação."
- **J. O dia em que a tela abre** é o dia de serviço em curso. Antes das 08h de Recife, é o dia anterior.
  - "Hoje" aparece quando o dia mostrado não é esse.
  - As setas andam um dia de cada vez.
  - O dia e a unidade vão no endereço (`?dia=aaaa-mm-dd&unidade=…`).

## Review Focus

1. **Virada de mês:**
   - O dia de serviço de 31/12 leva o turno B, que começa em 31/12 e termina em 01/01. A visibilidade é a de dezembro, o mês da alocação.
   - Um serviço que começa às 06h de 01/01 também entra em 31/12, mas a visibilidade dele é a de janeiro.

   Testar os dois casos.
2. **Prévia de outra unidade:**
   - A conta lotada em outra seção não vê a prévia, e o cartão some.
   - Se só sobrava a prévia, aparece a mensagem da decisão I.
   - Quem está escalado na prévia a vê.
3. **Afastado no dia, com a alocação já gravada** (o afastamento foi lançado depois): o militar não aparece, e a função dele conta como vaga.
4. **Desempenho:** a visibilidade é calculada uma vez por escala e mês, e não uma vez por alocação. `visibilidadeDoMes` já guarda o que calcula dentro do pedido.
5. **Conta sem militar** (o administrador de instalação): a tela abre na primeira unidade da árvore e funciona.

---

### Task 1: a API do Efetivo do dia da Visualização

**Arquivos:**
- Criar: `apps/api/src/escala/efetivo-da-corporacao.ts`
- Modificar: `apps/api/src/escala/visualizacao-rotas.ts`, com a nova rota `GET /visualizacao/unidades/:u/efetivo/:dia`. A sessão do `'/visualizacao/*'` já a cobre.
- Modificar: `pacotes/contratos`, com o tipo `EfetivoDaCorporacao` junto dos tipos da Visualização.
- Teste: `apps/api/test/efetivo-da-corporacao.test.ts`. Os militares são fictícios e têm a marca `de_teste`.

**Interfaces (produz):**

```ts
export type LinhaDaFuncaoNaCorporacao =
  | { funcao: string; vaga: false; posto: string; nomeGuerra: string; matricula: string; servico: { nome: string; cor: string } }
  | { funcao: string; vaga: true };
export type GuarnicaoNaCorporacao = { guarnicaoId: string; nome: string; descricao: string | null; viatura: string | null; ativada: boolean; escala: { nome: string; estado: 'previa' | 'publicada' | 'retificada' | 'remessada' }; linhas: LinhaDaFuncaoNaCorporacao[] };
export type TurnoNaCorporacao = { letra: string; inicio: string; fim: string; fimNoDiaSeguinte: boolean; guarnicoes: GuarnicaoNaCorporacao[] };
export type EfetivoDaCorporacao = {
  dia: string; unidadeId: string; unidadeSigla: string;
  turnos: TurnoNaCorporacao[];
  escalas: { escalaId: string; nome: string; cor: string; estado: 'previa' | 'publicada' | 'retificada' | 'remessada'; emRetificacao: boolean }[];
};
```

- `montarEfetivoDaCorporacao(c: Consulta, usuarioId: string, unidadeId: string, dia: string): Promise<EfetivoDaCorporacao>`
- **A cor da escala** na lista do pé é a do primeiro serviço dela no dia, pela ordem de início.
- **A rota responde 400** para o dia fora do formato `aaaa-mm-dd` **e 404** para a unidade que não existe.

- [ ] **Step 1: os testes falhando.**
  - **Unidade com a escala ordinária publicada.** No turno A (08h–20h), o ABT tem Chefe e Motorista; a composição pede 1 e 1. No turno B (20h–08h), o ABT tem só o Chefe.
    - O resultado tem dois turnos, A e B, nessa ordem.
    - No A, o ABT está `ativada: true`.
    - No B, está `ativada: false`, com a linha `{ funcao: 'Motorista', vaga: true }`.
  - **Escala em rascunho no mesmo dia:** não aparece, nem em `escalas`.
  - **Prévia de outra unidade:** a conta lotada fora não a vê; a conta escalada nela vê.
  - **Afastado no dia:** não aparece, e a função dele vira vaga.
  - **Alocação às 06h do dia seguinte:** entra no dia de serviço D.
  - **Alocação às 07h de D:** fica fora; é do dia de serviço D−1.
  - **A rota:** a conta sem nível de acesso nenhum recebe 200; o dia `2026-13-01` recebe 400.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3: implementar.**
  - Uma consulta pega as alocações da unidade com `data` entre D e D+1, e os acúmulos delas.
  - Ficam só as que:
    - começam entre as 08h de D e as 08h de D+1;
    - têm guarnição e função;
    - não são do expediente;
    - não são de militar afastado no dia (o trecho `SEM_AFASTADO`, de `instrucoes/aplicacao.ts`, serve de modelo).
  - O estado de cada escala e unidade no mês vem de `escala_estado`.
  - A visibilidade vem de `visibilidadeDoMes`, uma por mês envolvido (no máximo dois: o de D e o de D+1).
  - A composição (o mínimo por função) e a viatura vêm da versão da guarnição no mês. Reaproveite `versoesDasGuarnicoes` e `versaoNoMes`, de `efetivo-do-dia.ts`; exporte-as de lá se precisar, sem copiar.
- [ ] **Step 4:** rodar e ver passar; depois `pnpm --filter api test` inteiro.
- [ ] **Step 5:** commit `6.158: a API do Efetivo do dia da Visualização`.

### Task 2: a tela

**Arquivos:**
- Criar: `apps/web/src/routes/_app/efetivo-da-corporacao.tsx`
- Criar: `apps/web/src/componentes/visualizacao/CartaoDaGuarnicao.tsx` e o que mais o mockup pedir.
- Modificar: `apps/web/src/api/visualizacao.ts`, com `consultaEfetivoDaCorporacao(unidadeId, dia)`.
- Modificar: `apps/web/src/lib/modulos.ts`:
  - o item "Efetivo do dia" no trilho, depois de "Escalas";
  - na função da linha 203, `efetivo-da-corporacao` leva ao módulo `visualizacao`.
- Modificar: `apps/web/src/lib/titulo-da-aba.ts`, com `'efetivo-da-corporacao': 'Efetivo do dia'`.
- Teste: `apps/web/__testes__/efetivo-da-corporacao.test.tsx`.

**Interfaces (consome):**
- a rota da Task 1;
- a escolha da unidade com `EscolherUnidade` e `consultaUnidadesDaBusca`, como em [escalas-da-corporacao.tsx](../../../apps/web/src/routes/_app/escalas-da-corporacao.tsx).

- [ ] **Step 1:** ativar a skill frontend-design:frontend-design. Ler o mockup inteiro (a seção 158, o CSS e o JS) e a tela Escalas da Visualização, que é o padrão do módulo.
- [ ] **Step 2: os testes falhando.**
  - A linha do dia diz "Terça, 8 de dezembro de 2026" e "das 8h às 8h de qua 9".
  - O resumo mostra "N guarnições ativadas" e "N militares de serviço". "N vagas abertas" (ou "1 vaga aberta") aparece só quando há vaga.
  - O turno mostra "Turno A", "8h às 20h" e "2 de 3 guarnições ativadas".
  - O cartão em prévia diz "Escala JES, prévia".
  - O dia sem escala mostra a mensagem da decisão I.
  - As setas mudam o `?dia=`, e "Hoje" volta ao dia em curso. Simular 07h59 e 08h00 para provar a decisão J.
  - Não há botão "Gerar PDF".
- [ ] **Step 3: implementar, fiel ao mockup.**
  - Ao trocar de dia, os cartões chegam em cascata, e a régua do turno cresce da esquerda. Os dois movimentos somem com `prefers-reduced-motion`.
  - No celular (390 px), a unidade e o dia ocupam a largura, e os cartões ficam um embaixo do outro.
- [ ] **Step 4:** rodar e ver passar.
- [ ] **Step 5: conferir no navegador.**
  - Usar o site local com dados fictícios, em 1440 px e em 390 px, ao lado do mockup.
  - Listar os desvios no PR, com o motivo; o primeiro é a ausência do "Gerar PDF" (decisão B).
- [ ] **Step 6:** commit `6.158: a tela Efetivo do dia na Visualização`.

---

**Para a VALIDAÇÃO (o roteiro vem depois do deploy):**
1. Entrar com uma conta sem nível de acesso e abrir Visualização › Efetivo do dia. A tela abre na unidade da lotação e no dia de serviço de hoje.
2. Andar pelos dias e conferir, contra a Escala do mês, os turnos, as guarnições e quem está em cada função.
3. Com uma escala em prévia, conferir que quem é de outra seção não a vê.
4. Lançar um afastamento para um escalado: ele some, e a função dele vira vaga.
