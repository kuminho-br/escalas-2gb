# 9.4.1: "do" quando a unidade é um GB e os acertos da revisão da 9.4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Sonnet (high) executa; Opus (medium) revisa (o modelo explícito em cada chamada). Task 2 mexe em tela: ativar a skill frontend-design.

**Goal:** A linha do cargo do documento para o SEI diz "do" quando a unidade é um grupamento, e os seis Menores da revisão da 9.4 saem.

**Architecture:** Só API, contratos e site; sem migração. Parte da 9.4 (PR #935) já mesclada: começar da main com ela.

**Tech Stack:** Hono + Postgres (API), React + Vitest (site), zod (contratos).

**Spec:** este plano; o plano da 9.4 (`2026-12-31-fase9-4-acertos.md`) para o que já existe.

## Decisões

Do usuário (31/12/2026):

- **D1 (revista em 31/12)** O "do" pelo tipo da unidade esbarrou na regra da árvore genérica (6.25: nenhum tipo fixo no código; o teste `nada-preso-ao-tipo` falhou). Nova decisão do usuário: a linha fica só "Comandante da <siglas>", como na 9.4, também na permuta do GB ou da divisão. É débito técnico aceito até o cargo do responsável de cada unidade, que vem com o QOD (na divisão, então, "Chefe da Divisão Operacional", com o nome completo e só ela). As Tasks e o Review Focus 1 que falam do "do" ficam sem efeito; o `cargoSei` volta a receber só as siglas.
- **P7** Nas 24 h com uma permuta autorizada e a outra aguardando, a janela diz "Antes de autorizadas as duas, o documento sai sem o nome e o cargo de quem autoriza: complete no SEI." (Menor da revisão da 9.4.1).

Pequenas, minhas (PLANEJAMENTO), dos Menores da revisão da 9.4:

- **P1 (a)** Permuta autorizada e documento sem quem assina (quem autorizou não tem militar ligado à conta): a janela diz "O documento sai sem o nome e o cargo de quem autoriza: complete no SEI." O "Antes de autorizada, …" fica só para a permuta que ainda não foi autorizada. A rota do documento ganha `autorizada: boolean` (todas as permutas do documento autorizadas).
- **P2 (b)** Na janela da Árvore, o rodapé que gruda embaixo ganha folga (`pb-1`) para o contorno de foco de "Cancelar" e "Mover" aparecer inteiro.
- **P3 (c)** O Extinguir diz "de baixo": "Antes de extinguir, mova a unidade de baixo.", "mova as 2 unidades de baixo e os 3 militares lotados.". Vale nos três lugares que usam a frase (a janela, a recusa da API e o aviso da planilha).
- **P4 (d)** A recusa da troca entre meses diz o mês cuja chave foi lida: "A troca entre meses está desligada nesta unidade em fevereiro de 2027." A rota do outro mês continua devolvendo 400 para essa recusa.
- **P5 (e)** Teste do número SEI com os mesmos dois militares em turnos **não** seguidos: o número não passa.
- **P6 (f)** Os dois blocos de comentário seguidos antes de `DocumentoParaOSei` (`pacotes/contratos/src/permutas.ts`) viram um.

## Global Constraints

- Nenhum dado pessoal real em teste; o formulário de referência do SEI (dados reais) não entra em nada.
- Sem migração; se parecer preciso, parar e avisar a PLANEJAMENTO.
- Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel` (ou por arquivo, listando) e as varreduras guarda-de-estilo, tema-escuro, so-consulta, levantamento-heranca e textos-adm.
- Não commitar `.claude/` nem as cópias "(1)" do OneDrive.

## Review Focus

1. A permuta do próprio GB (entre seções) sai "Comandante do 2º GB"; a de uma seção sai "Comandante da 1ª SB / 2º GB"; uma unidade de outro tipo com "º" na sigla não vira "do" por causa do texto.
2. A janela com a permuta autorizada e sem quem assina não diz "Antes de autorizada".
3. A frase do Extinguir é a mesma na janela, na recusa 409 da API e no aviso da planilha.
4. A rota do outro mês ainda reconhece a recusa dos meses (400) com o mês no texto.

---

### Task 1: O artigo da linha do cargo e o `autorizada` (D1, P1, P5, P6)

**Files:**
- Modify: `apps/api/src/permutas/texto-do-sei.ts` (`cargoSei`)
- Modify: `apps/api/src/permutas/documento-sei.ts` (a cadeia lê o tipo; `autorizada`)
- Modify: `pacotes/contratos/src/permutas.ts` (`DocumentoParaOSei.autorizada`; os comentários juntos)
- Modify: `apps/web/src/componentes/permutas/DocumentoParaOSei.tsx`
- Test: `apps/api/test/texto-do-sei.test.ts`, `apps/api/test/permutas-documento-sei.test.ts`, `apps/web/src/__testes__/documento-para-o-sei.test.tsx`

**Interfaces:**
- Produces: `cargoSei(unidades: { sigla: string; grupamento: boolean }[]): string`; `DocumentoParaOSei = { …; assinado: boolean; autorizada: boolean }`.

- [ ] **Step 1: Testes que falham:** `cargoSei([{sigla:'2º GB', grupamento:true}])` → `'Comandante do 2º GB'`; `cargoSei([{sigla:'1ª SB', grupamento:false}, {sigla:'2º GB', grupamento:true}])` → `'Comandante da 1ª SB / 2º GB'`; `cargoSei([{sigla:'3º Pel', grupamento:false}])` → `'Comandante da 3º Pel'`; `cargoSei([])` → `'Comandante'`. Na API: a permuta entre seções autorizada (do 2º GB) traz "Comandante do 2º GB" no HTML e no texto; `autorizada` é `true` nas autorizadas e `false` na aguardando. No site: `assinado:false, autorizada:true` mostra "O documento sai sem o nome e o cargo de quem autoriza: complete no SEI." e não mostra "Antes de autorizada"; `assinado:false, autorizada:false` mostra o "Antes de autorizada, …" como hoje. P5: o par com os mesmos dois militares em turnos não seguidos, um com número → o outro continua sem.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar:** a consulta da cadeia em `documento-sei.ts` traz `a.tipo = 'grupamento' as grupamento`; `unidadesDoCabecalho` continua escolhendo as siglas, e o `grupamento` acompanha cada uma; o artigo é o da primeira. Comentário no `cargoSei`: o artigo do tipo é acoplamento aceito (decisões, 31/12). `autorizada` na resposta; a janela escolhe a frase. Juntar os comentários (P6).
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** `9.4.1: "do" quando a unidade é um grupamento e a frase da permuta autorizada sem quem assina`.

### Task 2: A Árvore: o foco dos botões e o "de baixo" (P2, P3)

**Files:**
- Modify: `apps/web/src/componentes/configuracoes/AcoesDaEstrutura.tsx` (a `Janela`)
- Modify: `pacotes/contratos/src/estrutura.ts` (`oQueMoverAntesDeExtinguir`)
- Test: `pacotes/contratos/test/estrutura-extinguir.test.ts` e os três testes que já esperam a frase (`estrutura`, `estrutura-carga`, `estrutura-planilha`)

- [ ] **Step 1: Testes que falham:** `{1,0}` → `Antes de extinguir, mova a unidade de baixo.`; `{2,3}` → `Antes de extinguir, mova as 2 unidades de baixo e os 3 militares lotados.`; `{0,1}` → `Antes de extinguir, mova o militar lotado.` (sem mudança). A janela: o rodapé tem `pb-1`.
- [ ] **Step 2: Rodar e ver falhar; implementar; rodar e ver passar.** Foto do Mover a 1366 × 768 com o foco no "Mover" (contorno inteiro).
- [ ] **Step 3: Commit** `9.4.1: o Extinguir diz "de baixo" e o contorno de foco dos botões da Árvore aparece inteiro`.

### Task 3: A recusa da troca entre meses diz o mês (P4)

**Files:**
- Modify: `apps/api/src/permutas/permutas.ts` (`MSG_MESES_DESLIGADA` vira uma função do mês, ou uma Recusa própria)
- Modify: `apps/api/src/permutas/rotas.ts` (a rota do outro mês reconhece a recusa sem comparar o texto inteiro)
- Test: `apps/api/test/permutas-outro-mes.test.ts`

- [ ] **Step 1: Teste que falha:** chave ligada só em janeiro, serviço que sai em 05/02, dia 10/03 → 400 com `A troca entre meses está desligada nesta unidade em fevereiro de 2027.`; os testes que esperam a frase antiga passam a esperar o mês.
- [ ] **Step 2: Implementar** `msgMesesDesligada(mes: string): string` (o mês por extenso, minúsculo, com o ano) e a rota reconhecendo a recusa pela classe ou pelo começo da frase; rodar e ver passar, com `permutas-chaves`, `permutas-acertos-6-325` e o `permutas-outro-mes` do site.
- [ ] **Step 3: Commit** `9.4.1: a recusa da troca entre meses diz o mês`.

### Task 4: Verificação e resumo

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` (ou por arquivo, listando) e as varreduras.
- [ ] Revisão do Opus (medium) do branch, com o Review Focus.
- [ ] Resumo à PLANEJAMENTO (branch, HEAD, commits, testes, achados), sem PR e sem aviso à VALIDAÇÃO.
