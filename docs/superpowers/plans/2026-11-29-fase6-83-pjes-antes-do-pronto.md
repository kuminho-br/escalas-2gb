# 6.83 PJES antes do Pronto ou do Saldo: plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** a emenda proibida da RN-24 passa a valer pelo tipo do serviço e vira um parâmetro.
- Não pode tirar um PJES e emendar em seguida com um Pronto ou um Saldo; o inverso é permitido.
- O parâmetro "Permitir PJES antes do Pronto ou do Saldo?" vem como "Não".
- Na Grade, o choque entre dias vizinhos aparece num contorno contínuo em volta dos dois serviços.

**Arquitetura:**
- **Motor:** `detectarChoques` ganha a opção `emenda`, com as listas dos serviços "de" e "para". Sem a opção, o motor segue a regra do protótipo (JES → PRONTO pelo nome), para os casos gravados em `casos/` continuarem passando. A API sempre passa a opção, montada pelo tipo do serviço e pelo parâmetro.
- **Grade:** cada linha passa a mandar os pares de dias de cada choque, e a tabela desenha o contorno ligando as células vizinhas.
- **Banco:** sem migração. O parâmetro novo vale pelo padrão do catálogo até alguém mudá-lo, como os parâmetros das permutas.

**Tecnologia:** `pacotes/dominio` (Vitest), API Hono + Postgres (PGlite nos testes), React 19.

**Spec:**
- A linha de 28/11/2026 em `docs/decisoes.md`: "PJES antes do Pronto ou do Saldo (substitui a RN-24)…".
- A RN-24 em `docs/negocio/regras/carga-expediente-choques.md`.
- O mockup do lote, `docs/telas/refatoracao/lote/index.html`, que tem o contorno contínuo.
- A linha 6.83 do roadmap.

## Restrições gerais

- Branch `fase6-83-pjes-antes-do-pronto`. Uma entrega, um PR, sem migração.
- **O parâmetro:**
  - chave `PERMITIR_PJES_ANTES_DO_PRONTO`;
  - grupo "Escala";
  - rótulo "Permitir PJES antes do Pronto ou do Saldo?";
  - tipo `simnao`, padrão `false`;
  - descrição: "Sim deixa o militar tirar um PJES e emendar em seguida com um Pronto ou um Saldo. O contrário (Pronto ou Saldo antes do PJES) é sempre permitido.";
  - entra em `PARAM_SISTEMA_NOVO` e em `CHAVES_SISTEMA`.
- **Os serviços da regra:**
  - "de" são os serviços do tipo `pjes`, com o JES entre eles;
  - "para" são os do tipo `ordinario`, menos o Expediente, que continua reconhecido pelo nome como em `SERVICOS_FIXOS`;
  - com o parâmetro em "Sim", a API passa `emenda: null` e não há emenda proibida.
- **O texto do choque no painel do dia** (`grade/dia.ts:133`) fica como está: "Emenda proibida: {a} termina quando {b} começa".
- **A regra é só do sistema novo:** o teste vai em `pacotes/dominio/test`, e não se grava caso. `pnpm --filter dominio test` continua verde com os casos do protótipo.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.
- Na tela, ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px.

## Foco da revisão

1. **PJES da noite, das 19h às 7h, e Pronto às 7h do dia seguinte:** é emenda proibida, e o contorno liga as duas células.
2. **PJES das 7h às 19h e Pronto às 19h no mesmo dia:** é emenda proibida dentro de uma célula só, com o contorno de hoje.
3. **Pronto antes do PJES:** não é choque.
4. **Choque entre o último dia do mês e o primeiro do seguinte:** o contorno fica aberto na borda da tabela.
5. **Unidade de baixo com o parâmetro herdado:** vale o valor em vigor da unidade da escala no mês do serviço.

---

### Tarefa 1: o motor com a emenda pela lista

**Arquivos:**
- Modificar: `pacotes/dominio/src/choques.ts:76-139`. A opção de `detectarChoques` ganha `emenda?: { de: string[]; para: string[] } | null`.
  - Sem a opção, o motor usa `EMENDA_PROIBIDA` pelo nome, como hoje.
  - Com `null`, não há emenda.
  - Com as listas, compara `normalizar(x.servico)` com elas.
