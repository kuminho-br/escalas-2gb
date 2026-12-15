# 6.217 — Acabamentos das Ocorrências, do mapa e da inicial clara — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os menores adiados de 15/12 que não dependem de decisão do usuário. Eles vêm das revisões da 6.210.3 (o mapa), da 6.210.5 (a fila sem sinal), da 6.212 (a inicial clara e o "Assumir o despacho") e da 6.213 (o Laboratório fechado).

**Architecture:** São ajustes pequenos nos componentes de cada entrega, cada um com o seu teste. Não há modelo novo nem migração.

**Tech Stack:** React + TanStack Query, Hono, Vitest.

**Spec:** as partes 6 ("Menores adiados") dos resumos de 15/12. A 6.210.3 e a 6.210.5 vieram da DESENVOLVIMENTO; a 6.212 e a 6.213, da DESENVOLVIMENTO 2. Os textos estão aqui.

## Global Constraints

- **Sem migração.** Também sem mudar contrato, a não ser onde a task diz.
- **Não tocar nos arquivos da 6.216 nem nos da 6.215.** Ambas estão com a DESENVOLVIMENTO 2:
  - da 6.216: `apps/web/src/api/ocorrencias.ts` (só `consultaServico`), `apps/web/src/api/ocorrencias-consultas.ts`, a rota GET `/ocorrencias/servico` e `servicoDoDia` em `apps/api/src/ocorrencias/rotas.ts`, e `apps/api/src/ocorrencias/consultas.ts`;
  - da 6.215: `grade/`, `escala/`, `efetivo/` e `permutas/` da API.
- **Os textos novos são exatamente os escritos aqui.**
- **Chave do Google:** nada no repositório. Os testes usam o apoio falso de hoje (`__testes__/apoio-google.ts`).

## Review Focus

1. **Duas abas da mesma pessoa com a fila:** o que uma aba guardou não some quando a outra grava.
2. **O acionamento recusado na chegada:** os itens que dependem dele não são enviados um a um para receber "Ocorrência não encontrada.". Vão juntos para "Não entraram", com a frase da Task 2.
3. **O aviso de coordenadas fora de Pernambuco não bloqueia o salvar.** Só a coordenada inválida bloqueia, como hoje. Fernando de Noronha (por volta de -3,85; -32,4) não gera o aviso.
4. **"Usar o centro do mapa":** com o teclado, chega-se ao botão, e ele preenche as coordenadas como o clique no mapa.
5. **O "Assumir o despacho" que falha:** a janela fica aberta com a frase do erro dentro dela, e o toque duplo não grava duas vezes.

---

### Task 1: O mapa e o endereço (os menores da 6.210.3)

**Files:**
- Modify: `apps/web/src/componentes/ocorrencias/MapaDeOcorrencias.tsx`, `MarcarNoMapa.tsx`, `CampoDoEndereco.tsx`, `apps/web/src/lib/coordenadas.ts` e `NovaOcorrencia.tsx` (só o campo das coordenadas)
- Test: `ocorrencias-mapa.test.tsx`, `ocorrencias-formularios.test.tsx`, `coordenadas.test.tsx`

**Interfaces:**
- Produces: `foraDePernambuco(lat: number, lng: number): boolean` em `lib/coordenadas.ts`. É verdadeiro fora da caixa lat ∈ [-10, -3] e lng ∈ [-42, -32]: o continente e Noronha.

O que muda:
1. **A anulada no Mapa:** o ponto em cinza, como na lista, e não com a cor de finalizada.
2. **As sugestões do endereço:** fecham com Esc e ao sair do campo (Tab, ou toque fora). Ao fechar com Esc, o foco fica no campo.
3. **"Usar o centro do mapa":** um botão no "Marcar no mapa" que põe o ponto no centro do mapa e preenche as coordenadas. É o caminho pelo teclado.
4. **`gestureHandling: 'cooperative'`** no mapa do formulário (`MarcarNoMapa`). A tela do Mapa continua `'greedy'`.
5. **O pino:** o desenho continua com 26 px, mas a área de toque passa a 44 × 44 px.
6. **O aviso fora de Pernambuco**, sem bloquear: "Essas coordenadas ficam fora de Pernambuco. Confira se a latitude e a longitude não estão trocadas." Com `aria-live="polite"`.
7. **O erro das coordenadas:** ligado ao campo por `aria-describedby`, com `aria-invalid` quando há erro.
8. **"Tentar de novo" no formulário:** com o Google já carregado e o `importLibrary` falhando, refaz o `importLibrary` e cria o mapa de novo. A caixa nunca fica vazia.

