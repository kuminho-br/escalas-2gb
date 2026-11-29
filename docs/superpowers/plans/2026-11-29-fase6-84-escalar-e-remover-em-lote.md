# 6.84 Escalar e remover em lote na Grade geral: plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** na Grade geral, o escalante escolhe um serviço e um turno e vai clicando nas células. Cada clique escala ou remove aquele militar naquele dia, na hora.
- A célula de quem não pode fica travada, com o motivo.
- Um histórico mostra o que foi feito no lote, com Desfazer.

**Arquitetura:**
- **Leitura:** uma rota diz, para o serviço e o turno escolhidos no mês, quais células estão livres e por que as outras travam. Ela usa a elegibilidade de hoje (`avaliarFaixa` / `motivoDeFora`) dia a dia, e no lote **todo** motivo trava, inclusive o voluntariado e a cota.
- **Escalar e remover:** usam as rotas que já existem (`POST /escalas/:id/alocacoes` e `DELETE /alocacoes/:id`).
- **Desfazer:** o de uma remoção é o que já existe (`POST /remocoes/:id/desfazer`). O de uma escalada é uma rota nova, que apaga a alocação criada no lote sem deixar a marca de remoção.
- **A faixa:** reusa a `FaixaDaGrade` da 6.85.1.
- Sem migração.

**Tecnologia:** API Hono + Postgres (PGlite nos testes), contratos zod, React 19, Vitest + Testing Library.

**Spec:**
- O mockup aprovado: `docs/telas/refatoracao/lote/index.html`, aprovado pelo usuário em 28/11.
- A linha de 28/11/2026 em `docs/decisoes.md`, "Escalar e remover em lote (Grade geral)…".
- A linha 6.84 do roadmap.
- O mockup é guia, não gabarito.
- Depende da 6.83, que traz a trava do PJES antes do Pronto pela elegibilidade.

## Restrições gerais

- Branch `fase6-84-escalar-e-remover-em-lote`, a partir da main depois da 6.83. Uma entrega e um PR, sem migração.
- **A trava é só do lote.** O painel do dia continua sem bloquear, e o escalante nunca fica impedido de fechar a escala.
- **Textos fixos.** O que vai entre chaves sai dos dados.
  - Botão: "Em lote".
  - Na faixa: "Escalar", "Remover", "Serviço: {nome}", "Turno {letra}, {horário}", "Vaga: sem função", "Vaga: escolher a cada clique", "Qualquer serviço", "Desfazer", "Concluir", "Feitos neste lote: {n}." e "Resta da cota: {m}.".
  - Histórico: título "Feito neste lote", botão "Desfazer tudo".
  - No menu de vagas: "Sem função" e "Os dois".
  - Aviso de "Qualquer serviço": "Com \"Qualquer serviço\", o clique tira o serviço que estiver na célula, seja qual for. Confira antes de clicar.", com os botões "Cancelar" e "Ligar mesmo assim".
  - Ao concluir: "Lote concluído: {n} escalados e {m} removidos.".
- **As células:**
  - livre: encaixe tracejado, com "+" ao passar o mouse;
  - travada: hachurada e apagada, sem clique, com o motivo na dica. No toque, o motivo aparece na faixa;
  - feita neste lote: contorno vinho, que some ao concluir.
  - Sem verde e sem vermelho.
- **A faixa:**
  - fica entre a legenda e a tabela, com o texto de cada campo dentro da própria caixa, sem rótulo em cima;
  - o lote, a faixa da permuta e o modo Permutas desligam um ao outro;
  - a marca da permuta continua à vista.
- **Testes:** nada de dado pessoal real. Use nomes fictícios e matrículas `100xxx-x`.
- **Tela:** ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px. No celular, a faixa empilha e o histórico fica por cima da Grade.
- **Antes de entregar:** `pnpm test && pnpm typecheck && pnpm build:vercel`.
- **Modelos:** execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **A cota acaba no meio do lote.** Depois do clique que esgota a cota, as células livres desse serviço passam a travar com a frase da cota, sem recarregar a página. Se outra pessoa usar a cota ao mesmo tempo, o clique é recusado com a frase do servidor, e a célula trava.
2. **Desfazer depois de alguém mexer.** Se a alocação escalada no lote mudou de vaga, ganhou acúmulo ou sumiu, o Desfazer dela é recusado com `NAO_DA_PARA_DESFAZER`. Ela fica riscada como "não desfeita", e "Desfazer tudo" continua com as outras.
3. **Remover quando o militar tem dois serviços no dia.** O menu de plaquinhas pergunta qual sai, ou "Os dois". Fora de "Qualquer serviço", só aparece o do serviço e turno escolhidos.
4. **Clique duplo rápido na mesma célula.** Só uma escalada é gravada: a célula trava enquanto o pedido está em andamento.
5. **Mudar o serviço ou o turno com o histórico aberto.** O histórico continua, porque é do lote inteiro. As células são recalculadas.

---

### Tarefa 1: o mapa do lote e o desfazer da escalada (servidor)

**Arquivos:**
- Criar: `apps/api/src/escala/lote.ts`
- Modificar: `apps/api/src/escala/rotas.ts` e `pacotes/contratos/src/escala-do-mes.ts`
- Teste: `apps/api/test/lote.test.ts`

