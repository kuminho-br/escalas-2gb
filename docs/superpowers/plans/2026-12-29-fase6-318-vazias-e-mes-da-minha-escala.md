# 6.318: "1 vazia" na Escala do mês e a Minha escala no mês do próximo serviço

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** acertar dois defeitos pequenos de tela que a UNIVERSIDADE achou na produção dos vídeos (29/12).

**Architecture:** as duas partes são só do site (apps/web). Não há migração nem mudança na API.

**Tech Stack:** React, TanStack Router/Query, Vitest + Testing Library.

**Origem:** a mensagem da UNIVERSIDADE de 29/12. Na parte 2 o usuário escolheu a opção A, abrir no mês do próximo serviço (29/12).

## Global Constraints

- Os dados dos testes são fictícios.
- Para a concordância, usar o `pluralDe` que já existe (apps/web/src/lib/efetivo-da-corporacao.ts:76). Não criar outra função.
- A busca `?mes=` continua mandando. A tela só muda de mês sozinha quando o endereço não traz o mês.

## Review Focus

- **Mês de hoje com serviço que já passou.** A tela fica no mês de hoje e não pula. Só pula quando a lista do mês vem vazia.
- **O militar volta ao mês de hoje pela seta.** A tela não pode pular de novo, porque agora o `?mes=` está no endereço.
- **Lista de próximos serviços com erro ou vazia** (inclui a conta que não é militar, que recebe 404). A tela fica no mês de hoje com a frase "Nenhum serviço em …" de hoje.
- **Botão Voltar do navegador.** O pulo usa `replace`, para que Voltar não caia num endereço que pula de novo.
- **Próximo serviço de um mês anterior** (o turno que virou a meia-noite do dia 1º). A tela só pula para um mês posterior ao de hoje.

---

### Task 1: concordância no resumo da Escala do mês

**Files:**
- Modify: `apps/web/src/routes/_app/escala-do-mes.tsx:196-199`
- Test: um caso novo no teste da Escala do mês que já confere o resumo (o implementador escolhe o arquivo; procurar "vagas obrigatórias" em `apps/web/src/__testes__`)

- [ ] **Step 1: teste que falha.** Com 1 vaga obrigatória vazia, de 1 no total, o resumo diz `0 de 1 vaga obrigatória preenchida, 1 vazia`. Com 3 obrigatórias e 1 vazia: `2 de 3 vagas obrigatórias preenchidas, 1 vazia`. Com 3 e 2 vazias, o texto de hoje continua: `1 de 3 vagas obrigatórias preenchidas, 2 vazias`.
- [ ] **Step 2: rodar e ver falhar.** `pnpm --filter web test -- <arquivo>`
- [ ] **Step 3: implementar.** "vaga obrigatória preenchida" fica no singular quando o total é 1, e "vazia" fica no singular quando são 1 vazia. O span com a cor de pendência continua em volta da parte das vazias.
- [ ] **Step 4: rodar e ver passar, e rodar `pnpm --filter web test`.** Os testes que esperam o plural com total maior que 1 não mudam.
- [ ] **Step 5: commit.** Mensagem: `6.318: o resumo da Escala do mês concorda no singular (1 vazia, 1 vaga obrigatória)`

### Task 2: a Minha escala abre no mês do próximo serviço

**Files:**
- Modify: `apps/web/src/routes/_app/minha-escala.tsx` (função `MinhaEscala`)
- Test: `apps/web/src/__testes__/minha-escala.test.tsx` e `apps/web/src/__testes__/minha-escala-servicos.test.tsx`

**Interfaces:**
- Consumes: `consultaProximosServicos()` (apps/web/src/api/visualizacao.ts:9), que chama `GET /api/eu/proximos-servicos` e devolve `{ servicos: MeuServico[] }` em ordem de data. `mesAtual()` em apps/web/src/lib/meses.ts.

**Regra:**
1. A tela olha a próxima data só quando três coisas valem juntas:
   - `busca.mes` está vazio;
   - a consulta do mês de hoje já respondeu;
   - a lista do mês de hoje veio vazia.
2. Nesse caso, a tela lê `consultaProximosServicos()`.
3. Se o primeiro serviço é de um mês posterior ao de hoje, a tela navega com `replace: true` para `?mes=<aaaa-mm desse serviço>`. A aba do endereço não muda.
4. Em todos os outros casos, a tela fica onde está e mostra a frase vazia de hoje. Isso inclui erro, lista vazia, 404 e serviço do mesmo mês ou de antes.
5. A frase vazia "Nenhum serviço em …" (componentes/minha-escala/Servicos.tsx:28) não muda.

A consulta dos próximos serviços só roda nesse caso (`enabled`). A tela inicial já usa a mesma chave, então o cache serve as duas.

- [ ] **Step 1: testes que falham.** Fixar hoje em 2026-12-08 e abrir `/minha-escala` sem `?mes=`. Fazer cinco testes:
  - **Dezembro vazio e próximo serviço em 2027-01-05:** a tela vai sozinha para `?mes=2027-01` e mostra o serviço de janeiro. `GET /api/eu/proximos-servicos` é chamado 1 vez.
  - **Dezembro vazio e próximos serviços vazios:** fica "Nenhum serviço em dezembro de 2026" e o endereço não ganha `mes`.
  - **Dezembro vazio e próximos serviços com 404:** o mesmo do caso anterior.
  - **Dezembro com serviço que já passou:** a tela não pula. `GET /api/eu/proximos-servicos` não é chamado.
  - **Abrir com `?mes=2026-12` e dezembro vazio:** a tela não pula e `GET /api/eu/proximos-servicos` não é chamado.
  
  O teste de hoje "o mês sem serviço diz o que acontece" (minha-escala.test.tsx:68) passa a simular os próximos serviços vazios, ou a abrir com `?mes=2026-12`, e continua esperando a frase.
- [ ] **Step 2: rodar e ver falhar.** `pnpm --filter web test -- minha-escala`
- [ ] **Step 3: implementar a regra acima em `MinhaEscala`.** Usar um `useEffect` que dispara quando os dados do mês e os próximos serviços chegam.
- [ ] **Step 4: rodar e ver passar, e rodar `pnpm --filter web test`.**
- [ ] **Step 5: commit.** Mensagem: `6.318: a Minha escala abre no mês do próximo serviço quando o mês de hoje não tem nenhum`

### Fim

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`
- [ ] Enviar a branch `fase6-318-vazias-e-mes-da-minha-escala` e o resumo à PLANEJAMENTO.
