# 6.182.1: os acabamentos das funções padrão

> **Para quem executa:** use superpowers:executing-plans e, na Tarefa 3, a skill `frontend-design:frontend-design`. Rode os testes por pacote, um de cada vez: durante as tarefas, só os arquivos afetados; a suíte inteira, só no fim. Antes de enviar a branch, rode `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** fechar a pendência e os menores da revisão da 6.182.

**Origem:** a revisão final da 6.182 (`2026-12-13-fase6-182-funcoes-padrao-e-zerar.md`). As decisões abaixo são da PLANEJAMENTO e vão listadas para o usuário. São pequenas decisões de implementação, que ele autorizou em 13/12.

**Branch:** `fase6-182-1-acabamentos-das-funcoes-padrao`.

**Migração:** o próximo número livre na hora de começar. A PLANEJAMENTO diz qual no envio. Se ao começar a main já tiver o número, use o seguinte e avise.

## Decisões da PLANEJAMENTO (leves)

- **A. O mês salvo vazio.**
  - **Hoje:** esvaziar todos os padrões de um mês copiado e salvar não fica gravado. O PUT vazio só apaga linhas, e o mês volta a copiar o anterior.
  - **Correção:** uma tabela pequena marca o mês salvo: `funcao_padrao_mes (escala_id, unidade_id, mes, salvo_por → usuario, salvo_em timestamptz, primary key (escala_id, unidade_id, mes))`, auditada, com as mesmas cascatas de `funcao_padrao`.
    - O PUT sempre grava a marca.
    - O mês com marca é `gravado`, mesmo com zero linhas.
    - A cópia vem do último mês **com marca**, e não do último mês com linhas.
    - Na migração, os meses que já têm linhas em `funcao_padrao` ganham a marca.
- **B. O Zerar e o expediente.**
  - **Hoje:** o expediente que a pré-escala lança tem `escala_id` nulo. Por isso o Zerar de uma escala apaga o expediente e as remoções do expediente da unidade inteira, inclusive o que outra escala lançou.
  - **Correção:** o Zerar só leva o expediente e as remoções dele quando esta escala é a única com pré-escala da unidade no mês.
    - Se houver outra, o expediente fica.
    - A confirmação diz, depois do quadro cinza: `O expediente fica, porque outra escala da unidade também o gera.`
- **C. Dois salvamentos ao mesmo tempo.**
  - **Hoje:** dois PUTs simultâneos dão erro de chave do banco.
  - **Correção:** o PUT pega a trava `pg_advisory_xact_lock` de escala, unidade e mês. Com a trava, o segundo espera e grava por cima, sem erro.
- **D. Os textos da prévia.**
  - O motivo com zero serviços não aparece no quadro âmbar: sai o `(0 serviços)` ao gerar de novo.
  - **"Adjunto trocado"** junta só os dias seguidos: `Dias 18 a 22` quando são seguidos, e `Dias 3, 5 e 7` quando não são.
  - **A concordância:** `1 serviço` e `<n> serviços`, `1 dia` e `<n> dias`.
  - **"Vaga já ocupada"** traz o dia, o turno e quem ocupa, como no mockup: `Dia 9, turno A: Motorista do Resgate já tem o Sd AMORIM, posto à mão. Sd TAVARES entra sem função.`
- **E. A guarnição do padrão que saiu da escala.** Na janela, a linha mostra `A guarnição do padrão (<nome>) não está mais nesta escala. Ele fica sem padrão até você trocar.` A linha conta como sem padrão, e o painel da equipe abre sozinho.
- **F. O leitor de tela no "Sair sem salvar?":** a troca do rodapé passa a ser anunciada, com `role="status"` na conta, como o resto da barra.
- **G. O teste do fuso de Recife** passa a usar um horário em que UTC e Recife caem em dias diferentes: 23:30 em Recife do último dia do mês anterior, que é 02:30 UTC do dia 1. Nesse horário o Zerar ainda passa. À 00:30 do dia 1 em Recife, já não passa.

## Global Constraints

- Nenhum dado real: só nomes fictícios, com a marca `de_teste` na API.
- Os textos novos são os das decisões B, D e E, exatos.
- **Não mexa** nos arquivos da entrega que estiver com a outra sessão de desenvolvimento. A PLANEJAMENTO diz quais no envio.
- Depois da migração, regenere o DER e acrescente a tabela em `mes.md`.

## Tarefas

1. **As decisões A e C, na API.**
   - **Arquivos:** a migração, `apps/api/src/escala/funcoes-padrao.ts` e as rotas.
   - **Testes:**
     - `esvaziar todos os padrões de um mês copiado e salvar fica gravado: o GET volta gravado e vazio, e o mês seguinte copia o vazio`;
     - `a cópia vem do último mês com marca`;
     - `a migração marca os meses que já têm padrões`;
     - `dois PUTs ao mesmo tempo não dão erro`.
   - **Mutações:** a cópia pelo último mês com linhas; o PUT sem a marca.
   - **Commit:** `6.182.1: o mês salvo vazio fica gravado, e dois salvamentos não dão erro`.
2. **As decisões B, D e G, na API.**
   - **Arquivos:** `apps/api/src/escala/zerar.ts` e `apps/api/src/escala/pre-escala.ts`.
   - **Testes:**
     - `com outra escala de pré-escala na unidade, o Zerar deixa o expediente e diz por quê`;
     - `sozinha, a escala leva o expediente`;
     - `o quadro âmbar não traz motivo com zero`;
     - `Adjunto trocado separa os dias não seguidos`;
     - `vaga já ocupada traz o dia, o turno e quem ocupa`;
     - o teste do fuso da decisão G.
   - **Commit:** `6.182.1: o Zerar respeita o expediente das outras escalas, e os textos da prévia`.
3. **As decisões E e F, na janela.**
   - **Arquivos:** a API, que manda o aviso da guarnição que saiu, e `FuncoesPadrao.tsx`.
   - **Testes:**
     - `a guarnição do padrão que saiu da escala aparece com o aviso e abre o painel`;
     - `a troca do rodapé para Sair sem salvar tem role status`.
   - **Commit:** `6.182.1: o aviso da guarnição que saiu da escala e o anúncio do Sair sem salvar`.

## Para a VALIDAÇÃO (roteiro, 5 minutos; só fictícios, num mês futuro em rascunho)

1. **O mês esvaziado:**
   - num mês que veio "Copiado de", tire o padrão de todos e salve;
   - abra de novo: ninguém tem padrão, e o aviso "Copiado de" não volta;
   - no mês seguinte, a janela vem "Copiado de" este mês, vazio.
2. **Duas escalas com pré-escala na unidade:**
   - com duas escalas que geram expediente, o Zerar de uma deixa o expediente;
   - a confirmação diz `O expediente fica, porque outra escala da unidade também o gera.`
3. **A prévia ao gerar de novo:**
   - sem nada novo, o quadro âmbar não mostra motivo com "(0 serviços)";
   - o adjunto trocado em dias soltos aparece como `Dias 3, 5 e 7`.
4. **A guarnição que saiu da escala:** tire da escala uma guarnição que é padrão de alguém. Na janela, a linha dele mostra o aviso, e a equipe abre sozinha.
