# 6.76 Dar função arrastando: plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** nas telas Escala do mês e Efetivo por dia, quem está alocado no turno sem função recebe função arrastando ou tocando no militar e depois na vaga. Uma vaga ocupada troca os dois. Arrastar de volta tira a função e mantém o turno. Todo movimento tem Desfazer. A janela "Escolher militar" passa a ter abas.

**Arquitetura:**
- **Servidor:** uma operação só, `POST /alocacoes/movimentos`, recebe 1 ou 2 movimentos (de onde → para onde) dentro do mesmo turno da mesma escala. Ela confere a posição de agora, a CNH e o lugar na vaga, e grava tudo numa transação. O Desfazer é a mesma operação com os movimentos invertidos.
- **Site:**
  - Um núcleo, `DarFuncao`, que pega o militar, acende os alvos, solta, pergunta a troca e avisa com Desfazer. As duas telas só dizem quem se pega e onde se solta.
  - O arraste usa Pointer Events, sem biblioteca nova.
- Sem migração.

**Tecnologia:** API Hono + Postgres (PGlite nos testes, `apps/api/test`), contratos zod (`pacotes/contratos`), motor (`pacotes/dominio`, `motivoDaCnh`), React 19 + TanStack Query, Vitest + Testing Library (`apps/web/src/__testes__`).

**Spec:**
- Mockup aprovado: `docs/telas/refatoracao/escala-e-efetivo/` (`index.html`, `escalar.js`, `escalar.css`).
- Decisões: as cinco linhas da 6.76 de 28/11/2026 em `docs/decisoes.md`.
- Roadmap: linha 76.
- O mockup é guia, não gabarito: o comportamento vem das decisões, e o visual se adequa aos componentes do site.

## Restrições gerais

- O nome da lista nas duas telas é "Alocados sem função", no lugar de "Sem guarnição" e "Alocado no dia, sem função".
- Só se move dentro do mesmo dia, da mesma escala e do mesmo turno: a faixa (início e fim) de quem é arrastado. A CNH segue a hierarquia do CTB (`motivoDaCnh` do motor).
- O militar com acúmulo não se pega. A dica é "Tire o acúmulo antes de mudar de função." (a frase da 6.74).
- O mínimo de vagas no Efetivo por dia não muda: só as vagas até o mínimo. Desde a 6.134 (item 154, decisão do usuário de 07/12), aparecem também as vagas opcionais, do mínimo ao máximo, tracejadas; elas aceitam soltar e não viram falta.
- Textos fixos, copiados como estão:
  - na barra: "Escolha a vaga para {nome} ({faixa}). As vagas onde ele cabe estão acesas." e o botão "Cancelar";
  - na lista: "Solte aqui para tirar a função. Ele continua no turno.";
  - no encaixe aceso: "Soltar aqui";
  - motivos de não caber: "Outro turno", "Outra escala", "Precisa de CNH {X}", "Fora do quadro de motoristas";
  - pergunta: título "Trocar os dois?", botões "Cancelar" e "Trocar";
  - avisos (com "Desfazer"):
    - "{nome} foi para {lugar}.";
    - "{nome} saiu de {lugar} e continua no turno, sem função.";
    - "{nome} e {outro} trocaram de lugar.";
    - "{nome} e {outro} trocaram de lugar; {outro} ficou sem função.";
  - erro de posição: "A escala mudou enquanto você mexia. A tela foi atualizada.".
- `{nome}` é posto + nome de guerra ("SD MACEDO"). `{lugar}` é "{função} da {guarnição}" ("Motorista da ABT"). `{faixa}` é `textoFaixa(inicio, fim)` ("7h às 19h").
- Nada de dado pessoal real em teste: nomes fictícios, matrículas `100xxx-x`.
- Tarefas de tela:
  - ative a skill de design front-end (frontend-design);
  - confira no navegador em 1440, 768 e 390 px, sem rolagem lateral;
  - teste mouse, toque (no DevTools) e teclado.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Duas pessoas mexendo ao mesmo tempo.** Se a posição de um dos militares mudou antes de soltar, a resposta é 409 com "A escala mudou enquanto você mexia. A tela foi atualizada.". A tela relê os dados, e nada fica gravado pela metade (é uma transação). O Desfazer de algo que já mudou dá a mesma frase.
