# 6.255 — O Efetivo do dia com as unidades subordinadas e um PDF só (item 229)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a unidade que tem unidades abaixo vê, no Efetivo do dia, o efetivo das subordinadas em blocos, e tira um PDF só das que marcar. Vale nas duas telas: a do escalante (`routes/_app/efetivo-por-dia.tsx`) e a da Visualização (`routes/_app/efetivo-da-corporacao.tsx`).

**Architecture (a forma A, escolhida pelo usuário):**
- **A árvore.** Ao abrir, vem só a árvore das subordinadas com a contagem de guarnições do dia de cada uma: `GET /api/unidades/:u/efetivo-do-dia/:data/arvore`.
- **O bloco.** Ao abrir, o bloco busca o efetivo da unidade pela montagem de hoje (`apps/api/src/escala/efetivo-da-corporacao.ts`), com as mesmas regras de prévia, afastamento e vaga. A rota é a que a Visualização já usa para uma unidade.
- **O PDF.** Junta o documento de cada unidade marcada (`documentoDoDia` em `apps/api/src/documentos/efetivo-do-dia.ts`), num arquivo só, e cada unidade começa numa página nova: `POST …/efetivo-do-dia/:data/pdf { unidades: string[] }`.
- Sem migração.

**Tech Stack:** Hono + PGlite, a geração de PDF que já existe, React, Vitest.

**Spec:** item 229 do pool da VALIDAÇÃO (`itens/229`), decidido pelo usuário em 17/12. As decisões:
- Vale para qualquer unidade que tenha unidades abaixo, em qualquer nível, pela árvore. Nada de sigla no código.
- Todas as subordinadas ficam na mesma página, um bloco por unidade. Os blocos ficam dentro de blocos. Aparecem abertas só as unidades logo abaixo. Cada bloco abre e mostra as de dentro, e só busca os dados quando é aberto.
- Os blocos das subordinadas são só para ler. A meta do dia, o "Adicionar guarnição" e o escalar continuam na tela de cada unidade.
- A unidade de cima, se tiver guarnições próprias, vem primeiro e continua como hoje: editável na tela do escalante.
- A ordem é a da árvore. As unidades sem nada no dia ficam numa linha no fim ("Sem guarnição neste dia: …"), sem bloco.
- Cada bloco tem a marca "entra no PDF". Marcar um bloco marca tudo o que está dentro dele. Todas começam ligadas, e o botão diz quantas estão marcadas ("Gerar PDF (3)").
- O PDF é um arquivo só, cada unidade numa página nova, na ordem da tela. Ele inclui o marcado mesmo que o bloco não tenha sido aberto.
- Na Visualização, qualquer conta vê e tira o PDF da área, porque a escala é pública. A regra de prévia de hoje continua: a prévia só para a unidade e as de baixo.

## Decisão da PLANEJAMENTO (provisória, para a BACK-END medir)

- **Limite do PDF:** no máximo **30 unidades** por arquivo. Com mais marcadas, o botão fica desligado com a frase "Marque até 30 unidades para gerar o PDF.".
- Enquanto o PDF é gerado, o botão diz "Gerando o PDF…".
- O limite fica numa constante do contrato (`MAX_UNIDADES_NO_PDF = 30`), para a BACK-END ajustar depois da medição.
- **A BACK-END confirmou os 30 (17/12)** e pediu três ajustes, que fazem parte desta entrega:
  1. **As unidades do PDF são montadas uma de cada vez,** sem `Promise.all`. O pool tem 3 conexões, e em paralelo um PDF de 30 unidades trava as outras telas.
  2. **O que é igual para todas é lido uma vez só:** quem gerou e o horário de agora.
  3. **Os blocos das subordinadas ficam numa chave fora de `['efetivo-do-dia']`,** como `['efetivo-do-dia-bloco', unidade, dia]`. Lançar na unidade de cima, pela tela do escalante, não pode reler os blocos abertos, porque `atualizarQuemDependeDaEscala` invalida o prefixo `['efetivo-do-dia']`.

## Global Constraints

