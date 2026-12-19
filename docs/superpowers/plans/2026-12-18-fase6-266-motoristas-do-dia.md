# 6.266: "Motoristas do dia" no fim do Efetivo do dia (página e PDF)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (frontend-design:frontend-design na Task 3). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No fim do Efetivo do dia (a tela da Visualização e o PDF) aparece uma lista dos militares do quadro de motoristas que estão no efetivo do dia, para saber de relance quem pode dirigir e onde está.

**Architecture:** A lista sai do efetivo que a tela e o PDF já montam, sem consulta nova por militar:
- a leitura das ocupações (`ocupacoesDoDia`) passa a trazer `motorista` e `cnh` do militar;
- cada linha ocupada do cartão leva a marca do motorista;
- uma função pura monta e ordena a lista;
- no PDF, ela vira um bloco `parte`, que a folha já sabe desenhar (`folha.ts` não muda);
- na página, um componente no fim.

**Tech Stack:** Hono, pdf-lib (via `desenharFolhas`), React + TanStack Query, vitest.

**Spec:** item 235 do Pool da validação (`itens/235`, decisão do usuário de 18/12/2026). Depende da 6.265, que garante que o militar do Pronto nunca tem Saldo nem Expediente; esta entrega não confere jornada nenhuma.

## Global Constraints

**Título.** A lista se chama `Motoristas do dia`, igual na página e no PDF.

**Quem entra.** Todo militar com `motorista = true` (o quadro de motoristas) que ocupa uma função num cartão do efetivo do dia, mesmo que esteja escalado em outra função.
- Ficam de fora: quem não está no efetivo (folga, afastado sem serviço mantido) e as vagas "(vago)".

**Colunas, nesta ordem:**

| Horário | Militar | CNH | Guarnição | Função | SB |
|---|---|---|---|---|---|
| `08h–20h`, início e fim do turno, no formato do documento | posto + nome de guerra + matrícula, como nas outras linhas | categorias de `cnhParaEscala(m)` juntas, ex.: "B, C, D" | nome do cartão | função da linha | sigla da unidade do efetivo onde ele está |

**Ordem.** Pelo início do serviço (os minutos `desde` do turno no dia de serviço, 6.202). No empate, pela antiguidade (a mesma `porAntiguidade` do efetivo: ordem do posto, antiguidade, nome).

**Uma linha por serviço.** Quem tem dois serviços no dia aparece em duas linhas. Uma alocação com acúmulo aparece uma vez só, na função principal.

**Uma lista só por documento:**
- no PDF de várias unidades (`documentoDaArvore`), a lista sai uma vez, no fim, com as linhas de todas as unidades do PDF;
- no PDF de uma unidade só, ela sai no fim dele.

**Sem motorista no dia, a lista não aparece**: nem quadro vazio, nem título.

**Arquivos que não mudam.** `apps/api/src/documentos/folha.ts` e `apps/api/src/documentos/escala-do-mes.ts` são da DESENVOLVIMENTO 2 (6.269). Esta entrega usa o bloco `parte` que já existe.
- Se faltar algo na folha, pare e avise a PLANEJAMENTO, em vez de mexer.
- Antes de começar, faça `git fetch` e confira se a 6.269 já foi mesclada. Se foi, parta da `main` com ela.

**Gerais.** Nenhuma rota nova (a lista vem nas respostas que já existem). Nomes fictícios nos testes.
- RN-175: a regra da lista.
- Uma linha em `docs/decisoes.md`.

## Review Focus

- **Página com unidades de baixo**: o efetivo de cada subordinada só é lido quando o bloco dela é aberto, e isso existe para poupar tráfego. Chamo eu: a lista da página junta a unidade da tela e os blocos abertos, e é refeita quando um bloco abre. Ela não lê sozinha as unidades fechadas.
  - Quando houver blocos fechados, uma linha discreta embaixo do título diz: "Inclui as unidades abertas acima."
  - Isso é provisório, para a validação conferir. Teste na Task 3.
- **Turno da noite que começa antes das 08h do dia**: o turno de `desde` negativo vem antes do de 08h. Teste na Task 1.
- **O mesmo militar em duas unidades do PDF**, num serviço em cada: duas linhas, cada uma com a sua SB. Teste na Task 2.
- **Quem saiu por permuta**: entra quem está na linha agora, e não quem saiu (o campo `saiu`). Teste na Task 1.
- **Motorista sem nenhuma CNH cadastrada**: a coluna CNH mostra "—". Teste na Task 1.

---

### Task 1: A marca do motorista nas linhas e a função da lista

**Files:**
- Modify:
  - `apps/api/src/escala/efetivo-da-corporacao.ts`: a consulta de `ocupacoesDoDia` traz `m.motorista, m.cnh`. `Ocupacao` ganha `motorista: boolean; cnh: string[]`. A linha ocupada do cartão leva `motorista`.
  - `pacotes/contratos/src/visualizacao.ts`: o ramo ocupado de `LinhaDaFuncaoNaCorporacao` ganha `motorista?: { cnh: string[]; ordemDoPosto: number; antiguidade: number | null }`, só quando ele é do quadro de motoristas.
- Create:
  - `pacotes/contratos/src/motoristas-do-dia.ts`, exportado no índice dos contratos. A função é pura e o site também a usa.
  - `pacotes/contratos/test/motoristas-do-dia.test.ts`, ou a pasta de testes em que os contratos já testam funções.

