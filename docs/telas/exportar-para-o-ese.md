# Exportar a escala para o ESE: passo a passo

Para quem escala. Vale a partir da prévia da escala (o rascunho não exporta). As regras estão na RN-173 de [servicos-e-guarnicoes.md](../negocio/regras/servicos-e-guarnicoes.md).

## Antes da primeira vez

1. Em **Configurações › Listas do ESE**, o administrador confere as opções do ESE (OME, Ponto-base, categorias, turnos, grupos, lançamentos e funções).
2. Cada cadastro marca a sua equivalência: a unidade (OME e Ponto-base, no menu da Estrutura), cada serviço (Categoria), cada turno (Turno), cada guarnição (Grupo e lançamento) e cada função da guarnição (Função). Campo vazio quer dizer "não vai ao ESE".

## Exportar

1. Na **Escala do mês**, abra a escala e o mês e aperte **Exportar para o ESE**.
2. Escolha **Só a diferença** (o que mudou desde a última exportação) ou **Completa**. Na primeira vez, é a completa.
3. Em **Lançar**, deixe **O mês inteiro** ou escolha **Alguns dias** e o intervalo, de um dia até outro (os campos só aceitam dias do mês da escala). Com alguns dias, a conferência, o script e a diferença são só daqueles dias.
4. Leia a **conferência**: quantos militares vão e em quantos blocos, o que fica de fora e por quê, e o que falta marcar (cada item tem o link **Marcar** para o cadastro).
5. Aperte **Gerar o script** e **Copiar o script**. Não há ensaio: o script lança de verdade.
6. No ESE, abra a **grade de escalas** (a página principal), aperte F12, abra o **Console**, digite `allow pasting` no Firefox ou `permitir colar` no Chrome (só na primeira vez) e aperte Enter, cole o script e aperte Enter.
7. O script lança os blocos, um por um: preenche, confere a tela "CONFIRMAR INCLUSÃO" e, se bater, confirma.

## O que o script faz e não faz

- Só inclui. **Nunca exclui nada.** Se aparecer uma linha em **Tirar à mão no ESE**, tire-a no ESE: a próxima diferença conta que foi tirada.
- Antes de confirmar cada bloco, confere a tela "CONFIRMAR INCLUSÃO" com o que devia lançar. Se faltar ou sobrar alguém, não confirma, para e mostra a diferença.
- Se o ESE demorar ou recarregar a tela, ele espera. Se uma lista ou um militar não aparecer, para dizendo o que esperava (por exemplo, "a matrícula 1000011 não foi achada no ESE").
- Se parar com o formulário (ou a tela de confirmação) aberto, por exemplo porque uma matrícula não foi achada no ESE, **feche-o sem gravar e volte à grade de escalas** antes de colar de novo: o que já estava nele entraria outra vez. Com o formulário aberto, o script nem começa e diz isso.
- Se parar no meio, o Console diz o bloco. Cole **o mesmo script** de novo (na aba Histórico, "Copiar o script de novo"): ele continua do bloco seguinte ao último confirmado, pelo que o navegador guardou. Se o script não viu a grade de escalas voltar depois de confirmar um bloco, ele pede que você veja no ESE se o bloco foi gravado e diga de onde seguir (a constante `COMECAR_NO_BLOCO`, no alto do script). **Gerar de novo não serve para retomar:** grava outra exportação, e a diferença não traz o que faltou.
- O script usa a sua sessão do ESE, já aberta. Ele não lê, não copia e não guarda as senhas nem as chaves de sessão do ESE.

## Histórico

Na janela, a aba **Histórico** mostra cada exportação (quando, quem, tipo e o que lançou, "mês inteiro" ou "só o dia 05/01", estado da escala, incluídos e tirados). **Copiar o script de novo** copia o mesmo script outra vez. Quem só consulta a escala vê o histórico, sem copiar.
