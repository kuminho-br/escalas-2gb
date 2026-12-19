# Exportar a escala para o ESE: passo a passo

Para quem escala. Vale a partir da prévia da escala (o rascunho não exporta). As regras estão na RN-173 de [servicos-e-guarnicoes.md](../negocio/regras/servicos-e-guarnicoes.md).

## Antes da primeira vez

1. Em **Configurações › Listas do ESE**, o administrador confere as opções do ESE (OME, Ponto-base, categorias, turnos, grupos, lançamentos e funções).
2. Cada cadastro marca a sua equivalência: a unidade (OME e Ponto-base, no menu da Estrutura), cada serviço (Categoria), cada turno (Turno), cada guarnição (Grupo e lançamento) e cada função da guarnição (Função). Campo vazio quer dizer "não vai ao ESE".

## Exportar

1. Na **Escala do mês**, abra a escala e o mês e aperte **Exportar para o ESE**.
2. Escolha **Só a diferença** (o que mudou desde a última exportação) ou **Completa**. Na primeira vez, é a completa. Deixe o **Modo ensaio** ligado.
3. Leia a **conferência**: quantos militares vão e em quantos blocos, o que fica de fora e por quê, e o que falta marcar (cada item tem o link **Marcar** para o cadastro).
4. Aperte **Gerar o script** e **Copiar o script**.
5. No ESE, abra a tela de **Inclusão**, aperte F12, abra a aba **Console**, digite `permitir colar` (só na primeira vez) e aperte Enter, cole o script e aperte Enter.
6. O ensaio preenche o primeiro bloco, confere a tela "Confirmar Inclusão" e para sem gravar (ele leva só o primeiro bloco e não grava nada no sistema). Estando tudo certo, **recarregue a tela de Inclusão (F5)**, volte à janela, desligue o modo ensaio, gere de novo e cole outra vez: o script lança os blocos, um por um.

## O que o script faz e não faz

- Só inclui. **Nunca exclui nada.** Se aparecer uma linha em **Tirar à mão no ESE**, tire-a no ESE: a próxima diferença conta que foi tirada.
- Antes de confirmar cada bloco, confere a tela "Confirmar Inclusão" com o que devia lançar. Se não bater, para e mostra a diferença.
- Se parar no meio, o Console diz o bloco. Cole **o mesmo script** de novo (na aba Histórico, "Copiar o script de novo"): ele continua do bloco seguinte ao último confirmado, pelo que o navegador guardou. Se o script não viu a tela de Inclusão voltar depois de confirmar um bloco, ele pede que você veja no ESE se o bloco foi gravado e diga de onde seguir (a constante `COMECAR_NO_BLOCO`, no alto do script). **Gerar de novo não serve para retomar:** grava outra exportação, e a diferença não traz o que faltou.
- O script usa a sua sessão do ESE, já aberta. Ele não lê, não copia e não guarda as senhas nem os campos escondidos do ESE.

## Histórico

Na janela, a aba **Histórico** mostra cada exportação (quando, quem, tipo, estado da escala, incluídos e tirados). **Copiar o script de novo** copia o mesmo script outra vez. Quem só consulta a escala vê o histórico, sem copiar.