**Interfaces:**
- Produces:
  - `export const TITULO_MOTORISTAS = 'Motoristas do dia'`
  - `export type LinhaDoMotorista = { horario: string; desde: number; militar: string; matricula: string; cnh: string; guarnicao: string; funcao: string; sb: string }`
  - `export function motoristasDoDia(efetivos: { unidadeSigla: string; turnos: TurnoNaCorporacao[] }[]): LinhaDoMotorista[]`: já na ordem. O desempate da antiguidade usa o `motorista.ordemDoPosto`/`antiguidade` da linha e depois o nome.

- [ ] **Step 1:** Escrever os testes de `motoristasDoDia`, com nomes fictícios:
  - dois efetivos (SB fictícias "1ª SB" e "3ª SB");
  - um motorista com dois serviços: duas linhas;
  - um não motorista: fora;
  - uma vaga: fora;
  - a linha com `saiu`: entra quem ocupa;
  - um turno com `desde: -120` antes de um com `desde: 0`;
  - um empate de horário desfeito pela antiguidade;
  - um motorista sem CNH: "—".
- [ ] **Step 2:** Rodar e ver falhar. Implementar e ver passar.
- [ ] **Step 3:** Rodar os testes que já existem do efetivo da corporação (`grep -rl montarEfetivoDaCorporacao apps/api/test`). Atualizar os `toEqual` que agora recebem `motorista`.
- [ ] **Step 4:** Commit `6.266: a marca do motorista nas linhas do efetivo do dia e a lista dos motoristas (RN-175)`.

### Task 2: O PDF

**Files:**
- Modify: `apps/api/src/documentos/efetivo-do-dia.ts`.
  - `documentoDoDia` ganha a opção `{ semMotoristas?: boolean }` e devolve também `efetivo` (o `e` que já monta).
  - Sem a opção, acrescenta ao fim de `blocos` o bloco abaixo, só se houver linhas:

    ```
    { tipo: 'parte', titulo: TITULO_MOTORISTAS, tabelas: [{ colunas: [Horário, Militar, CNH, Guarnição, Função, SB], linhas }] }
    ```

    As colunas usam pesos parecidos com os da enquete: Horário 1, Militar 2.4, CNH 0.8, Guarnição 1.6, Função 1.4, SB 0.8.
  - `documentoDaArvore` chama cada unidade com `semMotoristas: true`, junta os `efetivo` e, se houver linhas, desenha mais uma folha com `desenharFolhas`. Essa folha leva o mesmo cabeçalho e rodapé da primeira, título `Motoristas do dia · <sigla de cima>` e um bloco `parte`. Ela é anexada ao fim do PDF juntado.
- Test: `apps/api/test/efetivo-do-dia-motoristas.test.ts`. Ler o texto do PDF como os testes de PDF já fazem (`grep -rl "documentoDoDia\|documentoDaArvore" apps/api/test`).

- [ ] **Step 1:** Escrever os testes:
  - PDF de uma unidade com motorista: o texto tem "Motoristas do dia" depois da última guarnição;
  - sem motorista: o texto não tem o título;
  - PDF de duas unidades, cada uma com um motorista: o título aparece uma vez só, no fim, com as duas linhas e as duas SB.
- [ ] **Step 2:** Rodar e ver falhar. Implementar e ver passar.
- [ ] **Step 3:** Commit.

### Task 3: A página

**Files:**
- Create: `apps/web/src/componentes/visualizacao/MotoristasDoDia.tsx`. É a tabela no estilo das tabelas da Visualização; no celular, cada linha vira um cartão com Horário e Militar em cima e o resto embaixo.
- Modify:
  - `apps/web/src/routes/_app/efetivo-da-corporacao.tsx`: no fim da página, `<MotoristasDoDia efetivos={[dados.data, ...blocosAbertosCarregados]} haFechados={…} />`.
  - `apps/web/src/componentes/efetivo-do-dia/BlocosDasSubordinadas.tsx`: expõe os efetivos já carregados dos blocos abertos, lendo do cache do TanStack Query com as mesmas chaves (sem nova leitura).
- Test: `apps/web/src/__testes__/motoristas-do-dia.test.tsx`.

- [ ] **Step 1:** Escrever os testes:
  - com motoristas: o título e as linhas na ordem;
  - sem motoristas: nada;
  - com um bloco fechado: a frase "Inclui as unidades abertas acima.";
  - abrir o bloco: as linhas dele entram.
- [ ] **Step 2:** Rodar e ver falhar. Implementar (skill frontend-design:frontend-design) e ver passar.
- [ ] **Step 3:** Commit.

### Task 4: Documentação e verificação

- Modify:
  - `docs/negocio/regras/` (o arquivo onde estão as regras do Efetivo do dia; achar com `grep -rln "Efetivo do dia" docs/negocio/regras`): a RN-175, com o texto das Global Constraints, Confirmada (18/12/2026), Sim (6.266). A provisória da página com blocos fechados fica marcada na coluna de situação.
  - `docs/decisoes.md`: uma linha.
  - `docs/telas/`: a tela do efetivo do dia, se existir um arquivo dela.
- [ ] Rodar `pnpm test && pnpm typecheck && pnpm build:vercel`. Tudo verde.
- [ ] Commit, push e resumo nas 8 partes.