**Interfaces:**
- Produz `GET /escalas/:id/mes/:mes/lote?turnoId=`, com o papel `CADASTRO`. Devolve:
```ts
export type CelulaDoLote = { militarId: string; data: string; motivo: string | null };
export type MapaDoLote = { turnoId: string; servico: string; cota: { quantidade: number; usadas: number } | null; celulas: CelulaDoLote[] };
```
  - Há uma célula por militar da Grade e por dia do mês.
  - `motivo` nulo quer dizer que a célula está livre.
  - O motivo é o mesmo que `motivoDeFora` daria para a faixa do turno, sem guarnição, inclusive `SEM_VOLUNTARIADO`.
  - Com a cota esgotada, toda célula livre recebe a frase de `recusaDaCota`.
  - Quem já está no turno fica com "Já está neste turno.".
- Produz `POST /alocacoes/:id/desfazer-escalada`, com o papel `CADASTRO`. Apaga a alocação, sem marca de remoção, quando:
  - a origem é `manual`;
  - a vaga é a do corpo `{ guarnicaoId: Id | null, funcaoId: Id | null }`;
  - não tem acúmulo.
  - Se não for assim, responde 409 com `NAO_DA_PARA_DESFAZER`.
  - Passa por `comPassado`.
- Produz `GET /grade/dia/opcoes?militarId=&data=&turnoId=`, se ainda não existir uma rota com essa leitura: as vagas livres do turno em que o militar cabe, para o menu de plaquinhas. Reaproveite `opcoesDoDia` (`apps/api/src/grade/dia.ts:144`) filtrada pelo turno. "Sem função" vem primeiro.

- [ ] **Passo 1: os testes que falham**
  - `it('o mapa trava o afastado, o que já está no turno, o sem voluntário JES e o sem voluntariado')`
  - `it('com a cota esgotada, toda célula livre trava com a frase da cota')`
  - `it('o PJES antes do Pronto trava a célula do Pronto')`. Ele depende da 6.83.
  - `it('desfazer a escalada apaga sem marca de remoção; a pré-escala poderia escalar de novo')`
  - `it('desfazer a escalada que mudou de vaga é 409')`
  - `it('as opções do dia trazem "Sem função" primeiro e só as vagas em que ele cabe')`
- [ ] **Passo 2:** rodar `pnpm --filter api test lote`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter api test lote`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.84: o mapa do lote e o desfazer da escalada`.

### Tarefa 2: o lote na Grade (site)

**Arquivos:**
- Criar: `apps/web/src/componentes/grade/lote/` com três arquivos:
  - `FaixaDoLote.tsx`: Escalar ou Remover, o serviço, o turno, a vaga, "Qualquer serviço", as contagens, "Desfazer" e "Concluir";
  - `MenuDeVagas.tsx`: as plaquinhas coladas na célula;
  - `HistoricoDoLote.tsx`.
- Modificar: `apps/web/src/routes/_app/grade.tsx` (o botão "Em lote" ao lado de "Permutas", o estado do lote e o desliga-um-ao-outro) e a tabela da Grade (os estados livre, travada e feita das células).
- Teste: `apps/web/src/__testes__/grade-lote.test.tsx`

O que muda:
- **"Em lote"** liga a faixa com "Escalar", o primeiro serviço da escala, o primeiro turno dele e "Vaga: sem função". Esc ou "Concluir" fecham.
- **Escalar:**
  - Clicar numa célula livre chama `POST /escalas/:id/alocacoes` com o turno e a vaga.
  - Na vaga "sem função", a guarnição vai nula.
  - Em "Escolher a cada clique", abre o `MenuDeVagas` colado na célula, sem título e sem "Cancelar". Clicar fora ou Esc fecha sem gravar.
  - Deu certo: a célula ganha o contorno vinho e entra no histórico, e o mapa é relido.
- **Remover:**
  - Acendem, com contorno tracejado, só os serviços daquele serviço e turno. O resto apaga.
  - Clicar chama `DELETE /alocacoes/:id`.
  - Quando o militar tem mais de um serviço no dia que pode sair, o menu pergunta qual, ou "Os dois".
  - "Qualquer serviço" pede a confirmação fixa antes de ligar. Com ela ligada, todo serviço acende.
- **Histórico** (à direita; no celular, por cima da Grade):
  - Cada clique numa linha: quem, que dia, que serviço, que vaga. O mais novo fica em cima, cada um com "Desfazer".
  - O desfeito fica riscado.
  - "Desfazer tudo" desfaz do mais novo ao mais antigo e para no primeiro que falhar, mostrando a frase.
- **"Concluir"** fecha o lote, tira os contornos e mostra o aviso fixo.
- **A faixa** mostra "Feitos neste lote: {n}." e, com cota, "Resta da cota: {m}.".

- [ ] **Passo 1: os testes que falham**
  - `it('Em lote liga a faixa e desliga o modo Permutas')`
  - `it('clicar na célula livre escala na hora e marca com o contorno vinho')`
  - `it('a célula travada não tem clique e mostra o motivo na dica; no toque, na faixa')`
  - `it('na terceira escalada a cota acaba e as livres travam')`
  - `it('Escolher a cada clique abre as plaquinhas com Sem função primeiro; Esc fecha sem gravar')`
  - `it('Remover acende só o serviço e turno escolhidos; dois serviços no dia perguntam, com Os dois')`
  - `it('Qualquer serviço pede a confirmação')`
  - `it('o histórico desfaz um clique e risca; Desfazer tudo para no primeiro erro')`
  - `it('Concluir tira os contornos e avisa quantos foram feitos')`
  - `it('clique duplo grava uma vez só')`
- [ ] **Passo 2:** rodar `pnpm --filter web test grade-lote`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter web test grade-lote`. Esperado: PASSA. Conferir no navegador nas três larguras.
- [ ] **Passo 5:** commit `6.84: escalar e remover em lote na Grade`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
