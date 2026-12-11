# 6.161.2: o PDF da escala do mês com as vagas, sem "Militares da escala" e com os turnos separados

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Urgente** (pedido do usuário, 10/12).

**Objetivo:** três acertos no PDF da escala do mês, pedidos pelo usuário em 10/12, depois de ver a 6.161 em produção:
1. **Sai a seção "Militares da escala"** do fim do documento: "não preciso dessa seção".
2. **"Militares no documento" passa a falar das vagas:** "deve-se entender as vagas, se ele deve mostrar as funções sem militar escalado, e não os militares que deixaram de ser escalados".
   - **"Todos"**: cada turno mostra as funções da guarnição também sem ninguém, com o traço.
   - **"Só os escalados"**: só as linhas com militar.
3. **Os turnos do mesmo dia ficam mais separados:** "precisa uma maior divisão visual entre os turnos do mesmo dia". Hoje o fio entre dois turnos é o mesmo cinza-claro das linhas.

**Branch:** `fase6-161-2-sem-militares-da-escala`. Sem migração.

**Como funciona hoje:**
- [apps/api/src/documentos/escala-do-mes.ts](../../../apps/api/src/documentos/escala-do-mes.ts):
  - `linhasDaFaixa(f)` (linha 22) mostra só as funções ocupadas. Só quando a faixa não tem ninguém ela mostra uma linha vazia por função da composição, qualquer que seja o cadastro.
  - Com `militares_doc = 'todos'`, `documentoDaEscala` acrescenta o bloco `militares`, montado por `militaresDaEscala()` (linhas 42 a 56 e 79 a 82).