- [ ] **Step 1: Escreva os testes, que falham.** Um por item. No item 6, três casos:
  - "-34.9, -8.05" (trocadas) mostra o aviso e salva;
  - "-8.28, -35.97" (Caruaru) não mostra;
  - "-3.85, -32.42" (Noronha) não mostra.
- [ ] **Step 2:** Rode `pnpm --filter web exec vitest run src/__testes__/ocorrencias-mapa.test.tsx src/__testes__/coordenadas.test.tsx src/__testes__/ocorrencias-formularios.test.tsx`. Esperado: FAIL nos testes novos.
- [ ] **Step 3:** Implemente com a skill frontend-design.
- [ ] **Step 4:** Rode os mesmos testes, `google-maps` e as guardas de estilo. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.217: o mapa e o endereço (anulada em cinza, Esc nas sugestões, centro do mapa, toque de 44 px, aviso fora de PE)`.

### Task 2: A fila sem sinal (os menores da 6.210.5)

**Files:**
- Modify: `apps/web/src/api/fila-sem-sinal.tsx`, `apps/web/src/lib/fila-sem-sinal.ts`, `apps/web/src/componentes/ocorrencias/SemSinal.tsx`, `TrilhoDosHorarios.tsx` e `apps/web/src/componentes/AlteracoesPendentes.tsx` (a frase do "Sair")
- Test: `ocorrencias-sem-sinal.test.tsx` e `fila-sem-sinal.test.tsx`

O que muda:
1. **Duas abas:** antes de gravar, a fila relê o `localStorage` e junta pela `chave`. O evento `storage` atualiza a outra aba. Um item enviado numa aba sai da lista nas duas.
2. **O acionamento recusado:** os itens seguintes da mesma ocorrência (pelo `ocorrenciaId`, ou pelo `empenhoId` dos empenhos criados nela) vão para "Não entraram" sem envio, com a frase: "Não entrou porque a ocorrência não foi registrada."
3. **O aviso do formulário:** quando o item ficou na fila só por esperar os anteriores, com sinal, o aviso diz "Na fila: segue logo depois dos registros anteriores." O "Guardado neste aparelho. Segue quando o sinal voltar." fica só para sem sinal.
4. **O "Sair" com a fila pendente:** a pergunta passa a ser "Há N registros das Ocorrências ainda não enviados neste aparelho. Eles ficam guardados e seguem quando você entrar de novo, com sinal. Sair mesmo assim?". Com 1: "Há 1 registro…". A `registrarPendencia` passa a aceitar a frase de cada pendência, e a da ficha continua a mesma.
5. **O trilho dos horários:** o horário não enviado leva o selo "Não enviado", como a linha do toque.
6. **A marca e a gravação de outro dia** (o M-1 da 6.216, que entra depois da 6.216): corrigir pelo Histórico uma ocorrência de outro dia faz o `guardar` pôr essa ocorrência na lista do serviço guardada. Como a marca do serviço não muda, ela fica até 5 minutos na tela. O `guardar` passa a apagar a `marca` do dado guardado (`{ ...s, marca: undefined, … }`), e a releitura seguinte vem inteira. Um teste mostra isso.

- [ ] **Step 1: Escreva os testes, que falham.** Um por item; o item 1 com duas instâncias do provedor sobre o mesmo `localStorage`.
- [ ] **Step 2:** Rode. Esperado: FAIL.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode `ocorrencias-sem-sinal`, `fila-sem-sinal`, `ocorrencias-chefe`, `ocorrencias-despachante`, `acabamento-sessao` e o teste da Minha ficha (a frase dela não muda). Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.217: a fila sem sinal (duas abas, o acionamento recusado, o aviso da fila, o Sair, o trilho)`.

