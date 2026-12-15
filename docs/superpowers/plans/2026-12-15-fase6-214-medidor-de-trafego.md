# 6.214 O medidor de tráfego do banco, por rota e por dia Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saber, por dia e por rota, quantas chamadas e quantos bytes cada rota leu do banco (e quantos mandou ao navegador), para medir a economia da 6.213 e achar o próximo corte. Exemplo do usuário: "Grade geral: 1.200 chamadas, 310 MB ontem".

**Architecture:** A camada do banco (`apps/api/src/banco/banco.ts`, a `query` dos dois bancos) mede o tamanho de cada resultado (a soma do tamanho dos campos: texto pelo comprimento em UTF-8, `bytea` pelo comprimento dos bytes, número e data por um tamanho fixo) e soma ao pedido em curso, por um contexto do pedido (`AsyncLocalStorage`). Um middleware do Hono marca a rota casada (o padrão, como `/api/escalas/:id/mes/:mes`, nunca o caminho com ids) e, depois da resposta, grava o agregado numa tabela pequena com um `insert … on conflict do update` (somando), sem segurar a resposta (`waitUntil` na Vercel, como `acesso-por-email/enviar-email.ts:47` já faz). A gravação é ingress e não conta no limite. Migração 0110.

**Tech Stack:** Hono, Postgres, Node (`AsyncLocalStorage`), React, Vitest.

**Spec:** o pedido do usuário de 15/12, pela SAC, complemento da 6.213. Por que medir aqui: o Supabase não relaciona consulta e egress; o `pg_stat_statements` conta linhas, não bytes, e não vê os arquivos; o relatório por rota da Vercel é pago (Observability Plus) e os logs do Hobby duram 1 hora. **Sem dado pessoal:** nem usuário, nem militar, nem parâmetro; só a rota e os números.

## Global Constraints

- Migração **0110** (`0110_trafego_por_rota.sql`): `trafego_por_rota (dia date, rota text, metodo text, chamadas bigint, consultas bigint, linhas bigint, bytes_lidos bigint, bytes_enviados bigint, primary key (dia, rota, metodo))`, sem gatilho de auditoria (é contador, não dado). O dia é o de Recife.
- A medição nunca derruba nem atrasa o pedido: erro na gravação é engolido (com um `console.warn`), e a gravação vem depois da resposta.
- O próprio medidor não se mede (a rota do medidor e a gravação ficam fora da conta).
- Quem lê: só o administrador.
- Não mexer em `cota-do-servico.ts`, `cotas.ts` e nas contas de cota (6.211), nem nos arquivos da 6.213 (o cache do site, a enquete, as guarnições, a introspecção, as imagens e os arquivos), a não ser `banco.ts` e `app.ts`, que a 6.213 não toca (conferir com a PLANEJAMENTO se tocar).
- Memória apertada: os testes afetados e os guardas; a suíte completa fica com a CI.

## Review Focus

1. Uma rota que lê 3 consultas com resultados conhecidos: a linha do dia soma 1 chamada, 3 consultas, as linhas e os bytes certos; a mesma rota com outro id cai na mesma linha (o padrão, não o caminho).
2. Um arquivo de 1 MB (`bytea`) baixado conta cerca de 1 MB em `bytes_lidos` e em `bytes_enviados`.
3. A gravação falhando (o banco recusa) não muda a resposta do pedido.
4. Nenhuma coluna guarda id, nome ou parâmetro: a rota é o padrão do Hono (`/api/militares/:id`), e o teste confere que um id de teste não aparece em `rota`.
5. Pedidos ao mesmo tempo em rotas diferentes não misturam as contas (o contexto do pedido).

---

### Task 1: A migração e a medição na camada do banco
**Files:** Create: `apps/api/banco/migracoes/0110_trafego_por_rota.sql`, `apps/api/src/banco/medidor.ts` (`tamanhoDoResultado(rows): number`, o contexto do pedido com `AsyncLocalStorage`, `somarAoPedido(linhas, bytes)`); Modify: `apps/api/src/banco/banco.ts` (a `query` dos dois bancos, e a da transação, soma ao contexto); Test: `apps/api/test/medidor.test.ts`, `migracao-0110.test.ts`
- [ ] Testes que falham (o tamanho de cada tipo de campo; Review Focus 5); ver falhar; implementar; ver passar; commit (`6.214: o medidor mede o que cada consulta lê (migração 0110)`).

### Task 2: O middleware e a gravação
**Files:** Modify: `apps/api/src/app.ts` (o middleware: abre o contexto, marca a rota casada e o método, mede os bytes enviados pelo `Content-Length` ou pelo corpo, e grava depois da resposta); Test: `medidor.test.ts`
- [ ] Testes que falham (Review Focus 1 a 4); ver falhar; implementar; ver passar; commit (`6.214: a gravação do tráfego por rota e por dia`).

### Task 3: A leitura para o administrador
**Files:** Create: a rota `GET /administracao/trafego?dias=1|7` (as rotas que mais gastaram, em bytes lidos, com chamadas, consultas, linhas e bytes enviados) e a tela "Tráfego do banco" em Configurações, só para o administrador (uma tabela simples, ordenada por bytes, com o total do dia e o dos 7 dias, em MB com uma casa); `docs/` (a consulta SQL pronta, para o usuário rodar direto no banco); Test: a rota (só o administrador; 403 para os outros) e a tela
- [ ] Testes que falham; ver falhar; implementar no estilo das telas de Configurações; ver passar; commit (`6.214: a tela Tráfego do banco para o administrador`).

### Fim
- [ ] Typecheck, build:vercel, os testes afetados, os guardas e as varreduras (a rota nova nas varreduras de acesso); a suíte completa fica com a CI. DER regenerado.
- [ ] Revisão do Opus medium (foco: nada de dado pessoal; a medição não atrasa nem derruba o pedido); push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.214):**
1. Como administrador, Configurações › Tráfego do banco: depois de usar a Grade e o Efetivo do dia, as rotas aparecem com chamadas e MB do dia.
2. Sem nível de administrador: a tela não aparece e a rota recusa.
3. O usuário compara, depois da 6.213, o "antes" (o ranking do `pg_stat_statements` de 24 h) com o "depois" do medidor.