2. **No celular, rolar não pode pegar o militar.** Só segurar 380 ms pega. Mexer mais de 8 px antes disso é rolagem e cancela.
3. **Soltar fora de qualquer alvo, ou no próprio lugar, não faz nada:** nenhuma chamada e nenhum aviso. O militar fica pego no modo de tocar e solto no modo de arrastar.
4. **Turno no passado.** O movimento e o Desfazer passam pelo mesmo pedido de justificativa das outras ações (`comPassado` no servidor e o caminho que o `escalar` já usa no site).
5. **A escala da rodada (oficiais)** recusa com a frase `MSG_RODADA`, como o trocar e o remover.

---

### Tarefa 1: a operação `POST /alocacoes/movimentos`

**Arquivos:**
- Modificar: `pacotes/contratos/src/escala-do-mes.ts` (os esquemas novos, perto de `Troca`)
- Modificar: `apps/api/src/escala/alocacoes.ts` (`moverNoTurno` e a frase `MSG_ESCALA_MUDOU`)
- Modificar: `apps/api/src/escala/rotas.ts` (a rota)
- Criar: `apps/api/test/movimentos-no-turno.test.ts`

**Interfaces:**
- Produz (contratos):
```ts
export const VagaDoMovimento = z.object({ guarnicaoId: Id, funcaoId: Id });
export const Movimento = z.object({ alocacaoId: Id, de: VagaDoMovimento.nullable(), para: VagaDoMovimento.nullable() })
  .refine((m) => JSON.stringify(m.de) !== JSON.stringify(m.para), 'Nada para mover.');
export const Movimentos = z.object({ movimentos: z.array(Movimento).min(1).max(2), justificativa: Justificativa });
export type Movimento = z.infer<typeof Movimento>;
export type Movimentos = z.infer<typeof Movimentos>;
```
- Produz (API):
  - `moverNoTurno(tx: Consulta, movimentos: Movimento[]): Promise<{ escalaId: string; mes: string }>`, em `alocacoes.ts`;
  - `export const MSG_ESCALA_MUDOU = 'A escala mudou enquanto você mexia. A tela foi atualizada.'`;
  - a rota `POST /alocacoes/movimentos` responde 200 com `{ escalaId, mes }`.

O que `moverNoTurno` faz, nesta ordem (a ordem importa: as conferências do lugar vêm depois de gravar, porque numa troca a vaga passa um instante com dois):
1. Lê cada alocação com `for update`. Se alguma não existe ou não tem escala: `Recusa(MSG_ESCALA_MUDOU)`.
2. Todas da mesma escala, do mesmo dia e da mesma faixa do turno (início e fim). Se não: `Recusa('Só dá para mover dentro do mesmo turno.')`.
3. `travaDaFaixa`.
4. A posição de agora (`guarnicao_id`, `funcao_id`) de cada uma é igual a `de` (nulo igual a nulo). Se não: `Recusa(MSG_ESCALA_MUDOU)`.
5. Se alguma tem acúmulo: `Recusa(MSG_TIRE_O_ACUMULO)`.
6. Para cada `para`: `conferirVaga` e `motivoDaCnh`. A recusa usa a frase de `motivoDaCnh`, como em `mudarDeVaga`.
7. Grava todos os `update alocacao set guarnicao_id, funcao_id`.
8. Para cada `para` distinto: se `ocupantesDaFuncao > maximo`, `Recusa('A função {funcao} já está completa nesta guarnição.')`.

A rota segue o padrão de `/alocacoes/:id/trocar`:
- `unidadeDoRegistro` da primeira alocação, depois `exigirPapel(CADASTRO)` e `daRodadaDaAlocacao` → 409 `MSG_RODADA`;
- `comPassado` com `tocar` = `tocadoDaAlocacao` de cada alocação (sem repetir);
- `Recusa` → 409.

