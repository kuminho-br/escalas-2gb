# 6.90 Efetivo por dia e tela inicial do Laboratório: acabamentos (plano de implementação)

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** quatro acabamentos que o usuário decidiu em 29/11.
- **Placas do Efetivo por dia:**
  - a matrícula vai embaixo do nome;
  - o nome de guerra nunca fica cortado;
  - passar o mouse sobre a placa mostra o serviço e o horário.
- **Cartão da guarnição:** sai a etiqueta "não ativada". A ordem vira um número pequeno no canto de cima, à esquerda.
- **Tela inicial no Laboratório:** fica em duas colunas, com os módulos de um lado e as ferramentas em teste do outro.

**Arquitetura:**
- O contrato do Efetivo por dia (`TrechoNoEfetivo.ocupante`) ganha a `matricula`.
- A `Placa` ganha uma variante empilhada: o nome em cima, a matrícula embaixo.
- O resto é só de tela.
- Sem migração.

**Tecnologia:** `pacotes/contratos`, API Hono (a leitura do efetivo), React 19, Vitest + Testing Library.

**Spec:** as linhas de 29/11/2026 em `docs/decisoes.md` sobre o Efetivo por dia e a tela inicial do Laboratório, e a linha 6.90 do roadmap.

## Restrições gerais

- Branch `fase6-90-efetivo-por-dia-e-tela-inicial`. Uma entrega, um PR, sem migração.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`.
- **Textos fixos:**
  - dica do número da ordem: "Posição {n} na meta do dia.";
  - dica da placa: "{serviço} · {horário}", por exemplo "JES · 20h–08h";
  - nome acessível da placa: o de hoje, mais ", matrícula {m}".
- **Tela:** ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px, sem rolagem lateral.
- **Antes de entregar:** `pnpm test && pnpm typecheck && pnpm build:vercel`.
- **Modelos:** execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Dois turnos lado a lado na mesma função** (o caso de "3º Sgt CLAY…" e "3º Sgt NU…"): o nome de guerra aparece inteiro nos dois. Só a fonte pode diminuir um pouco.
2. **Nome muito longo, ou trecho curto** (um turno de 4 h ocupa só um sexto da régua): o nome nunca vira "…". Se ele não cabe nem com a patente em cima, quebra no meio da palavra (`overflow-wrap: anywhere`). A matrícula, se não couber, fica na dica e no nome acessível. Isso é um limite físico: a VALIDAÇÃO confere com o usuário.
3. **Acúmulo e permuta:** o trecho com "acumula" ou "Permuta" não perde a matrícula nem o nome. A informação extra pode esconder-se, como hoje, quando o trecho é estreito.
4. **Guarnição que não está na meta:** não tem número de ordem, e o canto fica vazio.
5. **Unidade só de consulta:** as placas e o cartão aparecem do mesmo jeito, sem os controles.

---

### Tarefa 1: a matrícula no Efetivo por dia (servidor)

**Arquivos:**
- Modificar: `pacotes/contratos/src/efetivo-do-dia.ts`. O `ocupante` de `TrechoNoEfetivo` ganha `matricula: string`.
- Modificar: `apps/api/src/efetivo/efetivo-do-dia.ts`, onde o ocupante é montado.
- Teste: `apps/api/test/efetivo-do-dia.test.ts`.
- Ajustar: os objetos fictícios dos testes do site (o `typecheck` aponta quais).

- [ ] **Passo 1: o teste que falha:** `it('o ocupante do trecho traz a matrícula')`.
- [ ] **Passo 2:** rodar o teste. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter api test efetivo-do-dia` e `pnpm typecheck`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.90: o ocupante do efetivo traz a matrícula`.

### Tarefa 2: a placa empilhada, com o nome inteiro e a dica

**Arquivos:**
- Modificar: `apps/web/src/componentes/Placa.tsx`. Novo parâmetro `empilhada?: boolean`, usado só pelo Efetivo por dia.
  - **Com `empilhada`:**
    - a placa tem duas linhas: o nome (patente e nome de guerra, sem `truncate`) e, embaixo, a matrícula;
    - a altura deixa de ser a fixa `h-(--altura-controle)` e passa a ser a do conteúdo (`min-h`);
    - o nome usa uma fonte um passo menor que a de hoje;
    - sem espaço para a patente e o nome na mesma linha, a patente quebra para cima do nome.
  - **Sem `empilhada`:** a placa fica como está.
- Modificar: `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx`.
  - O `TrechoOcupado` usa `empilhada` e passa a `matricula`.
  - A `dica` passa a ser `${servico} · ${faixa}`, sem apagar a dica especial de acúmulo.
  - Ao focar ou tocar, o horário que aparece (`data-horario`) vira "{serviço} · {horário}".
  - **A altura da linha da régua:** hoje é fixa, `h-(--altura-controle)` (`LinhaDoTempoDaGuarnicao.tsx`, na `div relative` de cada linha), e os trechos são `absolute inset-y-0` dentro dela. Uma placa de duas linhas seria cortada. A linha passa a ter altura fixa de duas linhas, `h-12` (48 px), em todas as linhas da guarnição, com ou sem ocupante, para os cartões ficarem iguais. A vaga vazia continua centrada nessa altura.
  - Os envoltórios do dar função (`PlacaPegavel` e `AlvoDaVaga`, com `absolute inset-y-0`) acompanham a altura sem mudança.
- Teste: `apps/web/src/__testes__/efetivo-por-dia.test.tsx` e `efetivo-por-dia-arrastar.test.tsx` (as placas pegáveis usam o mesmo trecho), ajustando o que existe.

- [ ] **Passo 1: os testes que falham**
  - `it('a matrícula aparece embaixo do nome na placa do trecho')`
  - `it('o nome de guerra não tem truncate no trecho')`: a classe `truncate` não está no nome.
  - `it('a dica da placa é "JES · 20h–08h"')`
  - `it('o nome acessível leva a matrícula')`
  - `it('dois turnos na mesma função mostram os dois nomes inteiros')`
  - `it('o trecho de acúmulo e o de permuta continuam com o extra')`
  - `it('a linha da régua tem a altura de duas linhas')`: a `div` da linha tem `h-12`.
  - `it('no toque, aparece "JES · 20h–08h"')`
- [ ] **Passo 2:** rodar `pnpm --filter web test efetivo-por-dia`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador com dois turnos lado a lado e um nome longo, nas três larguras.
- [ ] **Passo 5:** commit `6.90: placa do Efetivo por dia com a matrícula embaixo e o nome inteiro`.

### Tarefa 3: o cartão da guarnição sem "não ativada" e com a ordem no canto

**Arquivos:**
- Modificar: `apps/web/src/componentes/efetivo-por-dia/CardDoEfetivo.tsx`.
  - Sai a etiqueta `{g.ativada ? 'ativada' : 'não ativada'}`. Fica só a etiqueta "ativada" quando a guarnição está ativada.
  - O nome do cartão passa a ser sempre `g.nome`, sem o "{n}º" colado.
  - A ordem aparece como um número pequeno, num selo redondo, no canto de cima à esquerda do cartão, com a dica "Posição {n} na meta do dia.". Só aparece quando `g.ordem !== null`.
  - As setas de mover e o "Desativar guarnição" ficam onde estão.
  - Escolha da PLANEJAMENTO, a confirmar: o selo é só visual (um `<span data-ordem>`), porque o usuário não definiu o que o botão faria ao clicar.
- Modificar: `apps/web/src/componentes/CartaoDaGuarnicao.tsx`. Novo parâmetro opcional `selo?: ReactNode`, desenhado no começo do `header`, antes do bloco do nome. Assim ele fica no canto de cima à esquerda sem posição absoluta. Sem `selo`, o cartão fica como hoje, e a Escala do mês não muda.
- O nome acessível do cartão (`rotulo`) passa a ser `g.nome`. O selo leva `aria-label="Posição {n} na meta do dia"`, para a ordem não sumir para o leitor de tela.
- Teste: `apps/web/src/__testes__/efetivo-por-dia.test.tsx`.

- [ ] **Passo 1: os testes que falham**
  - `it('o cartão não tem a etiqueta "não ativada"')`
  - `it('a guarnição ativada mostra "ativada"')`
  - `it('o nome do cartão não leva o número da ordem')`: o nome do cartão é "Incêndio", e não "1º Incêndio".
  - `it('o número da ordem aparece no selo, com a dica "Posição 1 na meta do dia."')`
  - `it('a guarnição fora da meta não tem selo')`
  - `it('as setas de mover continuam')`
  - `it('o cartão da Escala do mês não tem selo')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar. Procure os testes que casavam o nome "1º …" ou "não ativada" e ajuste.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador, e confirmar que o cartão da Escala do mês não mudou.
