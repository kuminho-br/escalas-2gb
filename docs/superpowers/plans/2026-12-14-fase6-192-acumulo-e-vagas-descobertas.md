# 6.192 Funções padrão: o acúmulo e as vagas descobertas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for the screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na janela "Funções padrão" da escala do mês (6.182), o militar ganha funções acumuladas (o "+" no fim da linha), que a pré-escala aplica; e cada equipe mostra no alto as vagas sem ninguém, com quem pode cobri-las (item 200, partes 1 e 2; a reserva, parte 3, é a 6.193).

**Architecture:** Uma tabela nova de acúmulos do padrão (migração 0105), ligada à linha do `funcao_padrao`. O contrato do padrão ganha `acumulos`. A pré-escala põe primeiro todas as funções principais e depois os acúmulos (em `alocacao_acumulo`, a tabela da 0015), com as mesmas conferências da principal. As vagas descobertas são uma conta pura no site, sobre a equipe e as guarnições que a janela já recebe, e mudam enquanto se edita.

**Tech Stack:** Hono, Postgres (PGlite nos testes), zod, React, Vitest.

**Spec:** item 200 do pool da VALIDAÇÃO, modelado com o usuário em 14/12; (U) é decisão do usuário e (P) é proposta da VALIDAÇÃO aceita junto. Sem mockup, por decisão do usuário de 14/12: planejar direto, no estilo da janela de hoje. Código: `apps/web/src/componentes/escala-do-mes/FuncoesPadrao.tsx`, `apps/api/src/escala/funcoes-padrao.ts`, `apps/api/src/escala/pre-escala.ts`, `pacotes/contratos/src/funcoes-padrao.ts`; migrações 0098, 0101 e 0015; RN-104, RN-139 e RN-144.

## Global Constraints

- Migração **0105** (`0105_funcao_padrao_acumulo.sql`). A 6.193 (a reserva) vem depois, com a 0106, e mexe nos mesmos arquivos: não começa antes desta mesclar.
- (P) A automação passa a acumular, **só** o que foi configurado na janela: a RN-104 muda ("a automação nunca acumula" vira "a pré-escala acumula só os acúmulos das funções padrão").
- Até **3** acúmulos por militar (decisão leve da PLANEJAMENTO: mais que isso não é guarnição real).
- Textos: o botão `"+"` com nome acessível `"Acumular outra função para {posto} {nome}"`; o `"×"` com `"Tirar o acúmulo {Função}, {Guarnição}"`; o quadro `"Faltam: {Função} ({Guarnição}), {Função} ({Guarnição})"` (a guarnição entre parênteses só quando a função existe em mais de uma guarnição da equipe, como "Despachante" no exemplo do usuário); sem vagas faltando, `"Todas as vagas do mínimo têm alguém."`; a lista de quem pode cobrir com o título `"Podem cobrir {Função}, {Guarnição}"` e, vazia, `"Ninguém da equipe pode cobrir esta vaga."`.
- Nomes fictícios nos testes. Memória apertada: os testes afetados durante as tarefas; a suíte completa fica com a CI.

## Review Focus

1. A vaga acumulada de A é a principal de B no mesmo turno: B fica na principal, e A fica só na principal dele, com o aviso na prévia ("vaga ocupada").
2. O acúmulo que pede CNH D para quem só tem B: não entra, e a prévia avisa como na principal.
3. Gerar a pré-escala de novo: acrescenta o acúmulo que faltar só nas alocações que ela mesma fez (origem `pre_escala`); nunca duplica nem mexe no acúmulo posto à mão.
4. O afastado num dia: nem a principal nem a acumulada no dia; as duas vagas ficam vazias (e entram nas "vagas descobertas" da prévia, se houver aviso delas).
5. O quadro "Faltam" muda na hora quando se escolhe uma função principal ou acumulada, antes de salvar; conta só até o mínimo de cada função.

---

### Task 1: A tabela, o contrato e a gravação dos acúmulos

**Files:**
- Create: `apps/api/banco/migracoes/0105_funcao_padrao_acumulo.sql`
- Modify: `pacotes/contratos/src/funcoes-padrao.ts`
- Modify: `apps/api/src/escala/funcoes-padrao.ts` (`linhasDoMes`, `padroesDoMesComContexto`, `gravarPadroes`, a cópia do mês anterior)
- Test: `apps/api/test/funcoes-padrao.test.ts`, `apps/api/test/migracao-0105.test.ts`

**Interfaces:**
- Tabela `funcao_padrao_acumulo (id uuid unique default gen_random_uuid(), escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, ordem smallint not null)`, com `foreign key (escala_id, unidade_id, mes, militar_id) references funcao_padrao on delete cascade`, `unique (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id)`, o gatilho `auditoria_registro` e as cascatas de guarnição e função como as do `funcao_padrao`.
- `PadraoDoMilitar` ganha `acumulos: { guarnicaoId: string; funcaoId: string }[]` (lista vazia quando não há).
- `NovosPadroes.padroes[i]` ganha `acumulos: z.array(z.object({ guarnicaoId: Id, funcaoId: Id })).max(3).default([])`; recusa (400, campos) o acúmulo igual à principal ou repetido, e o de guarnição/função fora do Pronto com as frases de hoje (`MSG_GUARNICAO_FORA`, `MSG_FUNCAO_FORA`).
- `gravarPadroes` regrava os acúmulos junto, na mesma transação e na mesma trava; a cópia do mês anterior copia os acúmulos (P).

