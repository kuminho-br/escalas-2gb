# 6.302: Exportar para o ESE, "Alguns dias" no lugar de "Um dia só"

> **Para quem executa:** use superpowers:executing-plans (ou subagent-driven-development), tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** na janela "Exportar para o ESE" (Escala do mês), o escalante lança um intervalo de dias ("de" e "até") no lugar de um dia só. Para um dia só, põe o mesmo dia nos dois campos.

**Origem:** item 266 do Pool da validação. Decisão do usuário de 23/12: em "Lançar" ficam "O mês inteiro" e "Alguns dias". Ele mandou planejar e executar. Muda a 6.292 (#820, migração 0125).

**Arquitetura:** o recorte deixa de ser um dia (`dia: string | null`) e vira um intervalo (`recorte: { de, ate } | null`, nulo = o mês inteiro). No banco, `ese_exportacao.dia` continua sendo o primeiro dia, e a coluna nova `ate` guarda o último (migração 0129). As exportações de um dia só, gravadas antes, ficam com `ate = dia`. A cadeia da diferença passa de "o dia" para "os dias do intervalo": a completa de um intervalo recomeça só aqueles dias no esperado, e a diferença de um intervalo compara só aqueles dias.

**Tecnologia:** Postgres (migração SQL), Hono + zod (`pacotes/contratos`), motor em `pacotes/dominio`, React + TanStack Query.

## Restrições gerais

- Mensagens, copiadas literalmente:
  - `MSG_DIA_FORA_DO_MES = 'Escolha um dia do mês da escala.'` (já existe; vale para os dois campos)
  - `MSG_ULTIMO_ANTES_DO_PRIMEIRO = 'O último dia vem antes do primeiro.'` (nova)
- Rótulos: "O mês inteiro" e "Alguns dias"; os campos se chamam "de" e "até" (aria-label "Primeiro dia a lançar" e "Último dia a lançar"); a frase de ajuda é "Escolha dias de {mês por extenso}.".
- Como o recorte é dito em todo lugar (conferência, resultado, "Última exportação" e Histórico): `só o dia 05/01` quando de = até; `de 05/01 a 12/01` quando são diferentes; `mês inteiro` quando é o mês inteiro. Uma função só, `recorteDe`, para todos esses lugares.
- Ao escolher "Alguns dias", "de" vem com o primeiro dia do mês e "até" com o último.
- A migração 0129 pode ser aplicada antes da 0128 (#832, ainda não mesclada), porque o `migrar` aplica as que faltam pelo nome. Ela não pode tocar na 0128.
- Nenhum dado pessoal real nos testes: só matrículas e nomes fictícios, com a marca `de_teste` quando gravam no banco de teste.

## Pontos para a revisão

1. **Exportação antiga de um dia só:** a 0129 preenche `ate = dia`. O Histórico mostra "só o dia 05/01", e a diferença depois dela continua a mesma.
2. **Intervalos que se cruzam:** uma completa de 05 a 12 depois de uma diferença de 10 a 15 recomeça só de 05 a 12 no esperado; os dias 13 a 15 continuam como estavam.
3. **"Já exportado" com cruzamento parcial:** o aviso da completa e a escolha automática da "Só a diferença" valem quando alguma exportação anterior cobriu pelo menos um dia do intervalo, ou o mês inteiro.
4. **Campo apagado à mão:** "de" ou "até" vazio, ou fora do mês, não confere nada e mostra `MSG_DIA_FORA_DO_MES`. "até" antes de "de" mostra `MSG_ULTIMO_ANTES_DO_PRIMEIRO`. O botão de gerar fica desligado nos dois casos.
5. **A API recusa o que a tela barraria:** só um dos dois campos, um dia fora do mês ou "até" antes de "de" dão 400 com a mensagem certa, no GET da conferência e no POST.

---

### Tarefa 1: Migração 0129 e o motor

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0129_exportacao_do_ese_por_intervalo.sql`
- Criar: `apps/api/test/migracao-0129.test.ts` (no molde do `migracao-0125.test.ts`, se existir, ou do `migracao-0127.test.ts`)
- Modificar: `pacotes/dominio/src/ese.ts`, com os testes em `pacotes/dominio/test` junto dos de `esperadoNoEse`

**Interfaces:**
- Produz, em `dominio`:
  - `type RecorteDoEse = { de: string; ate: string }`
  - `ExportacaoParaOEsperado` com `recorte: RecorteDoEse | null` no lugar de `dia`
  - `restringirAoRecorte(esperado: Set<string>, r: RecorteDoEse): Set<string>`, que substitui `restringirAoDia`
  - `doRecorte(linhas, r: RecorteDoEse | null)`, que substitui `doDia`
  - `noRecorte(dia: string, r: RecorteDoEse): boolean`, que é `r.de <= dia && dia <= r.ate`
  - `recortesSeCruzam(a: RecorteDoEse | null, b: RecorteDoEse | null): boolean` (nulo cruza com tudo)

- [ ] **Passo 1: escrever a migração.**
  - `alter table ese_exportacao add column if not exists ate date;`
  - `update ese_exportacao set ate = dia where dia is not null and ate is null;`
  - A restrição `ese_exportacao_intervalo`, criada só se ainda não existir (no molde da 0125): `check ((dia is null) = (ate is null) and (ate is null or (ate >= dia and date_trunc('month', ate)::date = mes)))`.
  - O comentário do alto diz que `dia` passou a ser o primeiro dia e `ate` o último.
- [ ] **Passo 2: escrever os testes da migração.**
  - Uma linha antiga com `dia` fica com `ate = dia`.
  - Recusa `ate` sem `dia`, `ate < dia` e `ate` fora do mês.
  - Aplicar duas vezes não falha.
- [ ] **Passo 3: escrever os testes do motor.**
  - `esperadoNoEse` com uma completa de 05 a 12 tira do esperado só as chaves de 05 a 12.
  - A diferença de 10 a 15 compara só esses dias.
  - Com `de = ate`, o resultado é igual ao de hoje com `dia`.
  - `recortesSeCruzam({de:'2027-01-05',ate:'2027-01-12'}, {de:'2027-01-12',ate:'2027-01-20'})` é `true`.
  - `recortesSeCruzam` de 05 a 12 com 13 a 20 é `false`.
  - `recortesSeCruzam(null, x)` é `true`.
- [ ] **Passo 4:** rodar os testes e conferir que falham.
- [ ] **Passo 5:** implementar no `dominio`, trocando `dia` por `recorte` em `esperadoNoEse` e nos helpers.
- [ ] **Passo 6:** `pnpm --filter dominio test` e `pnpm --filter api test -- migracao-0129` passam.
- [ ] **Passo 7:** commit "6.302: o recorte do ESE vira um intervalo (migração 0129)".

### Tarefa 2: Contratos, API e script

**Arquivos:**
- Modificar: `pacotes/contratos/src/ese.ts`, `apps/api/src/ese/exportacao.ts`, `apps/api/src/ese/rotas-da-exportacao.ts` e `apps/api/src/ese/script.ts`
- Testes: `apps/api/test/ese-exportacao.test.ts` (e o teste do script, onde estiver)

**Interfaces:**
- Consome, da Tarefa 1: `RecorteDoEse`, `restringirAoRecorte`, `doRecorte` e `recortesSeCruzam`.
- Produz, em `contratos`:
  - `NovaExportacaoDoEse = z.object({ tipo, de: Data.nullable(), ate: Data.nullable() }).strict()`, que recusa um dos dois sozinho com `MSG_DIA_FORA_DO_MES`.
  - `ConferenciaDoEse.recorte`, `ConferenciaDoEse.anterior.recorte`, `ExportacaoDoEse.recorte` e `ItemDoHistoricoDoEse.recorte`, todos `RecorteDoEse | null`, no lugar de `dia`.
  - `MSG_ULTIMO_ANTES_DO_PRIMEIRO`.
- Rotas:
  - A conferência lê `?de=aaaa-mm-dd&ate=aaaa-mm-dd`; sem os dois, é o mês inteiro.
  - O POST lê `{ tipo, de, ate }`.
  - Erros: um só dos dois, ou qualquer um fora do mês, dão 400 `MSG_DIA_FORA_DO_MES`; `ate < de` dá 400 `MSG_ULTIMO_ANTES_DO_PRIMEIRO`. A mesma conferência vale em `gravarExportacao` (`Recusa`).
- `lerAlocacoesParaOEse(c, escalaId, unidadeId, mes, recorte)`: lê de `recorte.de` até `somarDias(recorte.ate, 1)`.
- `cadeiaDeExportacoes`: grava e lê `dia` e `ate`. `cobrindo` passa a ser `recortesSeCruzam(e.recorte, recorte)`.
- `avisoDaCompleta`: com recorte, `Os dias ${recorteDe} já foram exportados em ${quando}: a completa lança esses dias de novo e pode repetir militares no ESE. Prefira Só a diferença.`. Quando de = até, fica a frase de hoje: `O dia 05/01 já foi exportado…`.
- `gerarScript(linhas, { recorte, … })`:
  - A constante do alto deixa de ser `DIA` e vira `RECORTE` (`{ de, ate }` ou `null`).
  - A linha do console diz `Lança: só o dia 05/01/2027`, `Lança: de 05/01/2027 a 12/01/2027` ou `Lança: o mês inteiro`.
  - Só as linhas do recorte vão no script.

- [ ] **Passo 1: escrever os testes da API.**
  - A conferência de 05 a 12 conta só as alocações desses dias.
  - O POST grava `dia = 05` e `ate = 12`.
  - Os 400 dos pontos 4 e 5 da revisão.
  - A "Só a diferença" do mês inteiro, depois de uma completa de 05 a 12, não inclui de novo as linhas desses dias.
  - O ponto 2 da revisão.
  - O Histórico devolve `recorte`.
  - O script com recorte de dias diferentes diz `de 05/01/2027 a 12/01/2027`.
- [ ] **Passo 2:** rodar os testes e conferir que falham.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `pnpm --filter api test -- ese` e `pnpm typecheck` passam. O site ainda quebra no typecheck; ele é ajustado na Tarefa 3, e o commit pode esperar por ela.
- [ ] **Passo 5:** commit "6.302: a API e o script do ESE com o intervalo de dias".

### Tarefa 3: A janela "Exportar para o ESE"

**Arquivos:**
- Modificar: `apps/web/src/componentes/escala-do-mes/ExportarParaOEse.tsx` e `apps/web/src/api/ese.ts`
- Teste: `apps/web/src/__testes__/ese-exportacao.test.tsx`

**Interfaces:**
- Consome, da Tarefa 2: o contrato com `recorte` e as duas mensagens.
- `consultaConferenciaDoEse(escalaId, unidadeId, mes, tipo, recorte)`: a `queryKey` leva `recorte?.de` e `recorte?.ate`.
- `gerarExportacaoDoEse(…, { tipo, de, ate })`.

- [ ] **Passo 1: escrever os testes.**
  - A opção se chama "Alguns dias".
  - Ao escolhê-la, os dois campos vêm com o primeiro e o último dia do mês.
  - "até" antes de "de" mostra `O último dia vem antes do primeiro.`, e o botão fica desligado.
  - Um campo vazio mostra `Escolha um dia do mês da escala.`.
  - A conferência diz `de 05/01 a 12/01`, ou `só o dia 05/01` quando são iguais.
  - O Histórico mostra o recorte com a mesma frase.
  - `jaCobriu` com cruzamento parcial escolhe "Só a diferença".
- [ ] **Passo 2:** rodar os testes e conferir que falham.
- [ ] **Passo 3: implementar.**
  - Os estados `deDigitado` e `ateDigitado` substituem `diaDigitado`.
  - Os dois `Input type="date"` ficam lado a lado, com "de" e "até" na frente, `min`/`max` do mês e `aria-invalid` quando o valor é inválido. Numa tela estreita, quebram em duas linhas.
  - `recorteDe(r)` diz o recorte do jeito descrito nas restrições gerais.
  - `jaCobriu` usa `recortesSeCruzam`.
  - Os textos da janela trocam "Um dia só" por "Alguns dias" (o comentário do alto do componente também).
- [ ] **Passo 4: rodar as verificações.** `pnpm test && pnpm typecheck` e `pnpm build:vercel` passam.
- [ ] **Passo 5:** commit "6.302: a janela do ESE com Alguns dias (de… até…)".

## Fora desta entrega

- Lançar dias de meses diferentes num pedido só. A exportação continua presa ao mês da escala.
- Mudar o roteiro do script no ESE. Ele já lança bloco a bloco, com a data de cada um.