- [ ] **Passo 1: os testes que falham** (`movimentos-no-turno.test.ts`, com uma escala fictícia de dois cartões ABT e APH no mesmo turno)
- `it('do turno sem função para uma vaga vazia')`: `de: null`, `para` = Motorista da APH. A alocação passa a ter a guarnição e a função.
- `it('de uma vaga para outra do mesmo turno')`.
- `it('de uma vaga de volta para sem função, no mesmo turno')`: `para: null`. O militar continua com a alocação, sem guarnição.
- `it('troca dois na mesma operação')`: A, da Auxiliar da ABT, vai para Motorista da ABT, onde está B; B vai para Auxiliar da ABT. As duas funções têm máximo 1, e mesmo assim passa.
- `it('a troca em que o outro fica sem função')`: A vem de sem função, e B vai para `para: null`.
- `it('a posição mudou: 409 com a frase e nada gravado')`: um `de` errado no segundo movimento. O primeiro também não foi gravado.
- `it('outro turno ou outra escala: 409 "Só dá para mover dentro do mesmo turno."')`.
- `it('sem a CNH da vaga: 409 com a frase do motor')`.
- `it('vaga já completa: 409')`.
- `it('com acúmulo: 409 "Tire o acúmulo antes de mudar de função."')`.
- `it('a escala da rodada recusa')`.
- `it('o Desfazer é a mesma operação invertida')`: mover e depois mandar os movimentos com `de` e `para` trocados volta tudo como estava.
- `it('de igual a para é 400')`.
- `it('sem o papel de cadastro: 403')`.

- [ ] **Passo 2:** rodar `pnpm --filter api test movimentos-no-turno`. Esperado: FALHA.

- [ ] **Passo 3:** implementar os esquemas, `moverNoTurno` e a rota, como acima.

- [ ] **Passo 4:** rodar o mesmo teste e `pnpm --filter api test`. Esperado: PASSA.

- [ ] **Passo 5:** commit `6.76: mover dentro do turno numa operação só (de onde, para onde)`.

---

### Tarefa 2: os dados que as telas precisam

Para acender as vagas onde o militar cabe, a tela precisa saber a CNH dele. O Efetivo por dia precisa também da lista de quem está sem função e da escala de cada alocação.

**Arquivos:**
- Modificar: `pacotes/contratos/src/escala-do-mes.ts`: `OcupanteDaVaga` ganha `motorista: boolean; cnh: CategoriaCnh[]`.
- Modificar: `pacotes/contratos/src/efetivo-do-dia.ts`:
  - `AlocacaoNoTrecho` ganha `escalaId: string`;
  - o `ocupante` de `TrechoNoEfetivo` ganha `motorista` e `cnh`;
  - `EfetivoDoDia` ganha `semFuncao: SemFuncaoNoEfetivo[]`.
- Modificar: a montagem da escala do mês (a função `montarEscalaDoMes` e quem monta `OcupanteDaVaga`) e `apps/api/src/efetivo/efetivo-do-dia.ts`.
- Testes: os da escala do mês e do efetivo do dia em `apps/api/test` que conferem o formato.
- Ajustar: os objetos fictícios dos testes do site (o `typecheck` aponta quais).

**Interfaces:**
- Produz:
```ts
export type SemFuncaoNoEfetivo = {
  escalaId: string; escala: string; inicio: string; fim: string;
  militares: { alocacaoId: string; militarId: string; posto: string; nomeGuerra: string; servico: { id: string; nome: string; cor: string }; motorista: boolean; cnh: CategoriaCnh[] }[];
};
```
- `semFuncao` traz as alocações do dia das escalas da unidade com `guarnicao_id is null`, agrupadas por escala e faixa, em ordem de início. Grupo sem militar não entra.

- [ ] **Passo 1: os testes que falham**
- `it('o ocupante da vaga traz motorista e CNH')`: na escala do mês.
- `it('o efetivo do dia traz quem está sem função, por escala e faixa')`: dois militares fictícios postos pela pré-escala sem guarnição, um em cada faixa, viram dois grupos.
- `it('a alocação do trecho traz a escala')`.

