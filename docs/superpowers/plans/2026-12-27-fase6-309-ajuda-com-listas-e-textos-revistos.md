# 6.309: a ajuda do "?" com listas e negrito, e os textos iniciais revistos — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** o texto de ajuda do botão "?" mostra listas numeradas, listas com traço e negrito, e nada mais. Os textos iniciais da Grade, dos Militares, de Turnos e das Permutas são corrigidos com as frases que o usuário decidiu.

**Origem:** itens 102 e 104 do pool da VALIDAÇÃO, decididos pelo usuário em 27/12/2026. Os itens 103 e 99 foram encerrados sem entrega.

**Base:** a `main` de hoje. **Sem migração.** Só a ajuda: não se cruza com a 6.307.3 (serviços, importação de serviços, herança, motor).

## Regras (fixas)

1. **O que é formatado**, nos dois lugares onde a ajuda aparece (a janela, `JanelaDeAjuda.tsx`, e o quadro do botão, `BotaoDeAjuda.tsx`):
   - a linha que começa com `<número>. ` (ex.: `1. `) é item de lista numerada. O número escrito é o que aparece (`<ol>` com `value`, ou o número como texto), para não renumerar o que a pessoa escreveu;
   - a linha que começa com `- ` é item de lista com marcador;
   - linhas seguidas do mesmo tipo formam uma lista só. Uma linha comum, uma linha em branco ou uma linha do outro tipo encerra a lista;
   - `**texto**` vira negrito (`<strong>`), dentro de qualquer linha, inclusive nos itens. Um `**` sem par fica como texto;
   - linha em branco separa parágrafos; a quebra de linha simples dentro de um parágrafo continua valendo, como hoje.
2. **Nada mais é interpretado.** Sem HTML, sem links, sem títulos, sem itálico. Qualquer outro sinal aparece como texto. A montagem é feita com elementos do React a partir do texto (nunca `dangerouslySetInnerHTML`), e um teste prova que `<b>`, `<script>`, `[x](http://…)` e `# título` aparecem como texto.
3. **A dica em Configurações › Textos de ajuda**, embaixo do campo do texto (`TextosDeAjuda.tsx`), texto exato:
   `Use "1." ou "- " no começo da linha para listas e **assim** para negrito.`
   (os asteriscos aparecem como estão: é a dica de como escrever.)
4. **Os textos iniciais** (`apps/api/src/ajuda/textos-iniciais.ts`), com o texto exato:
   - **Grade:** a linha `Para produzir a escala do mês, na ordem do processo do mês:` passa a `Para produzir a escala do mês, uma ordem que funciona:`. Os 9 passos ficam.
   - **Militares:** as duas linhas `- A seção edita só as Habilitações (o quadro de motoristas e a CNH). O resto da ficha vem do Pecúlio, e aqui só se vê.` e `- Os afastamentos aparecem na ficha: quem está afastado no dia não é escalado.` passam a:
     - `- A seção edita as Habilitações (o quadro de motoristas e a CNH) e os afastamentos. O resto da ficha vem do Pecúlio, e aqui só se vê.`
     - `- Lançar um afastamento tira o militar dos serviços daqueles dias: a ficha mostra antes quais saem.`
   - **Turnos:** `O turno que passa da meia-noite termina no dia seguinte.` passa a `O turno que passa da meia-noite termina no dia seguinte e conta no dia em que começa; no dia seguinte ele aparece como continuação.` (Conferido pela PLANEJAMENTO contra a 6.106 e a 6.133: o Efetivo do dia mostra o trecho que continua, "vem do dia 30", e a meta e as cotas contam só no dia do início.)
   - **Permutas:** depois do passo 4, um passo novo: `5. No painel da permuta, "Exportar .docx" baixa o termo da permuta para assinar.` Antes de gravar, conferir na tela que o botão se chama exatamente `Exportar .docx` e fica no painel da permuta; se o nome for outro, usar o da tela e dizer no resumo.
   - O comentário do topo do arquivo passa a dizer que valem as listas e o `**negrito**` da regra 1, e que HTML e o resto do Markdown continuam proibidos.
5. **Os textos que as unidades já escreveram** não mudam: a regra 1 vale para eles também, só na exibição.

## Arquivos