- **A árvore** sai do `caminho` (ltree). Ela mostra só as unidades ativas abaixo de `:u` que a conta pode ver, pela mesma porta da tela de cada uma. A contagem de guarnições do dia sai numa consulta só, para a árvore inteira.
- **Sem consulta por unidade ao abrir.** Só a árvore. Cada bloco aberto faz a leitura de uma unidade, como a tela dela faria.
- **O PDF** chama `documentoDoDia` por unidade marcada e junta as páginas. O histórico de PDFs gerados (6.161) guarda um registro só, da unidade de cima, com a lista das unidades.
- **A unidade sem subordinadas** fica com a tela idêntica à de hoje.
- Sem migração. Se o histórico precisar de uma coluna para a lista das unidades, pare e me avise antes.
- Nomes fictícios nos testes.
- Não toque nas telas e nos arquivos das notas (6.253) nem da Grade (6.251 e 6.254).

## Review Focus

- **Uma SB sem nada abaixo:** a tela fica igual à de hoje.
- **A DivOp sem guarnições próprias:** abre direto nos blocos das SBs, sem o "vazio" de hoje.
- **Desmarcar um bloco de dentro:** o de fora fica marcado em parte (o estado indeterminado), e o PDF sai sem o desmarcado.
- **O CBMPE inteiro:** a árvore abre com uma consulta só, e mais de 30 marcadas mostra a frase do limite.
- **Uma prévia de subordinada na Visualização:** só aparece para quem vê a prévia, como hoje.

---

### Task 1: A árvore e o PDF (API)

**Files:**
- Modify: `apps/api/src/escala/efetivo-da-corporacao.ts` (`arvoreDoEfetivo(c, usuarioId, unidadeId, dia)`)
- Modify: `apps/api/src/documentos/efetivo-do-dia.ts` (`documentoDaArvore(c, usuarioId, unidades[], dia)`)
- Modify: `apps/api/src/escala/visualizacao-rotas.ts` (as duas rotas)
- Modify: `pacotes/contratos/src/efetivo-do-dia.ts`:
  - `ArvoreDoEfetivo = { unidades: { id; sigla; maeId: string | null; guarnicoes: number }[] }`;
  - `PedidoDoPdfDaArvore`;
  - `MAX_UNIDADES_NO_PDF`.
- Test: `apps/api/test/efetivo-do-dia-arvore.test.ts`

- [ ] **Step 1:** os testes.
  - A árvore do 2º GB, com as contagens.
  - Nenhuma sigla no código: o teste usa uma árvore de nomes inventados.
  - O número de consultas da árvore não cresce com o número de unidades.
  - O PDF com 2 unidades tem as páginas das duas, na ordem pedida.
  - Mais de 30 unidades dá 400 com a frase.
  - O PDF de 2 unidades tem um teto de consultas, pelo `noPedido`, e as unidades são montadas uma de cada vez.
  - A prévia segue a regra de hoje.
- [ ] **Step 2:** rodar, implementar, rodar.
- [ ] **Step 3:** commit `6.255: a árvore do Efetivo do dia e o PDF de várias unidades (API)`.

### Task 2: As duas telas

**Files:**
- Modify: `routes/_app/efetivo-por-dia.tsx`, `routes/_app/efetivo-da-corporacao.tsx` e um componente novo, `componentes/efetivo-do-dia/BlocosDasSubordinadas.tsx`, com o `GerarPdf` que já existe adaptado
- Test: `apps/web/src/__testes__/efetivo-do-dia-subordinadas.test.tsx`

- [ ] **Step 1:** os testes do Review Focus.
  - Bloco aberto só pede ao abrir.
  - A marca e o estado indeterminado.
  - "Gerar PDF (N)".
  - A linha "Sem guarnição neste dia: …".
  - O limite de 30.
  - A unidade sem subordinadas igual a hoje.
  - Escalar na unidade de cima não pede de novo os blocos abertos.
- [ ] **Step 2:** rodar, implementar, rodar.
- [ ] **Step 3:** a linha em `docs/decisoes.md` (17/12, item 229, com o limite provisório de 30). Depois `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 4:** commit `6.255: o Efetivo do dia com as subordinadas e um PDF só (telas)`.