- [ ] **Passo 2:** rodar os testes da API. Esperado: FALHA.

- [ ] **Passo 3:** implementar. A CNH vem de `militar.cnh` e `militar.motorista`, como em `mudarDeVaga`.

- [ ] **Passo 4:** rodar `pnpm --filter api test` e `pnpm typecheck`. Esperado: PASSA.

- [ ] **Passo 5:** commit `6.76: a CNH de quem ocupa e a lista de quem está sem função no efetivo`.

---

### Tarefa 3: o núcleo do "dar função" no site

**Arquivos:**
- Criar: `apps/web/src/lib/dar-funcao.ts` (regras puras)
- Criar: `apps/web/src/componentes/dar-funcao/DarFuncao.tsx` (o provedor, a placa que se pega, o alvo, a lista "sem função", a barra)
- Criar: `apps/web/src/componentes/dar-funcao/TrocarOsDois.tsx` (a pergunta)
- Modificar: `apps/web/src/api/escala-do-mes.ts` (`mover`)
- Testes: `apps/web/src/__testes__/dar-funcao-regras.test.ts`, `apps/web/src/__testes__/dar-funcao.test.tsx`

**Interfaces:**
- Consome: `Movimento` e `Movimentos` (Tarefa 1); `motorista` e `cnh` (Tarefa 2); `motivoDaCnh` (motor); `useAviso` (`{ texto, desfazer }`); `useConfirmar` ou um `Dialog` próprio para a pergunta.
- Produz (`lib/dar-funcao.ts`):
```ts
export type LugarNoTurno = { guarnicaoId: string; funcaoId: string; lugar: string /* "Motorista da ABT" */; cnhExigida: string | null };
export type Pegavel = { alocacaoId: string; nome: string /* "SD MACEDO" */; escalaId: string; inicio: string; fim: string; motorista: boolean; cnh: string[]; de: LugarNoTurno | null };
export type Alvo = LugarNoTurno & { escalaId: string; inicio: string; fim: string; ocupante: Pegavel | null };
export function motivoDeNaoCaber(p: Pegavel, lugar: { escalaId: string; inicio: string; fim: string; cnhExigida: string | null }): string | null;
export function planoDaTroca(p: Pegavel, a: Alvo & { ocupante: Pegavel }): { movimentos: Movimento[]; outroVaiPara: LugarNoTurno | null; motivoDoOutro: string | null };
export function inverter(movimentos: Movimento[]): Movimento[];
```
- Os motivos:
  - outra escala dá "Outra escala"; outra faixa dá "Outro turno";
  - a CNH segue `motivoDaCnh`: "Sem a CNH exigida" vira "Precisa de CNH {X}", e "Fora do quadro de motoristas" fica igual.
- Na troca, o outro vai para o `de` de quem é arrastado, se couber lá. Se `de` for nulo ou ele não couber, vai para sem função, e `motivoDoOutro` diz por quê.
- Produz (`DarFuncao.tsx`):
  - `<DarFuncao aoMudar={() => void}>{children}</DarFuncao>`: o provedor. `aoMudar` relê os dados da tela.
  - `<PlacaPegavel pegavel={Pegavel} parada?: string>{placa}</PlacaPegavel>`: envolve a placa. `parada` é a dica de quem não se pega.
  - `<AlvoDaVaga alvo={Alvo}>{encaixe ou placa}</AlvoDaVaga>`.
  - `<AlvoSemFuncao escalaId inicio fim>{lista}</AlvoSemFuncao>`.
  - `useDarFuncao(): { pego: Pegavel | null }`, para a tela mostrar a área de soltar quando a lista está vazia.
- Produz (`api/escala-do-mes.ts`): `mover(queryClient, d: Movimentos): Promise<void>`, com as mesmas invalidações do `escalar`.