### Task 3: A inicial clara e o "Assumir o despacho" (os menores da 6.212)

**Files:**
- Modify: o CSS da inicial clara (`.foto-do-painel` e o seletor do texto do painel), o "Assumir o despacho" em `componentes/ocorrencias/` e a faixa do Histórico (`TabelaEHistorico.tsx`)
- Test: `tela-inicial-clara.test.tsx`, `ocorrencias-despachante.test.tsx`, `ocorrencias-consultas.test.tsx`

O que muda:
1. **Abaixo de 1024 px,** `.foto-do-painel` leva o mesmo véu da foto da faixa (o mesmo `@media`).
2. **O seletor do texto do painel** passa a `:where(...)`, com especificidade baixa: um botão de fundo cheio vence.
3. **"Assumir o despacho":**
   - a trava por ref, o `useTrava` da 6.212;
   - o erro dentro da janela, que fica aberta, como nas outras janelas do sistema;
   - o foco abre em "Cancelar".
4. **A faixa do Histórico:** "Quem despacha e a guarnição empenhada corrigem a finalizada até as 08h seguintes à finalização; depois, só quem tem nível de acesso ou a competência Ocorrências." (RN-156)

- [ ] **Step 1: Escreva os testes, que falham.** Um por item. O item 1 confere a regra CSS pelo texto do arquivo, como os testes de tema de hoje.
- [ ] **Step 2:** Rode. Esperado: FAIL.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode os testes acima, `tema-escuro` e `guarda-de-estilo`. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.217: a inicial clara no celular e o Assumir o despacho (trava, erro na janela, foco em Cancelar)`.

### Task 4: O Laboratório fechado por inteiro (os menores da 6.213)

**Files:**
- Modify: `apps/api/src/laboratorio/rotas-lab.ts` e as rotas `/api/laboratorio/*` (`perfil`, `recomecar`, `eu`)
- Test: `laboratorio-fechado.test.ts` (API) e `laboratorio-fechado.test.tsx` (site)

O que muda:
1. **`/api/lab/*` com o Laboratório fechado:** responde 404 "O Laboratório está fechado." antes da checagem de migração. Nunca 503.
2. **`/api/laboratorio/eu` fechado:** devolve `null`.
3. **`PUT /api/laboratorio/perfil` e `POST /api/laboratorio/recomecar`:** 404 com a mesma frase.
4. **A aba antiga, que ainda estava em modo Laboratório:** sai do modo sem mostrar erro.

- [ ] **Step 1: Escreva os testes, que falham.** Um por item; o 503 com o espelho atrasado vira 404.
- [ ] **Step 2:** Rode. Esperado: FAIL.
- [ ] **Step 3:** Implemente. Os testes que rodam o Laboratório aberto por injeção continuam passando.
- [ ] **Step 4:** Rode `laboratorio-fechado` (api e web), `laboratorio-isolamento` e `laboratorio.test.tsx`. Esperado: PASS.
- [ ] **Step 5:** Faça o commit: `6.217: o Laboratório fechado por inteiro (404 antes da manutenção, perfil e recomeçar)`.

## Roteiro para a VALIDAÇÃO

1. Ocorrências › Mapa (com a chave):
   - a anulada aparece em cinza;
   - no formulário, "Marcar no mapa" › "Usar o centro do mapa" preenche as coordenadas.
2. Sem a chave, cole "-34.9, -8.05" nas coordenadas:
   - aparece o aviso de fora de Pernambuco, e salva;
   - "-8.28, -35.97" não mostra o aviso.
3. Com duas abas abertas e sem sinal, registre um toque em cada uma: as duas listas mostram os dois.
4. Com um registro sem enviar, toque em "Sair": aparece a frase das Ocorrências, e não a da ficha.
5. No celular, tema Claro: o painel de avisos da inicial com o véu igual ao da faixa.
6. "Assumir o despacho":
   - a janela abre com o foco em "Cancelar";
   - se falhar (sem sinal), o erro aparece dentro da janela.
