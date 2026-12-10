# 6.161.2: o PDF da escala do mês sem a seção "Militares da escala"

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Urgente** (pedido do usuário, 10/12).

**Objetivo:** o PDF da escala do mês deixa de ter a seção "Militares da escala" no fim. Depois da tabela do mês vem direto a assinatura. Nenhuma escala gera mais essa seção, qualquer que seja o cadastro.

**Origem:** o usuário, em 10/12, depois da 6.161 entrar em produção: "não preciso dessa seção". Isso também encerra a dúvida da 6.161 sobre quem são os "militares da escala".

**Branch:** `fase6-161-2-sem-militares-da-escala`. Sem migração. A API muda, e o site muda numa frase.

**Como funciona hoje:**
- Em [apps/api/src/documentos/escala-do-mes.ts](../../../apps/api/src/documentos/escala-do-mes.ts), `documentoDaEscala` acrescenta o bloco `{ tipo: 'militares', … }` quando a escala tem `militares_doc = 'todos'`. Esse bloco é montado por `militaresDaEscala()`, linhas 42 a 56 e 79 a 82.
- Em [apps/api/src/documentos/folha.ts](../../../apps/api/src/documentos/folha.ts), as peças do bloco são:
  - o tipo `BlocoDaFolha` tem a variante `'militares'` (linha 19);
  - o método `militares()` desenha a seção (linhas 379 a 409);
  - `desenharFolhas` despacha o bloco (linha 479).
- [apps/api/src/documentos/textos.ts](../../../apps/api/src/documentos/textos.ts) tem `militaresDaEscala: 'Militares da escala'`.
- No site, a linha do estado da escala aberta diz "… · todos os militares no documento" ou "… · só os escalados no documento" (`textoDoCadastro` em `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx`, linha 34). Sem a seção, essa metade da frase não diz mais nada de verdade.

## Decisões da PLANEJAMENTO

- **A. Tirar o bloco inteiro, e não só escondê-lo.** Saem a variante `'militares'` de `BlocoDaFolha`, o método `militares()`, o despacho, `TEXTOS.militaresDaEscala` e `militaresDaEscala()`. Saem também os imports que ficarem sem uso: `diasDoMes`, `PODE_SER_ESCALADO`, `SO_QBMG_OU_SEM_QUADRO` e o que mais o typecheck apontar. A consulta do cadastro deixa de ler `militares_doc`. Os comentários do topo dos dois arquivos deixam de citar a lista dos militares.
- **B. A linha do estado da escala aberta** passa a dizer só os dias: "Todos os dias do mês" ou "Só os dias com escalados". O trecho dos militares sai.
- **C. Fica como está** (fora deste plano; o usuário decide depois se tira):
  - o campo "Militares no documento" em Configurações › Escalas;
  - a coluna `escala.militares_doc`;
  - o campo `militares` de `DocumentoDaEscala` no contrato e na rota da escala aberta;
  - a coluna da planilha de importação.

  Depois desta entrega, nada disso muda o que sai no documento. Tirar o campo mexe no contrato da importação e no cadastro, e isso não é urgente.

## Review Focus

1. **A escala com "Militares no documento: Todos os militares"** (a que hoje tem a seção) gera o PDF só com a tabela do mês e a assinatura.
2. **A assinatura continua no lugar.** Sem a seção, ela vem logo depois da tabela, na mesma folha se couber, e o rodapé "Página p de n" segue certo.
3. **O efetivo do dia não muda.** Ele nunca teve a seção, e os testes dele continuam verdes sem mexer.
4. **Os documentos já gerados** e guardados no histórico (`documento_gerado.pdf`) continuam como foram gerados. O histórico guarda o arquivo pronto, e nada é refeito.

---

### Task 1: a API sem a seção

**Arquivos:**
- Modificar: `apps/api/src/documentos/escala-do-mes.ts`, `apps/api/src/documentos/folha.ts` e `apps/api/src/documentos/textos.ts`.
- Testes: `apps/api/test/documentos-rotas.test.ts` e `apps/api/test/documentos-folha.test.ts`.