Como pegar:
- **Mouse e caneta:** apertar e mover mais de 6 px começa o arraste, com a placa seguindo o ponteiro.
- **Toque:** segurar 380 ms começa o arraste. Mexer mais de 8 px antes disso é rolagem e cancela. A placa usa `touch-action: none` e a tela `pan-y`, como no `escalar.css`.
- **Clique ou toque rápido:** pega no modo de tocar. A barra embaixo diz "Escolha a vaga para {nome} ({faixa}). As vagas onde ele cabe estão acesas." e tem "Cancelar".
- **Teclado:** a placa recebe foco. Enter ou Espaço pega, o Tab chega aos alvos acesos, Enter solta e Esc cancela.

Com alguém pego:
- O alvo onde ele cabe acende. A vaga vazia diz "Soltar aqui", e a ocupada mostra "Trocar".
- O alvo onde não cabe fica apagado, com o motivo como dica (`title` e `aria-description`), e não aceita soltar.
- A lista "sem função" da mesma escala e faixa acende quando ele tem `de`.

Ao soltar:
- **Vaga vazia:** `mover` com `[{ alocacaoId, de, para }]`. Aviso "{nome} foi para {lugar}.", com Desfazer = `mover(inverter(...))`.
- **Vaga ocupada:** a pergunta "Trocar os dois?".
  - O texto diz "{nome} vai para {lugar}." e, na linha seguinte, "{outro} vai para {lugar de origem}." ou "{outro} fica sem função, no mesmo turno."
  - Se `motivoDoOutro` existe, acrescenta " Ele não pode ocupar {lugar de origem} ({motivo em minúsculas})."
  - "Trocar" chama `mover` com os dois movimentos. O aviso é "{nome} e {outro} trocaram de lugar." ou "{nome} e {outro} trocaram de lugar; {outro} ficou sem função.", com Desfazer.
- **Lista sem função:** `mover` com `para: null`. Aviso "{nome} saiu de {lugar} e continua no turno, sem função.", com Desfazer.
- **Fora de alvo ou no próprio lugar:** nada.
- **Erro:** se o servidor recusa, o aviso mostra a frase dele, sem Desfazer. Se é 409, chama `aoMudar` para reler.

- [ ] **Passo 1: os testes que falham**

Regras (`dar-funcao-regras.test.ts`):
- `motivoDeNaoCaber`: "Outro turno" com a faixa diferente; "Outra escala"; "Precisa de CNH C" para quem tem só B; `null` para quem tem D numa vaga C; "Fora do quadro de motoristas".
- `planoDaTroca`:
  - vindo de uma vaga onde o outro cabe: dois movimentos, `outroVaiPara` = a origem;
  - origem que pede CNH que o outro não tem: o outro vai para `para: null`, com `motivoDoOutro` "Precisa de CNH D";
  - vindo de sem função: o outro vai para sem função, com `motivoDoOutro` nulo.
- `inverter`: troca `de` e `para` de cada movimento.

Componente (`dar-funcao.test.tsx`), com placas e alvos fictícios e `mover` simulado:
- `it('clicar no militar e depois na vaga acesa move e avisa com Desfazer')`; o Desfazer chama `mover` com o inverso.
- `it('a vaga onde não cabe fica apagada com o motivo e não aceita')`.
- `it('soltar na vaga ocupada pergunta "Trocar os dois?" com o texto do outro')`, nos dois casos (ele vai para a origem; ele fica sem função, com o motivo).
- `it('Esc e "Cancelar" soltam sem mover')`.
- `it('teclado: Enter pega, Tab chega à vaga acesa, Enter solta')`.
- `it('placa com acúmulo não se pega e mostra a dica')`.
- `it('409 mostra a frase e relê a tela')`.
- `it('soltar fora de alvo não chama mover')`, com Pointer Events simulados.
- `it('toque: segurar 380 ms pega; mexer 8 px antes rola e não pega')`, com relógio falso.

- [ ] **Passo 2:** rodar `pnpm --filter web test dar-funcao`. Esperado: FALHA.

