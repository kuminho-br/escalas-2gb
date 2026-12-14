# 6.186.1 Voluntariado sem coleta: as telas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for every screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As telas do voluntariado sem coleta (item 197): o calendário com a janela de edição, os serviços que ocupam e travam, o "Ver o voluntariado de", as Correções, o lembrete da tela inicial e a saída do quadro da coleta; depois, a limpeza do que a coleta deixou na API e no banco.

**Architecture:** O site passa a usar só a API nova da 6.186 (`PATCH` por dia, `servicos`, `editavel`, `podeEditar`, a busca, `lembreteVoluntariado`). O mesmo calendário serve o Meu voluntariado e a tela Voluntariado da Confecção. No fim, as rotas e os campos da coleta saem da API e a migração 0103 apaga a tabela `voluntariado_coleta`.

**Tech Stack:** React, TanStack Router e Query, Tailwind, Vitest + Testing Library; Hono e Postgres na limpeza.

**Spec:** o mockup da DESIGN, **quase gabarito** (fidelidade máxima; cada desvio listado no resumo): `docs/telas/refatoracao/voluntariado/index.html`, `voluntariado.css` e `voluntariado.js` (na main desde o #663). Publicado no Manual (artefato GNMQKUXn463nYqDLErXE6X, em `voluntariado/index.html`). Os textos exatos estão no mockup e na mensagem da DESIGN copiada na seção "Textos" abaixo. O plano da API: `2026-12-13-fase6-186-voluntariado-sem-coleta-api.md`.

## Global Constraints

- **Base:** o commit do contrato da 6.186 (Task 1 dela) para começar; o rebase na `main` depois que a 6.186 **e** a 6.183 estiverem mescladas (o bloco "Meu voluntariado" da tela inicial é da 6.183). Migração **0103** (`0103_fim_da_coleta.sql`).
- Ativar a skill frontend-design em toda tarefa de tela; seguir o mockup ao pixel onde ele decide (cores, tamanhos, textos); listar os desvios.
- Cores: o vinho e o âmbar são os tokens que o site já tem (procurar em `apps/web/src/index.css` e no Tailwind); a cor de cada serviço vem do cadastro (nunca redesenhar a cor do serviço).
- Os textos vão iguais aos do mockup. Nomes fictícios nos testes.
- Os quatro pontos ainda abertos para o usuário seguem a recomendação da DESIGN e ficam isolados (uma constante ou um ramo cada), para mudar numa linha: o lembrete do dia 1º ao 10 (API); a frase da marca travada para o próprio; as Correções sem o que o próprio militar muda (API); a confirmação sempre que alguém salva o voluntariado de outro.

## Textos

- Frase do alto: `"Marque os dias e horários em que você aceita tirar serviço extra. Dá para mudar de hoje, {13/12}, até {31 de janeiro}. Dia que passou não muda."`; mês passado: `"{Novembro} já passou: fica só para ver."`; mês depois do seguinte: `"{Fevereiro} ainda não dá para marcar. Abre em 1º de {janeiro}."` (as duas últimas vêm prontas no `motivo` da API).
- No voluntariado de outro: `"Você está no voluntariado de {Sd FONSECA}. …"` (o resto da frase do alto igual) e, embaixo do nome, o `motivoDaEdicao` da API.
- Legenda: "Marcado", "Ocupado por um serviço", "Marcado e travado pelo serviço".
- Recado ao clicar (faixa âmbar embaixo da legenda, o bloco treme de leve; sem tremer com `prefers-reduced-motion`): no cadeado, de outro: `"Escalado em {PJES 16h–00h}: tire o serviço antes."`; no cadeado, o próprio: `"Você está escalado em {PJES 16h–00h}: a marca fica enquanto o serviço existir."`; no cinza: `"Você já está escalado: {Pronto 08h–08h}. Este horário não se marca."` (de outro: `"Ele já está escalado: …"`).
- Leitor de tela do bloco: `"Dia 16, 08h às 16h: ocupado, Pronto 08h–08h"`; `"…: marcado e travado, PJES 16h–00h"`.
- Barra de salvar: "Salvar" desligado sem mudança; `"Alterações não salvas: {3} dias"`; depois de salvar, `"Voluntariado de {dezembro} salvo: {3} dias mudados."`.
- Confirmação ao salvar o de outro (sempre): título `"Alterar o voluntariado de {Sd FONSECA}?"`, texto `"A sua alteração fica no registro, com o seu nome."`, botões "Cancelar" e "Alterar".
- "Ver o voluntariado de": resultado com posto e nome, matrícula e lotação, e à direita "Você pode editar" ou "Só para ver"; escolhido, o campo mostra o nome e um "X" com o nome acessível "Voltar ao meu voluntariado".
- Lembrete na tela inicial: `"Você ainda não marcou nada para {janeiro}"` com o selo âmbar "Lembrete" no canto do alto; fora do lembrete: `"Marque os dias em que pode trabalhar"`.

## Review Focus

1. O bloco que o serviço toca só em parte (Pronto 08h–08h num bloco 00h–08h do dia seguinte, ou um serviço 10h–14h num bloco 08h–16h): o bloco inteiro fica ocupado.
2. Os atalhos e o "Limpar" num mês com dias passados, blocos ocupados e marcas travadas: só os dias que se editam mudam, os ocupados ficam vazios e as travadas ficam.
3. O "Outro horário" que bate com um serviço: recusado na própria janela, antes de salvar.
4. Ver o voluntariado de um militar "Só para ver": nenhuma tecla, atalho, "Limpar" nem "Salvar" na tela (e nenhum `PATCH` sai).
5. Celular (~400 px): um dia por linha, a régua das horas parada no alto, o "Salvar" parado embaixo e os serviços do dia numa segunda linha, sem rolar de lado.

---

### Task 1: O calendário com a janela, os serviços e as travas

**Files:**
- Modify: `apps/web/src/componentes/voluntariado/CalendarioDoVoluntariado.tsx` (e um arquivo novo `apps/web/src/lib/voluntariado.ts` para a conta dos blocos, se o componente crescer)
- Modify: `apps/web/src/componentes/voluntariado/OutroHorario.tsx`, `GuiaComoMarcar.tsx`
- Modify: `apps/web/src/api/` (o cliente do voluntariado: o `PATCH` novo)
- Test: `apps/web/src/__testes__/meu-voluntariado.test.tsx`, um novo `apps/web/src/__testes__/voluntariado-travas.test.tsx`

**Interfaces:**
- `estadoDoBloco(dia, bloco, faixas, servicos): 'livre' | 'marcado' | 'ocupado' | 'travado'` (pura, em `lib/voluntariado.ts`): `travado` se há marca no bloco e um serviço que considera o voluntariado toca o bloco; `ocupado` se algum serviço toca o bloco (mesmo em parte) e não é `travado`; senão, `marcado` ou `livre`.
- `diasMudados(antes, depois): DiaDoVoluntariado[]`: só os dias cujas faixas mudaram; é o corpo do `PATCH`.

- [ ] **Step 1: Testes que falham:** `estadoDoBloco` nos quatro estados e no toque parcial (Review Focus 1); o dia passado sem tecla e sem "Outro horário" (opacidade 0,5); o dia de hoje com o fio vinho e o selo "hoje"; os serviços do dia embaixo da barra ("Pronto 08h–08h", e "Pronto até 08h" no dia seguinte), com o quadradinho na cor do serviço; clicar no cinza mostra o recado e não marca; clicar no cadeado mostra o recado do próprio; o "Outro horário" que bate com um serviço é recusado (Review Focus 3); os atalhos e o "Limpar" (Review Focus 2); a barra de salvar e o `PATCH` só com os dias mudados.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar seguindo o mockup; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.186.1: o calendário com a janela de edição, os serviços e as travas`).

### Task 2: "Ver o voluntariado de" e as Correções

**Files:**
- Modify: `apps/web/src/routes/_app/meu-voluntariado.tsx`
- Create: `apps/web/src/componentes/voluntariado/VerVoluntariadoDe.tsx`
- Modify: `apps/web/src/componentes/voluntariado/RegistroDeCorrecoes.tsx`
- Test: `apps/web/src/__testes__/ver-voluntariado-de.test.tsx` (novo), `meu-voluntariado.test.tsx`

- [ ] **Step 1: Testes que falham:** o campo ao lado do Mês busca (`GET /api/voluntariado/militares?texto=`) e mostra os resultados com "Você pode editar" ou "Só para ver"; escolher troca a frase do alto, mostra o motivo embaixo do nome e carrega `GET /api/militares/:id/voluntariado/:mes`; o "X" volta ao próprio; "Só para ver" sem teclas, atalhos, "Limpar" e "Salvar" (Review Focus 4); salvar o de outro abre a confirmação e só grava em "Alterar"; as Correções embaixo do calendário com a frase e a linha "por {posto} {nome} · {data} às {hora}" (e "ao ser escalado por …" nas `voluntariado_apagado`; sem o nome quando `por` é nulo).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.186.1: ver o voluntariado de outro militar e as Correções`).