- [ ] **Step 1: o teste falhando** (Review Focus 1), em `documentos-rotas.test.ts`. No teste "só os dias com escalados ("Dias no documento"), e a lista dos militares com quem não foi escalado marcado":
  - Renomear para `'só os dias com escalados ("Dias no documento"), e nenhuma lista dos militares, mesmo com "Militares no documento: todos" (6.161.2)'`. A escala `ordinaria` é a de `militares_doc 'todos'`.
  - Trocar as duas linhas do bloco `militares` (o `find` e o `expect` de ROCHA, SOUSA e LIMA) por:
    ```ts
    expect(d.blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes']);
    ```
  - Manter o resto do teste (título, subtítulo, dias 3 e 14, assinatura e cabeçalho).
  - No teste "todos os dias e só os escalados…", trocar `expect(d.blocos.some((b) => b.tipo === 'militares')).toBe(false)` pela mesma linha `toEqual(['tabela-do-mes'])`. Ele tira o título "e não há a lista dos militares".
- [ ] **Step 2:** rodar `pnpm --filter api exec vitest run test/documentos-rotas.test.ts` e ver o primeiro teste falhar (vem `['tabela-do-mes', 'militares']`).
- [ ] **Step 3: implementar** a decisão A em `escala-do-mes.ts`: `blocos` fica só com a `tabela-do-mes`, e a função `militaresDaEscala` sai.
- [ ] **Step 4:** ver passar.
- [ ] **Step 5: a folha** (`folha.ts` e `textos.ts`, decisão A): saem a variante, o método, o despacho e o texto. Em `documentos-folha.test.ts`, no teste "o dia vazio sai com o traço; o efetivo do dia, a lista dos militares e a nota também desenham":
  - tirar o bloco `{ tipo: 'militares', … }` da entrada;
  - tirar `'Militares da escala'`, `'SALES'` e `'PRADO'` do `arrayContaining`;
  - acrescentar `expect(textos).not.toContain('Militares da escala');`;
  - tirar "a lista dos militares" do título.
- [ ] **Step 6:** `pnpm --filter api test` e `pnpm typecheck` verdes. Um resto de `'militares'` em `BlocoDaFolha` aparece no typecheck. Depois, `grep -rn "militaresDaEscala\|Militares da escala" apps/api/src` não acha nada.
- [ ] **Step 7: commit** `6.161.2: o PDF da escala do mês sem a seção "Militares da escala"`.

### Task 2: a linha do estado da escala aberta

**Arquivos:**
- Modificar: `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx` (`textoDoCadastro` e o comentário dela).
- Teste: `apps/web/src/__testes__/escalas-da-corporacao.test.tsx`.

- [ ] **Step 1: os testes falhando** (decisão B):
  - no teste "o título é o do cadastro…", a frase esperada passa a ser `'Só os dias com escalados'`;
  - o teste `'"Todos os dias do mês" e "só os escalados no documento" quando o cadastro pede'` vira `'"Todos os dias do mês" quando o cadastro pede, sem falar dos militares (6.161.2)'`. Ele continua com `doc('todos', 'escalados')`, espera `findByText('Todos os dias do mês')` e confere `expect(screen.queryByText(/no documento/)).toBeNull()`.
- [ ] **Step 2:** rodar `pnpm --filter web exec vitest run src/__testes__/escalas-da-corporacao.test.tsx` e ver falhar.
- [ ] **Step 3: implementar:** `textoDoCadastro` devolve só a parte dos dias. Ela continua recebendo `DocumentoDaEscala` (decisão C).
- [ ] **Step 4:** ver passar. Depois rodar `pnpm --filter web test`.
- [ ] **Step 5: commit** `6.161.2: a linha do estado da escala aberta diz só os dias`.

### Fim

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` verdes.
- [ ] Gerar no site local, com dados fictícios, o PDF de uma escala com "Todos os militares". Conferir que depois da tabela vem a assinatura, sem a seção.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