- [ ] **Passo 3:** implementar.
  - A placa que segue o ponteiro é uma cópia em `position: fixed`, com `pointer-events: none`.
  - O alvo sob o ponteiro sai de `document.elementFromPoint` com `closest('[data-alvo]')`.
  - Depois de um arraste, ignore o clique que vem em seguida.

- [ ] **Passo 4:** rodar os testes. Esperado: PASSA.

- [ ] **Passo 5:** commit `6.76: o núcleo do dar função (pegar, acender, soltar, trocar, Desfazer)`.

---

### Tarefa 4: Escala do mês

**Arquivos:**
- Modificar: `apps/web/src/componentes/escala-do-mes/DiaDaEscala.tsx` (a lista e a divisória)
- Modificar: `apps/web/src/componentes/escala-do-mes/CardDaGuarnicao.tsx` (placas e encaixes como alvos)
- Modificar: `apps/web/src/routes/_app/escala-do-mes.tsx` (o provedor `DarFuncao` em volta dos dias, só para quem pode escalar)
- Teste: `apps/web/src/__testes__/escala-do-mes.test.tsx`, ou um arquivo novo `escala-do-mes-arrastar.test.tsx`

**Interfaces:**
- Consome: `DarFuncao`, `PlacaPegavel`, `AlvoDaVaga` e `AlvoSemFuncao` (Tarefa 3); `motorista` e `cnh` em `OcupanteDaVaga` (Tarefa 2).

O que muda:
- **A lista:** "Sem guarnição" vira "Alocados sem função", com as mesmas placas, agora pegáveis.
  - O menu da placa ("Remover do turno") continua.
  - Quando a lista está vazia e o pego veio de uma vaga desta faixa, aparece a área "Solte aqui para tirar a função. Ele continua no turno.".
- **As placas dos cartões:** são pegáveis e também alvos de troca. Os encaixes vazios são alvos.
  - Clicar no encaixe sem ninguém pego continua abrindo "Escolher militar", como hoje.
  - Com alguém pego, o clique solta.
- **A divisória:** entre as faixas do mesmo dia, uma linha tracejada (1,5 px, cor `encaixe`), só quando o dia tem mais de uma faixa. Ela segue `.es-faixa + .es-faixa` do `escalar.css` e acompanha a grade de faixas do dia: na tela larga, entre colunas; no celular, entre linhas.
- **O pego:** o `Pegavel` sai do ocupante e da faixa: `escalaId` da tela, `inicio` e `fim` da faixa, e `de` = a vaga do cartão, ou nulo na lista.
- **Quem só consulta:** não vê nada de arrastar.

- [ ] **Passo 1: os testes que falham**
- `it('a lista se chama "Alocados sem função"')`.
- `it('arrastar (clicar e clicar) da lista para a vaga chama mover')`.
- `it('placa da vaga para a lista: "Solte aqui para tirar a função. Ele continua no turno."')`.
- `it('a vaga de outra faixa do dia fica apagada com "Outro turno"')`.
- `it('linha tracejada só quando o dia tem mais de uma faixa')`.
- `it('sem alguém pego, o encaixe abre "Escolher militar"')`.

- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador em 1440, 768 e 390 px, com mouse, toque e teclado.
- [ ] **Passo 5:** commit `6.76: Escala do mês com o dar função e a linha entre os turnos`.

---

### Tarefa 5: Efetivo por dia

**Arquivos:**
- Criar: `apps/web/src/componentes/efetivo-por-dia/AlocadosSemFuncao.tsx` (a faixa em cima dos cartões)
- Modificar: `apps/web/src/routes/_app/efetivo-por-dia.tsx` e `apps/web/src/componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx` (trechos como alvos e placas pegáveis)
- Teste: `apps/web/src/__testes__/efetivo-por-dia-arrastar.test.tsx`

**Interfaces:**
- Consome: `semFuncao` e os campos novos do trecho (Tarefa 2); o núcleo (Tarefa 3).

