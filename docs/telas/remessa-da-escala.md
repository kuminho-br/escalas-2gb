# Remessar a escala: passo a passo

Para o chefe da SB e quem publica a escala (gestor ou administrador da unidade). As regras estão na RN-177 de [estados-e-visualizacao.md](../negocio/regras/estados-e-visualizacao.md). Vale para a escala ordinária e para a dos oficiais.

## Quando o botão liga

Na barra do estado da **Escala do mês** (e na dos oficiais), ao lado de **Republicar**, aparece **Remessar** quando a escala está publicada ou retificada. Ele fica desligado até o mês terminar, e a linha embaixo diz quando liga: "O mês ainda não terminou: remessa a partir de 01/01 às 08:00." (o turno da noite do último dia segura o botão até o fim dele). Quem só consulta não vê o botão.

Depois que liga, a linha mostra o prazo, que é só um aviso:

- "Remessar até 05/01 (faltam 3 dias)";
- "Remessar até hoje";
- "Prazo da remessa passou em 05/01", em tom de atenção. O botão continua ligado.

O dia-limite (padrão 5) é o parâmetro **Dia-limite da remessa**, em Configurações da escala.

## Remessar

1. Aperte **Remessar**. A janela mostra o resumo do mês: quantos serviços em quantos dias, quantas permutas registradas e quantas alterações em turnos que já tinham começado. Se a escala está em retificação, a janela avisa que a remessa vale como a versão final (não é preciso republicar antes).
2. Se quiser, digite o **número do processo no SEI**. Dá para pôr ou corrigir depois.
3. Aperte **Remessar**. A escala fica **Remessada**, e o PDF **Escala executada** é baixado. Junte o PDF ao processo no SEI.

Depois de remessada, só o administrador altera a escala.

## O PDF da escala executada

É o documento da escala do mês, só com os escalados, com o título "Escala executada" e a linha "Remessada em dd/mm/aaaa por POSTO NOME". A folha final, "Permutas e alterações registradas", lista as permutas autorizadas do mês (data, quem saiu, quem entrou e o SEI) e as alterações em turnos que já tinham começado (com a justificativa). Sem nenhuma, a folha diz "Nenhuma permuta nem alteração registrada no mês." O número do SEI não vai impresso. O PDF fica no histórico dos documentos da escala.

## Depois de remessada

- A barra diz "Remessada em dd/mm por POSTO NOME. Só o administrador altera." e, embaixo, **Processo SEI: …** ou "Sem número do SEI". **Alterar** (o gestor) abre o campo na própria linha, com Salvar e Cancelar. Corrigir o número não destrava a escala nem desatualiza os PDFs.
- **Desfazer a remessa** (só o administrador) abre uma janela com a justificativa (pelo menos 10 letras). A escala volta a ficar publicada (ou retificada), a remessa antiga fica guardada com o SEI, e o PDF da executada continua no histórico. Na escala dos oficiais, o mês reabre.