- Modificar: `pacotes/dominio/src/distribuicao-cotas.ts:20`. O texto "JES não pode emendar com Pronto" fica para o protótipo. Se a API usar esse texto, troque-o por "PJES não pode emendar com Pronto ou Saldo".
- Teste: `pacotes/dominio/test/emenda-pelo-tipo.test.ts`

- [ ] **Passo 1: os testes que falham**
  - `it('sem a opção, continua JES → PRONTO pelo nome')`
  - `it('com as listas, um PJES qualquer antes do Saldo é emenda')`
  - `it('Saldo antes do PJES não é emenda')`
  - `it('emenda: null não marca nada')`
- [ ] **Passo 2:** rodar `pnpm --filter dominio test emenda-pelo-tipo`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter dominio test`, inclusive os casos. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.83: o motor recebe a emenda proibida pela lista de serviços`.

### Tarefa 2: o parâmetro e a regra na API

**Arquivos:**
- Modificar: `pacotes/dominio/src/parametros-sistema-novo.ts` e `apps/api/src/cadastros/configuracoes.ts:15` (o parâmetro novo).
- Modificar: o lugar onde a API monta as `regras` de choque (as que já levam `tiramDoExpediente`, usadas em `escala/elegibilidade.ts:208` e `grade/grade.ts:155`). Ele passa a levar `emenda`, montada assim:
  - lê `parametroEmVigor(c, unidadeId, 'PERMITIR_PJES_ANTES_DO_PRONTO', mes)`;
  - lê os serviços da unidade com os tipos.
- Teste: `apps/api/test/emenda-pjes.test.ts`

- [ ] **Passo 1: os testes que falham**
  - `it('escalar Pronto às 7h depois de um PJES que termina às 7h é recusado')`
  - `it('com o parâmetro em Sim, passa')`
  - `it('Saldo depois de um PJES também é recusado; PJES depois de Pronto passa')`
  - `it('o parâmetro aparece em Regras do processo com "Não"')`
- [ ] **Passo 2:** rodar `pnpm --filter api test emenda-pjes`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar o mesmo teste e `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.83: PJES antes do Pronto ou do Saldo vira parâmetro`.

### Tarefa 3: o contorno contínuo na Grade

**Arquivos:**
- Modificar: `pacotes/contratos/src/grade.ts:30`. `LinhaDaGrade` ganha `paresDeChoque: { de: string; ate: string }[]`, os dois dias de cada choque em ordem. `choques: string[]` continua.
- Modificar: `apps/api/src/grade/grade.ts:154-157`. Monta os pares a partir de `x.a.dia` e `x.b.dia`, inclusive o lado que fica fora do mês.
- Modificar: a célula da tabela da Grade (`apps/web/src/componentes/grade/`).
  - Quando o par é de dois dias vizinhos, a célula da esquerda perde a borda direita do contorno e a da direita perde a esquerda. O contorno fica um só, passando por cima da linha da semana.
  - Quando o outro dia está fora do mês, a célula fica com o contorno aberto do lado da borda.
- Teste: `apps/web/src/__testes__/grade-choque-continuo.test.tsx` e o teste da leitura da Grade na API.

- [ ] **Passo 1: os testes que falham**
  - `it('a Grade manda o par de dias do choque')`, na API.
  - `it('choque entre o dia 4 e o 5 liga as duas células')`, no site, conferindo os atributos de ligação.
  - `it('choque no mesmo dia continua com o contorno de uma célula')`.
  - `it('choque com o dia 1 do mês seguinte fica aberto na borda')`.
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador, inclusive na virada da semana.
- [ ] **Passo 5:** commit `6.83: o choque entre dias vizinhos num contorno só`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Atualizar a coluna "Funciona" da RN-24 em `docs/negocio/regras/carga-expediente-choques.md`: passa a dizer "Funciona (parâmetro e tipo do serviço, 6.83)".
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