O que muda:
- **A faixa "Alocados sem função":** fica em cima dos cartões, com um grupo por escala e faixa, com o horário ("7h às 19h") e as placas.
  - Nome, posto, serviço e, na placa da faixa, a CNH ("CNH C"), porque é ela que decide onde ele cabe.
  - A faixa encolhe a cada militar que recebe função. Some quando não há ninguém, a não ser quando o pego veio de uma vaga, e então mostra a área de soltar.
- **Vaga vazia (trecho sem ocupante):** é alvo quando `opcoes` tem a mesma escala e faixa do pego. A guarnição e a função vêm do cartão.
- **Trecho ocupado:**
  - Pegável e alvo de troca só quando tem uma alocação só, sem acúmulo, e a escala e a faixa dela batem.
  - Se não, fica parado. A dica é "Mude pela Escala do mês: ele emenda mais de um turno nesta função." ou a do acúmulo.
- **Clicar numa vaga vazia sem ninguém pego:** continua como hoje (escolher o horário, se houver mais de um, e "Escolher militar"). Com alguém pego, o clique solta.
- **O resto:** a meta, as cotas e as desativadas continuam como estão.

- [ ] **Passo 1: os testes que falham**
- `it('a faixa mostra quem está sem função, por turno')`.
- `it('ao receber função, ele sai da faixa; vazia, a faixa some')`.
- `it('a vaga de outro turno fica apagada')`.
- `it('trecho que emenda dois turnos não se pega')`.
- `it('soltar em vaga ocupada pergunta a troca')`.

- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador nas três larguras, com mouse, toque e teclado.
- [ ] **Passo 5:** commit `6.76: Efetivo por dia com a faixa "Alocados sem função" e o arrastar`.

---

### Tarefa 6: "Escolher militar" em abas

Hoje [EscolherMilitar.tsx](../../../apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx) mostra os grupos um embaixo do outro. A janela continua flutuante (`Dialog`): no celular, sobe de baixo e ocupa quase a tela toda.

**Arquivos:**
- Modificar: `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`
- Teste: o teste atual da janela (procure por "Escolher militar" em `apps/web/src/__testes__`)

O que muda:
- **As abas:** quatro, com o componente `Tabs` do projeto e a contagem de cada uma: "Podem ocupar" (`aptos`), "Sem voluntariado", "Acumular" e "Em choque".
  - O conteúdo e as ações de cada grupo continuam: escolher; "Escalar mesmo assim" para quem não tem voluntariado; acumular; "Tirar e escalar".
  - Aba sem ninguém não some: mostra "Ninguém nesta aba.".
  - A aba inicial é "Podem ocupar".
- **A ordem em "Podem ocupar":** quem está no turno sem função (`noTurno`) vem primeiro, com a marca "No turno, sem função" (era "No turno, sem guarnição").
- **A busca:** vale para todas as abas, e a contagem acompanha. Aba sem resultado na busca mostra "Ninguém com esse nome nesta aba.".
- **O rodapé:** "Ficaram de fora N:" com os motivos, a partir do `frasesDeFora` de hoje.
- **No celular:** a janela sobe de baixo (no `DialogContent`, posição no fundo, altura até 90dvh, cantos de cima arredondados).

- [ ] **Passo 1: os testes que falham**
- `it('quatro abas com a contagem')`.
- `it('quem está no turno sem função vem primeiro, marcado')`.
- `it('a busca filtra todas as abas e muda a contagem')`.
- `it('aba vazia diz "Ninguém nesta aba."')`.
- `it('as ações de cada aba continuam')`: escolher, escalar sem voluntariado e tirar e escalar.
- Ajustar os testes atuais que esperam os grupos em lista.

- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir a janela no computador e no celular.
- [ ] **Passo 5:** commit `6.76: "Escolher militar" em abas`.

---

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Conferir as duas telas e a janela no navegador em 1440, 768 e 390 px, com mouse, toque (DevTools) e teclado, com dados fictícios.
- [ ] Enviar a branch `fase6-76-dar-funcao-arrastando` e o resumo à PLANEJAMENTO, com as escolhas que não estão neste plano.