- [apps/api/src/documentos/folha.ts](../../../apps/api/src/documentos/folha.ts):
  - a variante `'militares'` de `BlocoDaFolha` (linha 19);
  - o método `militares()` (linhas 379 a 409) e o despacho dele (linha 479);
  - na `tabelaDoMes`, o fio entre dois turnos do mesmo dia (linha 296) é igual ao das linhas: `1 * PX`, `C.fio` (#E6E6E6). Ele só começa uma coluna antes, na do Turno.
- [apps/api/src/documentos/textos.ts](../../../apps/api/src/documentos/textos.ts) tem `militaresDaEscala`.
- **No site:**
  - a linha do estado da escala aberta diz "… · todos os militares no documento" (`textoDoCadastro`, `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx`, linha 34);
  - Configurações › Escalas oferece "Todos os militares" (`apps/web/src/routes/_app/escalas/$id.tsx`, linha 132);
  - a prévia da importação diz "todos os militares" (`NOME_MILITARES`, `apps/api/src/importacao/servicos-escalas.ts`, linha 97).
- **O PDF do Efetivo do dia já mostra as vagas** pela regra do mínimo: `apps/api/src/escala/efetivo-da-corporacao.ts`, linha 130 (`for (let i = ocupantes.length; i < f.minimo; i++)`).

## Decisões da PLANEJAMENTO

- **A. A seção sai inteira.** Saem:
  - a variante `'militares'` de `BlocoDaFolha`, o método `militares()`, o despacho, `TEXTOS.militaresDaEscala` e `militaresDaEscala()`;
  - os imports que ficarem sem uso: `diasDoMes`, `PODE_SER_ESCALADO`, `SO_QBMG_OU_SEM_QUADRO` e o que mais o typecheck apontar;
  - as citações da lista dos militares nos comentários do topo dos arquivos.
- **B. As vagas, pela regra do Efetivo do dia.** `linhasDaFaixa(f, militares: 'todos' | 'escalados')`, guarnição por guarnição e função por função, na ordem da composição:
  - **`'todos'`**:
    - primeiro os ocupantes da função;
    - depois uma linha vazia (`posto`, `nome` e `matricula` vazios, que a folha desenha com o traço) para cada vaga que falta até o `minimo` da função (`max(0, minimo − ocupantes)`);
    - por fim, os "Sem posto".
  - **`'escalados'`**: só os ocupantes e os "Sem posto".
  - **A faixa que fica sem nenhuma linha** (com `'escalados'`, ou com `'todos'` e todos os mínimos em zero) leva uma linha só, toda com traço: `{ funcao: '', posto: '', nome: '', matricula: '' }`. Isso só acontece com "Dias no documento: Todos os dias", porque "Só os dias com escalados" já tira a faixa vazia.
  - O rótulo com o nome da guarnição, quando a faixa tem mais de uma, não muda.
- **C. O fio entre os turnos do mesmo dia:**
  - cor nova `C.entreTurnos = cor('#8C8C8C')`;
  - espessura `1.5 * PX`;
  - da coluna do Turno (`this.col.x[1]`) até `DIREITA`.

  A hierarquia fica: entre dias, o fio preto; entre turnos, o cinza médio mais grosso; entre linhas, o cinza-claro. Uma faixa de fundo por turno brigaria com o cinza do fim de semana e do feriado, que já pinta o dia inteiro. Por isso a divisão é só o fio.
- **D. Os textos dos militares viram textos das vagas:**
  - linha do estado da escala aberta: "com as vagas vazias no documento" ou "só os escalados no documento";
  - opção do cadastro: "Todas as vagas, também as vazias" (a outra continua "Só os escalados");
  - `NOME_MILITARES.todos` na importação: "todas as vagas".

  O nome do campo ("Militares no documento"), a coluna `militares_doc`, o contrato e a coluna da planilha de importação não mudam.

## Review Focus

1. **A função com mínimo 2 e um ocupante**, com "Todos": sai o ocupante e uma linha vazia, nessa ordem.
2. **A função sem limite** (`maximo` nulo, 6.134) e com mínimo 0, sem ninguém: não sai linha vazia dela.
3. **O dia partido entre duas folhas** ("(cont.)"): o fio entre turnos não aparece no pé nem no topo da folha. Ele só fica entre dois turnos desenhados na mesma parte.
4. **O efetivo do dia não muda:** ele nunca teve a seção e tem as vagas dele. Os testes dele seguem verdes sem mexer.
5. **Os documentos já guardados no histórico** continuam como foram gerados. O histórico guarda o arquivo pronto, e nada é refeito.

---

### Task 1: a escala do mês, com as vagas e sem a seção

**Arquivos:**
- Modificar: `apps/api/src/documentos/escala-do-mes.ts`.
- Teste: `apps/api/test/documentos-rotas.test.ts`.

**O cenário do teste:**
- A ABT tem Chefe e Motorista, ambos com mínimo 1.
- A Ordinária é "todos" e "só os dias com escalados".
- A Completa é "só os escalados" e "todos os dias".

**Interfaces:**
- Produz: `linhasDaFaixa(f: FaixaDoDia, militares: 'todos' | 'escalados'): LinhaDoMes[]`. `paraAFolha` recebe a mesma regra.

- [ ] **Step 1: os testes falhando.** Em `documentos-rotas.test.ts`, primeiro no teste "só os dias com escalados ("Dias no documento"), e a lista dos militares…":
  - Renomear para `'"Todos" no cadastro: a vaga sem ninguém sai com o traço, e não há mais a lista dos militares (6.161.2)'`.
  - Trocar as duas linhas do bloco `militares` por:
    ```ts
    expect(d.blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes']);
    const dia3 = tabela.tipo === 'tabela-do-mes' ? tabela.dias.find((x) => x.dia === 3)! : null;
    expect(dia3!.turnos[0]!.linhas).toEqual([
      { funcao: 'Chefe', posto: 'SD', nome: 'ROCHA', matricula: expect.any(String) },
      { funcao: 'Motorista', posto: '', nome: '', matricula: '' },
    ]);
    ```
  - O resto do teste fica: título, subtítulo, dias 3 e 14, assinatura e cabeçalho.

  Depois, no teste "todos os dias e só os escalados: o dia vazio leva as funções com traço…":
  - Renomear para `'"Só os escalados" no cadastro: só as linhas com militar; o dia vazio leva uma linha só, com traço (6.161.2)'`.
  - Trocar o `some(… 'militares')` por `expect(d.blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes'])`.
  - Acrescentar, com `tabela` já achada:
    ```ts
    const doDia = (n: number) => (tabela?.tipo === 'tabela-do-mes' ? tabela.dias.find((x) => x.dia === n)!.turnos[0]!.linhas : []);
    expect(doDia(5)).toEqual([{ funcao: 'Chefe', posto: 'SD', nome: 'SOUSA', matricula: expect.any(String) }]);
    expect(doDia(1)).toEqual([{ funcao: '', posto: '', nome: '', matricula: '' }]);
    ```
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/documentos-rotas.test.ts`. Os dois testes falham: ainda vem o bloco `militares`, o dia 3 sai sem a vaga do Motorista e o dia 1 sai com as duas funções.
- [ ] **Step 3: implementar** as decisões A e B em `escala-do-mes.ts`: `blocos` só com a `tabela-do-mes`, `militaresDaEscala` sai e `linhasDaFaixa` passa a usar a regra. A consulta do cadastro continua lendo `militares_doc`, agora para as linhas.
- [ ] **Step 4:** ver passar. Depois rodar `pnpm --filter api exec vitest run test/documentos` inteiro.
- [ ] **Step 5: commit** `6.161.2: a escala do mês mostra as vagas pelo cadastro e perde a lista dos militares`.

### Task 2: a folha, sem a seção e com o fio entre os turnos

**Arquivos:**
- Modificar: `apps/api/src/documentos/folha.ts` e `apps/api/src/documentos/textos.ts`.
- Teste: `apps/api/test/documentos-folha.test.ts`.

**Interfaces:**
- Produz: `export type FioNaFolha = { pagina: number; x1: number; x2: number; y: number; espessura: number; cor: RGB }` e `desenharFolhas(d, opcoes: { registro?: TextoNaFolha[]; fios?: FioNaFolha[] })`. O `fio()` registra cada fio desenhado em `opcoes.fios`, quando ele vem, como o `texto()` já faz com o `registro`.

- [ ] **Step 1: os testes falhando**, em `documentos-folha.test.ts`.
  - `desenhar()` passa a criar e devolver também `fios: FioNaFolha[]`.
  - Teste novo: `'entre dois turnos do mesmo dia, o fio é cinza médio e mais grosso que o das linhas; num dia de um turno só, não há esse fio (6.161.2)'`. Dois dias: o 1º com três turnos de duas linhas, o 2º com um turno de duas linhas.
    ```ts
    const grossos = fios.filter((f) => f.espessura === 1.5 * 0.75);
    expect(grossos).toHaveLength(2); // só os dois do 1º dia
    for (const f of grossos) expect([f.cor.red, f.cor.green, f.cor.blue].map((c) => Math.round(c * 255))).toEqual([140, 140, 140]);
    const yTurno = (n: string) => registro.find((t) => t.texto.startsWith(n))!.y;
    expect(grossos.every((f) => f.y < yTurno('1º turno') && f.y > yTurno('3º turno'))).toBe(true);
    ```
    Os turnos se chamam "1º turno · 0h às 8h", "2º turno · 8h às 16h" e "3º turno · 16h às 0h".
  - Teste novo (Review Focus 3): `'o dia partido entre folhas não leva o fio grosso no pé nem no topo da folha (6.161.2)'`, com um dia de dois turnos de 35 linhas. Conferir que nenhum fio grosso fica abaixo de 50 pt nem na primeira linha da folha seguinte (`f.y` menor que o `y` do primeiro texto da tabela naquela página).
  - No teste "o dia vazio sai com o traço; o efetivo do dia, a lista dos militares e a nota também desenham":
    - tirar o bloco `{ tipo: 'militares', … }` da entrada;
    - tirar `'Militares da escala'`, `'SALES'` e `'PRADO'` do `arrayContaining`;
    - acrescentar `expect(textos).not.toContain('Militares da escala')`;
    - tirar "a lista dos militares" do título.
- [ ] **Step 2:** `pnpm --filter api exec vitest run test/documentos-folha.test.ts` e ver o teste novo falhar.
- [ ] **Step 3: implementar:**
  - a decisão A (saem a variante, o método, o despacho e o texto);
  - a decisão C (na linha 296, o fio de `fimDoTurno` usa `1.5 * PX` e `C.entreTurnos`; o fio entre linhas continua como está);
  - o registro dos fios.
- [ ] **Step 4:** `pnpm --filter api test` e `pnpm typecheck` verdes. Depois, `grep -rn "militaresDaEscala\|Militares da escala" apps/api/src` não acha nada.
- [ ] **Step 5: commit** `6.161.2: a folha sem a lista dos militares e com o fio entre os turnos`.

### Task 3: os textos das vagas

**Arquivos:**
- Modificar:
  - `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx` (`textoDoCadastro` e o comentário dela);
  - `apps/web/src/routes/_app/escalas/$id.tsx` (a `<option value="todos">`);
  - `apps/api/src/importacao/servicos-escalas.ts` (`NOME_MILITARES.todos`).
- Testes:
  - `apps/web/src/__testes__/escalas-da-corporacao.test.tsx`;
  - o teste do cadastro da escala (achar com `grep -rln "Militares no documento" apps/web/src/__testes__`; se nenhum olhar as opções, acrescentar um em `escalas.test.tsx`);
  - o teste da prévia da importação que diga "todos os militares" (achar com grep; se não houver, nada a mudar).

- [ ] **Step 1: os testes falhando** (decisão D):
  - na escala aberta, a frase passa a ser `'Só os dias com escalados · com as vagas vazias no documento'`;
  - o outro teste continua com `'Todos os dias do mês · só os escalados no documento'`;
  - no cadastro, `screen.getByRole('option', { name: 'Todas as vagas, também as vazias' })` existe e tem `value` `'todos'`.
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3: implementar** os três textos.
- [ ] **Step 4:** `pnpm --filter web test` e `pnpm --filter api test` verdes.
- [ ] **Step 5: commit** `6.161.2: "Militares no documento" fala das vagas`.

### Fim

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` verdes.
- [ ] No site local, com dados fictícios, gerar três PDFs e abrir cada um:
  - uma escala "Todas as vagas" e "Todos os dias", com um dia de três turnos e um turno incompleto: as vagas com traço e o fio cinza médio entre os turnos, sem a seção no fim;
  - a mesma com "Só os escalados": só as linhas com militar;
  - um dia partido entre folhas.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
