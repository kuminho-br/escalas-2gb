# 6.184: os acabamentos das Instruções e do afastado (13/12)

> **Para quem executa:** use superpowers:executing-plans. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. Não há tela nova.

**Objetivo:** fechar os menores das revisões da 6.181 e da 6.180 que mexem no que o usuário vê.

**Origem:** as revisões finais da 6.181 (Minors 1 e 4) e da 6.180 (Minor 1). As decisões são da PLANEJAMENTO, leves, e vão listadas para o usuário.

**Branch:** `fase6-184-acabamentos-instrucoes-e-afastado`. Sem migração.

**Não mexa nos arquivos da 6.182,** que está com a outra sessão de desenvolvimento: `escala/pre-escala.ts`, `escala/rotas.ts`, `escala/leitura.ts` e `componentes/escala-do-mes/`.

## Decisões da PLANEJAMENTO (leves)

- **A. O adjunto guardado que saiu por afastamento** (6.181, Minor 1). Um registro de instrução feito entre 12/12 e a 6.181 pode ter como adjunto quem hoje saiu por afastamento no dia. Hoje, em "Corrigir o registro", a lista mostra `Escolha o adjunto` com o id antigo, e o envio volta 400 sem explicar.
  - **Ao reabrir,** a API diz quem era o adjunto guardado e que ele saiu. A tela mostra, embaixo da lista, `O adjunto do registro, <posto> <nome>, saiu por afastamento. Escolha outro.`.
  - **Ao enviar com ele,** o 400 traz a mesma frase, no campo do adjunto.
- **B. O leitor de tela na linha de quem saiu** (6.181, Minor 4). Hoje ele lê "saiu" duas vezes.
  - Na tela do Efetivo do dia, o texto só para leitor de tela passa de `Saiu por afastamento:` a `Por afastamento:`. Ele passa a ler "Por afastamento: saiu MEDEIROS (Curso)".
  - No quadro das Instruções, o `aria-label` passa a `<função> de <guarnição> vago: saiu <posto> <nome>, <tipo>`. O "do" errava o gênero nas guarnições femininas.
  - O texto visível continua o mesmo.
- **C. O teste do acúmulo na posição da antiguidade** (6.180, Minor 1). Hoje os testes usam quem acumula como o mais antigo da função, e isso só prova que ele não vai para o fim. Acrescente o caso de quem acumula estar no meio da função, na Escala do mês e no Efetivo por dia. É só teste: o código já faz certo. Se o teste falhar, corrija e diga no resumo.

## Tarefas

1. **A decisão A, nos dois lados.**
   - **API:** em `apps/api/src/instrucoes/aplicacao.ts`, `lerAplicacao` passa a devolver `adjuntoQueSaiu: { posto; nomeGuerra } | null`, que entra em `AplicacaoDoDia` nos contratos. `gravarAplicacao` (linhas 157-159) responde o 400 com a frase da decisão A no campo `adjunto`.
   - **Site:** em `apps/web/src/componentes/instrucoes/RegistrarInstrucao.tsx`, a frase aparece embaixo da lista do adjunto.
   - **Testes:** em `apps/api/test/instrucoes-aplicacao.test.ts`, `o registro guardado com o adjunto que saiu traz adjuntoQueSaiu, e o envio com ele dá 400 com a frase`. Em `apps/web/src/__testes__/instrucoes.test.tsx`, `a frase do adjunto que saiu aparece embaixo da lista`.
   - Veja os testes falharem, implemente e veja passarem.
   - Commit: `6.184: o adjunto guardado que saiu por afastamento é explicado ao corrigir o registro`.
2. **A decisão B.**
   - Os arquivos são `apps/web/src/componentes/visualizacao/CartaoDaGuarnicaoDoDia.tsx` e `RegistrarInstrucao.tsx`.
   - Ajuste os testes que conferem os textos: `efetivo-da-corporacao.test.tsx` e `instrucoes.test.tsx`.
   - Commit: `6.184: o leitor de tela lê a linha de quem saiu uma vez só, e "de" no lugar de "do"`.
3. **A decisão C.**
   - Os testes ficam em `apps/api/test/escala-leitura.test.ts` e `apps/api/test/efetivo-do-dia.test.ts`. Prove o teste com uma mutação: ponha os acúmulos no fim.
   - Commit: `6.184: o acúmulo no meio da função, na ordem da antiguidade`.

## Para a VALIDAÇÃO (roteiro, 3 minutos; só dados fictícios)

1. Abra um registro de instrução cujo adjunto saiu por afastamento no dia. Em "Corrigir o registro", aparece embaixo da lista: `O adjunto do registro, <posto> <nome>, saiu por afastamento. Escolha outro.`.
2. Escolha outro adjunto e envie. Passa.
3. Com um leitor de tela, opcionalmente: a linha de quem saiu no Efetivo do dia é lida como "Por afastamento: saiu NOME (Curso)".