### Task 3: A tela Voluntariado da Confecção, as Configurações e o lembrete

**Files:**
- Modify: `apps/web/src/routes/_app/voluntariado.tsx` (a lista "Já lançados" e "Faltam lançar" fica; o lançar abre o mesmo calendário, com o `PATCH`)
- Modify: `apps/web/src/routes/_app/configuracoes-da-escala.tsx` (sai o `ColetaDoVoluntariado`; o resto da seção Voluntariado fica)
- Delete: `apps/web/src/componentes/configuracoes/ColetaDoVoluntariado.tsx`
- Modify: `apps/web/src/lib/modulos.ts:138-146` (o bloco "Meu voluntariado" com `eu.lembreteVoluntariado` e o selo "Lembrete"), `apps/web/src/api/eu.ts`, `apps/web/src/routes/_app/meu-voluntariado.tsx:29` (sem `coletasAbertas`: abre no mês de hoje)
- Test: `voluntariado.test.tsx` (o da Confecção), `mosaico-da-inicial.test.tsx`, os de Configurações da escala

- [ ] **Step 1: Testes que falham:** a Confecção grava pelo `PATCH` e não mostra mais a coleta; as Configurações da escala sem o quadro da coleta; o bloco da tela inicial com o lembrete e o selo quando `lembreteVoluntariado` vem, e com "Marque os dias em que pode trabalhar" quando vem nulo.
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.186.1: a Confecção com o mesmo calendário, sem o quadro da coleta, e o lembrete`).

### Task 4: A limpeza da coleta (API e banco, migração 0103)

**Files:**
- Delete: `apps/api/src/voluntariado/coleta.ts` (os textos que ainda servem vão para `edicao.ts`)
- Modify: `apps/api/src/voluntariado/rotas.ts` (saem o `PUT /unidades/:u/voluntariado/:mes/coleta` e os dois `PUT` do mês inteiro), `leitura.ts` (saem `coletasAbertasDoMilitar` e os `coletaAberta`), `apps/api/src/rotas/eu.ts` (sai `coletasAbertas`)
- Modify: `pacotes/contratos/src/voluntariado.ts` (saem `ColetaDoVoluntariado`, `LancamentoDeVoluntariado` se nada mais usar, e os campos `coletaAberta`)
- Create: `apps/api/banco/migracoes/0103_fim_da_coleta.sql` (`drop table voluntariado_coleta`)
- Test: os testes da API que pedem a coleta saem ou mudam (listar no resumo)

- [ ] **Step 1:** procurar tudo que ainda usa a coleta (`grep -rn "coleta" apps pacotes --include=*.ts --include=*.tsx`); tirar; os testes que só testavam a coleta saem.
- [ ] **Step 2:** a migração 0103 e o teste dela (a tabela não existe depois).
- [ ] **Step 3:** `pnpm test && pnpm typecheck && pnpm build:vercel` (um pacote por vez).
- [ ] **Step 4:** commit (`6.186.1: o fim da coleta na API e no banco (migração 0103)`).

### Fim

- [ ] Fotografar as telas com o site local e dados fictícios (Meu voluntariado no computador e no celular, o de outro militar "Só para ver" e "Você pode editar", a Confecção, a tela inicial com o lembrete) e comparar com o mockup; listar os desvios.
- [ ] Revisão do Opus medium sobre o branch; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.186 e 6.186.1):**
1. No Meu voluntariado de hoje: a frase com "de hoje até o fim do mês seguinte"; dia passado apagado e sem tecla; o dia de hoje marcado; o mês seguinte se edita, o depois dele não ("Abre em 1º de …").
2. Escalado num Pronto (mesmo em rascunho): o bloco fica cinza, com o nome do serviço embaixo; clicar dá o recado. Escalado em PJES com a marca: o cadeado; tirar a marca não deixa.
3. Escalar à mão alguém marcado num serviço que não considera o voluntariado: a marca do horário some, e as Correções dizem "o {serviço} … ocupou o horário e apagou a marca …"; tirar o serviço não devolve a marca.
4. Salvar só um dia: as Correções do militar (quando é outra pessoa que muda) mostram só aquele dia.
5. "Ver o voluntariado de": um militar da sua seção ("Você pode editar"), um que a sua unidade escala por competência e um de fora ("Só para ver", sem botões).
6. Configurações da escala › Voluntariado sem o quadro da coleta; a Confecção lança pelo mesmo calendário.
7. Do dia 1º ao 10, sem nada no mês seguinte: o lembrete no bloco Meu voluntariado da tela inicial.
8. No celular: um dia por linha, o "Salvar" parado embaixo.