- Criar: `apps/web/src/componentes/ajuda/TextoDeAjuda.tsx`, com `export function TextoDeAjuda({ texto }: { texto: string }): JSX.Element` (a montagem da regra 1) e, se ajudar a testar, a função pura `export function blocosDoTexto(texto: string): Bloco[]` com `type Bloco = { tipo: 'paragrafo'; linhas: Trecho[][] } | { tipo: 'numerada'; itens: { numero: number; trechos: Trecho[] }[] } | { tipo: 'marcadores'; itens: Trecho[][] }` e `type Trecho = { texto: string; negrito: boolean }`.
- Alterar: `JanelaDeAjuda.tsx` e `BotaoDeAjuda.tsx` (trocam o `whitespace-pre-line` com o texto cru pelo `TextoDeAjuda`; o comentário de `JanelaDeAjuda.tsx` que diz "nunca como marcação" é atualizado), `configuracoes/TextosDeAjuda.tsx` (a dica), `apps/api/src/ajuda/textos-iniciais.ts`.
- Testes:
  - `apps/web/src/__testes__/texto-de-ajuda.test.tsx` (novo):
    - `numeradaViraLista`: "1. a\n2. b" dá uma lista com 2 itens e os números 1 e 2;
    - `tracoViraLista`: "- a\n- b" dá uma lista com marcador e 2 itens;
    - `linhaComumEncerra`: "- a\ntexto\n- b" dá duas listas e um parágrafo entre elas;
    - `negrito`: "um **dois** três" tem `<strong>dois</strong>`; "um **dois" mostra os asteriscos;
    - `negritoNoItem`: "1. **Cotas**: x" tem o negrito dentro do item;
    - `nadaMaisEInterpretado`: `<b>x</b>`, `<script>alert(1)</script>`, `[x](http://a.b)` e `# título` aparecem como texto (sem elemento `b`, `script`, `a` nem `h1` no DOM);
    - `paragrafos`: a linha em branco separa parágrafos.
  - `ajuda.test.tsx` e `configuracoes-ajuda.test.tsx`: a janela e o quadro mostram a lista; a dica aparece embaixo do campo.
  - `apps/api/test/ajuda-textos-iniciais.test.ts`: um teste por texto da regra 4 (as frases novas presentes e as antigas ausentes). Se existir um teste que proíbe `**` nos textos iniciais, ele passa a aceitar o negrito; o de "sem sinais de menor ou maior" fica.

## Tarefas

### Tarefa 1: a montagem do texto (regras 1 e 2) e a dica (regra 3)
- [ ] **Passo 1:** os testes de `texto-de-ajuda.test.tsx` e os de `ajuda.test.tsx` e `configuracoes-ajuda.test.tsx`, vistos falhar.
- [ ] **Passo 2:** `TextoDeAjuda.tsx`, a troca nos dois componentes e a dica.
- [ ] **Passo 3:** passam os testes da ajuda e o `ajuda-das-funcoes.test.tsx`.
- [ ] **Passo 4: commit** `6.309: a ajuda do "?" mostra listas e negrito, e nada mais`.

### Tarefa 2: os textos iniciais (regra 4)
- [ ] **Passo 1:** os testes de `ajuda-textos-iniciais.test.ts`, vistos falhar.
- [ ] **Passo 2:** as frases e o comentário do topo.
- [ ] **Passo 3:** passam `ajuda-textos-iniciais.test.ts` e `ajuda.test.ts`.
- [ ] **Passo 4: commit** `6.309: os textos iniciais da Grade, dos Militares, de Turnos e das Permutas revistos`.

### Tarefa 3: só conferir os outros textos iniciais (sem mudar)
- [ ] **Passo 1:** ler os outros textos iniciais e comparar com as telas de hoje. **Não mudar nada.** No resumo, listar cada frase que parecer desatualizada, com a tela e o motivo. A VALIDAÇÃO leva a lista ao usuário.

## Foco da revisão

- Um item numerado seguido de uma linha com recuo (continuação do item): fica como parágrafo depois da lista; não pode sumir nem quebrar a lista anterior.
- `**` em volta de um trecho com espaço nas pontas (`** x **`) e quatro asteriscos seguidos (`****`): não podem gerar `<strong>` vazio nem quebrar a linha.
- O texto com `\r\n` (colado do Windows) forma as mesmas listas que com `\n`.
- O limite do texto (`LIMITE_DO_TEXTO_DE_AJUDA`) conta os asteriscos, como hoje.
- Leitor de tela: as listas são `<ol>`/`<ul>` de verdade, e o `role="region"` do quadro do botão continua.

Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel` (por arquivo, se a suíte travar).