- [ ] **Passo 5:** commit `6.90: o cartão do Efetivo sem "não ativada" e com a ordem no canto`.

### Tarefa 4: a tela inicial do Laboratório em duas colunas

**Arquivos:**
- Modificar: `apps/web/src/routes/_app/index.tsx` (linhas 182 a 209): o bloco dos módulos e a `FerramentasEmTeste`.
- Teste: `apps/web/src/__testes__/inicio.test.tsx`.

O que muda:
- **Dentro do Laboratório** (`emLaboratorio`): os módulos e as ferramentas em teste ficam lado a lado, numa grade de duas colunas a partir de `md`. Os módulos ficam à esquerda e as ferramentas em teste à direita, numa coluna mais larga.
  - Os módulos, que hoje usam três colunas de cartões, passam a usar duas dentro da coluna da esquerda.
- **No celular:** uma coluna só. Os módulos ficam em cima e as ferramentas em teste embaixo. Isso é proposta da VALIDAÇÃO, a confirmar pelo usuário.
- **Fora do Laboratório:** a tela não muda.

- [ ] **Passo 1: os testes que falham**
  - `it('no Laboratório, os módulos e as ferramentas em teste ficam em duas colunas')`: o contêiner tem as duas regiões.
  - `it('fora do Laboratório a tela não tem coluna de ferramentas')`
  - `it('as ferramentas em teste continuam com Abrir e Deixar retorno')`
- [ ] **Passo 2:** rodar `pnpm --filter web test inicio`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador em 1440, 768 e 390 px, no modo Laboratório.
- [ ] **Passo 5:** commit `6.90: a tela inicial do Laboratório em duas colunas`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
