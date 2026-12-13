# 6.161.4: os acabamentos do PDF

> **Para quem executa:** use superpowers:executing-plans. Na Tarefa 3 (site), ative também frontend-design:frontend-design. Cada tarefa tem o seu ciclo de teste. A máquina tem pouca memória, então rode os testes por pacote, um de cada vez (`pnpm --filter api test`, `--filter web`, `--filter dominio`, `--filter contratos`). O arquivo que cair por falta de memória roda de novo sozinho antes de contar como falha. Antes de enviar a branch: `pnpm typecheck && pnpm build:vercel`. O CI do PR roda a bateria inteira.

**Objetivo:** fechar os pontos menores que as revisões da 6.161, da 6.161.2 e da 6.161.3 deixaram no PDF e no painel do documento. Nada muda no desenho aprovado.

**Origem:** os achados menores das revisões finais da DESENVOLVIMENTO (6.161, #581; 6.161.2, #585; 6.161.3, #588), que estavam na linha 6.161.1 do roadmap. Lá fica só o nome e o posto do comandante, que espera a decisão do usuário com a DOMÍNIO. Sem mockup.

**Branch:** `fase6-161-4-acabamentos-do-pdf`. **Sem migração.**

## Decisões da PLANEJAMENTO (decisões leves; o usuário pode corrigir)

- **A. A hora do documento é uma só.** A rota passa o `agora` dela a `guardarDocumento`, que o grava em `gerado_em`. O rodapé do PDF e o histórico mostram a mesma hora.
- **B. O histórico não perde documento visível.** `historicoDaUnidade` lê em lotes de 100, do mais novo para o mais velho, até juntar 20 visíveis ou acabarem os documentos.
- **C. A guarnição mais alta que uma folha** (só acontece com dados fora do normal):
  - se nenhuma linha cabe no resto da folha, desenha uma e passa à folha seguinte (`cabem = 1`), em vez de desenhar todas passando do pé;
  - no pedaço partido, a coluna da guarnição desenha só o que cabe na altura do pedaço: o nome sempre, a plaquinha e o horário só se couberem;
  - a linha da permuta ("entrou por permuta") e a linha "saiu" logo abaixo dela não se separam: na quebra, as duas contam como uma só.
- **D. Os dois textos sem largura garantida** são a assinatura (o nome com o posto, e o cargo) e o "por …" do rodapé. Os dois passam a ser cortados com "…" na largura disponível, como o título e o cabeçalho.
- **E. "Gerar PDF" no rascunho.** Quem lê a escala pelo nível de acesso também a vê em rascunho, mas o servidor não gera PDF de rascunho (dá 404).
  - Na escala aberta em rascunho, o botão fica desligado e, ao lado, aparece em texto de apoio: **"O PDF sai quando a escala sair do rascunho."**
  - O tipo do estado na leitura (`EstadoVisivel`, em `pacotes/contratos/src/visualizacao.ts`) diz que o rascunho não vem, mas ele vem para esse leitor. Ajuste o tipo da resposta da leitura da escala para aceitar `'rascunho'`. Não mude `EstadoVisivel` nas outras respostas.
- **F. "Gerando…" não tira o foco.**
  - Enquanto gera, o botão continua focável: use `aria-disabled="true"` e ignore o clique, em vez de `disabled`.
  - Uma região `role="status"` anuncia **"Gerando o PDF…"** e, ao abrir o painel, fica vazia. O erro continua no aviso, como hoje.
  - O "desligado" de verdade (sem unidade, sem escala, rascunho) segue com `disabled`.
- **G. O painel avisa quando o histórico falha.** Mostra **"Não deu para carregar os documentos já gerados."** e o botão **"Tentar de novo"**, que refaz a consulta. O documento recém-gerado continua aparecendo em cima.

## Review Focus

1. A rota passa a hora ao histórico. Um teste com o relógio trocado prova que o rodapé e o `geradoEm` do histórico batem.
2. Muitas prévias escondidas (mais de 100) antes de um documento visível: o visível aparece.
3. A permuta e o "saiu" partidos entre folhas: não acontece. O teste monta a guarnição para que a quebra caia entre as duas linhas.
4. Leitor pelo nível de acesso na escala em rascunho: o botão desligado e o texto de apoio. Na prévia e na publicada, o botão ligado.
5. Leitor de tela: o foco fica no botão durante "Gerando…", e a região de status diz "Gerando o PDF…".

---

### Tarefa 1: a hora e o histórico (API)

**Arquivos:** `apps/api/src/documentos/historico.ts`, `apps/api/src/escala/visualizacao-rotas.ts`; testes em `apps/api/test/documentos-historico.test.ts` e `apps/api/test/documentos-rotas.test.ts`.

**Interfaces:** `DocumentoParaGuardar` ganha `geradoEm: Date`; `guardarDocumento` grava esse valor em `gerado_em` (explícito no insert) e o devolve em ISO.

- [ ] Teste (rotas): com `agora` fixo em 11/12/2026 às 14h32 de Recife, gerar um documento. O `geradoEm` da resposta é esse instante, e o PDF tem "11/12/2026 às 14:32" no rodapé.
- [ ] Teste (histórico): 120 prévias que a conta não vê, mais novas que um documento publicado. O publicado está na lista.
- [ ] Teste existente "lista no máximo os 20 mais novos" continua passando.
- [ ] Ver os testes falharem, implementar (decisões A e B), ver passarem e gravar o commit.

### Tarefa 2: a folha (API)

**Arquivos:** `apps/api/src/documentos/folha.ts`, `apps/api/src/documentos/escala-do-mes.ts` (só os testes de `linhasDaFaixa`); testes em `apps/api/test/documentos-folha.test.ts` e `apps/api/test/efetivo-da-corporacao.test.ts`.

- [ ] Teste: uma guarnição com uma linha mais alta que o resto da folha, num turno que já ocupa a folha. Nenhum texto fica abaixo do pé (o y de todo texto do registro ≥ a margem de baixo, exceto o rodapé).
- [ ] Teste: uma guarnição partida entre folhas, com nome, plaquinha e horário. No pedaço curto, nenhum texto da coluna da guarnição fica abaixo do fundo cinza daquele pedaço.
- [ ] Teste: uma guarnição cuja quebra cairia entre a linha "entrou por permuta" e a linha "saiu". As duas ficam na mesma folha.
- [ ] Teste: assinatura com um nome de 120 caracteres e rodapé com `por` de 120 caracteres. Os dois terminam em "…" e a largura medida cabe em `LARGURA`.
- [ ] Testes de `linhasDaFaixa` (o achado da revisão da 6.161.2), com nomes fictícios:
  - mínimo 2 com um ocupante, em "todos": o ocupante e uma vaga;
  - mínimo 0 sem ocupante, em "todos": nenhuma linha da função (a faixa sem nada leva uma só, vazia);
  - com "Sem posto": as linhas sem posto vêm depois das funções.
- [ ] Teste (efetivo, o Review Focus 4 da 6.161.3): quem ocupa por acúmulo e está numa permuta autorizada leva o `saiu` também na função acumulada.
- [ ] Ver os testes novos falharem (os de `linhasDaFaixa` e do acúmulo podem já passar; diga isso no resumo), implementar (decisões C e D), ver passarem e gravar o commit.

### Tarefa 3: o site

**Arquivos:** `apps/web/src/componentes/visualizacao/GerarPdf.tsx`, `apps/web/src/componentes/visualizacao/PainelDoDocumento.tsx`, `apps/web/src/routes/_app/escalas-da-corporacao_.$id.tsx`, o tipo da leitura em `pacotes/contratos/src/visualizacao.ts`; testes em `apps/web/src/__testes__/documento-pdf.test.tsx`.

**Interfaces:** `GerarPdf` ganha `motivoDesligado?: string`. Quando vem, o botão fica `disabled` e o texto aparece ao lado, ligado ao botão por `aria-describedby`.

- [ ] Teste: escala aberta em rascunho (leitor pelo nível de acesso). "Gerar PDF" está desligado e a tela mostra "O PDF sai quando a escala sair do rascunho.". Na prévia, o botão está ligado.
- [ ] Teste: ao clicar em "Gerar PDF" com a resposta pendente, o botão continua com o foco, tem `aria-disabled="true"`, o nome passa a "Gerando…" e um `status` diz "Gerando o PDF…". Um segundo clique não faz um segundo pedido.
- [ ] Teste: o histórico responde 500. O painel mostra "Não deu para carregar os documentos já gerados." e "Tentar de novo"; o clique refaz a consulta e, com a resposta boa, a lista aparece.
- [ ] Ver os testes falharem, implementar (decisões E, F e G), ver passarem e gravar o commit.
- [ ] `pnpm typecheck && pnpm build:vercel`; enviar a branch e o resumo à PLANEJAMENTO.