- [ ] **Step 1: Testes que falham:** gravar e ler um padrão com dois acúmulos, na ordem; recusar o acúmulo igual à principal e o repetido; o quarto acúmulo → 400; tirar a principal apaga os acúmulos (cascata); o mês seguinte vem "Copiado de" com os acúmulos.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.192: os acúmulos das funções padrão (migração 0105)`).

### Task 2: A pré-escala acumula o que foi configurado

**Files:**
- Modify: `apps/api/src/escala/pre-escala.ts` (perto de `conferir`, linhas 454 e seguintes, e do laço das equipes, 499–535)
- Modify: `docs/negocio/regras/` (RN-104 e RN-144)
- Test: o teste da pré-escala com funções padrão

**Interfaces:**
- Ordem: em cada dia e turno, primeiro **todas** as funções principais (como hoje), depois os acúmulos, militar por militar na ordem de antiguidade, cada acúmulo na ordem gravada.
- Cada acúmulo passa pelas mesmas conferências da principal (`conferir`: a guarnição cobre o turno, a guarnição ativa no dia, a vaga livre contando as principais e os acúmulos já postos, a CNH); se não passa, o militar fica só na principal e a prévia avisa com os mesmos motivos e frases (`MotivoDoPadrao`), dizendo que é o acúmulo.
- O acúmulo grava uma linha em `alocacao_acumulo` para a alocação principal do militar no turno.
- O adjunto de dia continua pela antiguidade (RN-139); a vaga do adjunto não recebe acúmulo de ninguém.
- Gerar de novo: acrescenta o acúmulo que falta só em alocação de origem `pre_escala` (P); nunca apaga acúmulo.
- A prévia ganha a contagem `acumulos` (quantos acúmulos entraram) ao lado de `naFuncaoPadrao`, com a frase no quadro da prévia: `"{n} acúmulos das funções padrão"` (singular "1 acúmulo das funções padrão").

- [ ] **Step 1: Testes que falham:** o acúmulo entra (uma linha em `alocacao_acumulo`); Review Focus 1, 2, 3 e 4; a vaga do adjunto sem acúmulo; a contagem na prévia.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar e atualizar a RN-104 e a RN-144; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.192: a pré-escala acumula as funções configuradas`).

### Task 3: A janela: o "+", o "×" e o quadro das vagas descobertas

**Files:**
- Modify: `apps/web/src/componentes/escala-do-mes/FuncoesPadrao.tsx`
- Create: `apps/web/src/lib/vagas-descobertas.ts`
- Test: o teste da janela Funções padrão e um novo `apps/web/src/__testes__/vagas-descobertas.test.ts`

**Interfaces:**
- Na linha do militar, depois das listas da principal: o `"+"`, desligado até a guarnição e a função principais estarem escolhidas (P); cada `"+"` acrescenta, embaixo da linha, mais um par de listas (guarnição e função) com o `"×"` no fim; no máximo 3.
- `vagasDescobertas(equipe, guarnicoes, linhas): { guarnicaoId: string; funcaoId: string; rotulo: string; podem: string[] }[]` (pura): para cada função de cada guarnição do Pronto, o mínimo menos quantos da equipe estão nela como principal ou acumulada nas linhas atuais (ainda não salvas); `podem` são os militares da equipe que cumprem os requisitos da vaga (a CNH pela mesma regra da pré-escala; o afastado no mês inteiro não entra), em ordem de antiguidade (P).
- No alto de cada equipe, o quadro "Faltam: …"; cada vaga é um botão que abre, colado nele, a lista "Podem cobrir …" (só leitura; escolher alguém não grava nada).
- No celular, as listas do acúmulo vão numa linha própria embaixo da principal, como hoje a principal no celular.

- [ ] **Step 1: Testes que falham:** `vagasDescobertas` conta até o mínimo, desconta principal e acumulada, e lista quem pode pela CNH; o "+" desligado sem a principal; acrescentar e tirar acúmulos; salvar manda os `acumulos`; o quadro muda antes de salvar (Review Focus 5); o botão de uma vaga abre "Podem cobrir …".
- [ ] **Step 2:** ver falhar; **Step 3:** implementar, com a skill de design front-end, no estilo da janela de hoje; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.192: o acúmulo e as vagas descobertas na janela Funções padrão`).

### Fim

- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI. DER regenerado.
- [ ] Fotografar a janela no computador e no celular, com dados fictícios.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.192):**
1. Funções padrão: escolha a principal de um militar; o "+" liga; acrescente uma função acumulada; salve e reabra: ela ficou. O "×" tira.
2. No alto de cada equipe, "Faltam: …" com as vagas do mínimo sem ninguém; escolher uma função num militar tira a vaga do quadro na hora; tocar numa vaga mostra quem pode cobri-la.
3. Gere a pré-escala: o militar fica na principal e acumula a outra função; a prévia conta os acúmulos.
4. Se a vaga acumulada já tem alguém como principal, ou o militar não tem a CNH dela, ele fica só na principal, com o aviso na prévia.
5. O mês seguinte vem copiado com os acúmulos.
