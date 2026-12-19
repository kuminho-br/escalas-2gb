# Remessa e escala executada — design

18/12/2026 · PLANEJAMENTO, com o usuário · fase 9 (operação diária), entregas 6.273 e 6.274

## Por que

O piloto de dezembro está acabando: a escala do mês já é feita no sistema. O próximo passo do roadmap é passar o mês inteiro no sistema, do dia 1 ao envio da escala cumprida. Hoje o chefe da SB envia a escala executada às instâncias superiores **pelo SEI**, até o dia 5 do mês seguinte (processo do mês, passo 16). No sistema já existe o estado "Remessada", que trava a escala (RN-85, RN-118, RN-119), mas falta o botão que leva a escala até ele, e falta o documento da escala executada.

**O sucesso:** no dia 1º de janeiro o chefe da SB abre a Escala do mês de dezembro, clica em "Remessar", baixa o PDF da escala executada, junta ao processo no SEI e anota o número. A unidade de cima vê quem já remessou e quem ainda não.

## Decisões do usuário (18/12/2026)

- A escala executada vai às instâncias superiores **pelo SEI**, e **quem envia é o chefe da SB**. Isso fecha a pergunta E4 de `docs/negocio/processo-do-mes.md`.
- O desenho proposto foi aprovado ("pode seguir"):
  - o botão "Remessar" fica na barra da Escala do mês e só liga depois que o mês termina;
  - quem remessa é quem publica;
  - na confirmação vai o resumo do mês, com um campo opcional para o número do SEI;
  - a remessa trava a escala e gera o PDF "Escala executada", que vai ao histórico dos documentos;
  - a unidade de cima vê quem já remessou e quem ainda não;
  - o prazo é só um aviso;
  - o administrador pode desfazer a remessa, com justificativa.
- Também de 18/12, e fora destas entregas:
  - as distribuições automáticas da fase 8 ficam por cumpridas, porque a geração do Pronto e a alocação pelas funções padrões bastaram, e o Saldo e o JES são dinâmicos demais para automatizar;
  - o .xlsx da escala volta como entrega própria: exportar e importar as **alocações** da escala numa planilha, como em outros módulos. Isso é diferente do PDF.

## Metas

1. **Remessar.** Na Escala do mês (ordinária e dos oficiais), o botão "Remessar" leva a escala publicada ou retificada ao estado "remessada".
2. **A escala executada.** A remessa gera e guarda o PDF "Escala executada" do mês, com a escala como ficou e uma folha final com as permutas e as alterações registradas.
3. **O número do SEI.** Fica guardado na remessa. O campo é opcional e pode ser preenchido ou corrigido depois.
4. **O prazo como aviso.** A barra mostra "Remessar até 05/01". Passado o prazo, o aviso muda de tom, mas nunca bloqueia nada.
5. **Desfazer.** O administrador desfaz a remessa com justificativa, e a escala volta ao estado de antes.
6. **A vista de cima.** Em Escalas da corporação (que já lista as escalas do mês por unidade, com o estado, e filtra pela unidade e pelas de baixo), o mês já terminado mostra quantas escalas foram remessadas e quantas faltam, com um filtro para ver só as que faltam.

## Fora do escopo (non-goals)

- Mandar ao SEI pelo sistema: não há integração, e o chefe junta o PDF à mão.
- Presença e falta: o sistema não sabe quem faltou. A executada é a escala como ficou no fim do mês, com as trocas e as correções lançadas.
- Exportar e importar o .xlsx das alocações, que fica com a entrega 6.275, ainda sem plano.
- A estrutura acima do GB (fase 11): "a unidade de cima" é a da árvore que já existe.

## O que não pode acontecer (anti-goals)

- **O escalante nunca é bloqueado.** Nem o prazo, nem uma escala em retificação, nem um aviso impedem a remessa ou a correção.
- A remessa não pode apagar nem refazer alocações: ela só muda o estado e gera o documento.
- A remessa de uma unidade não pode mexer no estado de outra unidade da mesma escala, porque o estado é por escala, unidade e mês (6.98.4).

## Como é hoje (conferido em origin/main, ffd7b6b)

- `apps/api/src/escala/estado.ts`:
  - `mudarEstado` faz `previa`, `publicada` e `republicar`;
  - `remessada` já é recusada nas outras passagens (`MSG_JA_REMESSADA`);
  - a passagem toma a trava exclusiva `chaveDoEstado`;
  - na escala dos oficiais, `aoMudarEstadoDosOficiais(..., 'remessada')` já encerra o mês (`oficiais_mes.encerrada_em`), mas ninguém chama.
- `apps/api/src/escala/rotas.ts:60-70`: a rota da passagem exige `GESTAO` (gestor, coordenador ou administrador) para publicar e republicar.
- `apps/api/src/escala/passado.ts` e `lote.ts`: na escala remessada, qualquer turno só o administrador altera (`MSG_SO_ADMINISTRADOR`). Isso continua igual.
- `escala_estado`: guarda escala, unidade, mês, estado, `em_retificacao`, `mudou_por` e `mudou_em`.
- `documento_gerado`: o `check` já aceita o tipo `escala_executada` (migração 0005). Já `apps/api/src/documentos/historico.ts` só tipa `escala_publicada | efetivo_dia`.
- `registro_de_alteracao` (0044): os tipos são `voluntariado_corrigido` e `escala_no_passado`, este com a justificativa da alteração de um turno que já começou.
- As permutas registradas ficam em `apps/api/src/permutas/`, com número SEI opcional e documento.
- O Painel do mês (`apps/api/src/painel-do-mes/painel.ts`) soma horas e não lista escalas: não serve para a vista de cima. Quem lista as escalas do mês por unidade, com a etiqueta do estado e o filtro "Escalas da unidade" (com as de baixo), é Escalas da corporação (`apps/web/src/routes/_app/escalas-da-corporacao.tsx`, rota `GET /visualizacao/escalas/:mes` em `apps/api/src/escala/visualizacao-rotas.ts`). A escala em rascunho não tem linha em `escala_estado` e não aparece nela.
- `consultaDaUltimaMudanca` (`apps/api/src/documentos/historico.ts`) marca como "desatualizado" todo PDF do mês quando uma linha de `escala_estado` muda (gatilho de auditoria).
- Na tela, `apps/web/src/componentes/escala-do-mes/EstadoDaEscala.tsx` já tem a frase "Remessada em … Só o administrador altera.".

## Abordagens consideradas

1. **Remessa como passagem de estado, com o documento gerado na hora (escolhida).** Usa a mesma máquina de estados, a mesma trava e o mesmo histórico de documentos, e acrescenta só o que falta: o SEI, o estado de antes e a folha final. É o menor caminho e segue o que o sistema já faz no "Publicar".
2. **Uma entidade "remessa" à parte**, com várias remessas por mês, anexos e um ciclo próprio. Seria mais flexível, mas duplica o estado e abre o "qual remessa vale?". Ninguém pediu mais de uma remessa por mês.
3. **Só o PDF, sem mudar o estado**: o chefe baixa a "Escala executada" quando quiser. Seria o mais simples, mas a escala não trava e a unidade de cima não sabe quem já enviou. Contraria o estado "remessada" que já existe.

## O desenho

### 1. O botão e quando ele liga (6.273)

Na barra da Escala do mês, ao lado de "Publicar" e "Republicar":

```
Escala do mês · Dezembro/2026      [Publicada]    [PDF] [Exportar para o ESE] [Remessar]
                                    Remessar até 05/01 (faltam 3 dias)
```

- **Aparece** quando a escala está publicada ou retificada, inclusive em retificação, para quem tem `GESTAO` na unidade do mês, que é quem publica. O chefe da SB é o gestor da SB.
- **Liga** só depois que o mês acabou, isto é, quando o último turno com alocação no mês já terminou. Na prática, 08h do dia 1º, por causa do turno da noite do último dia. Sem nenhuma alocação no mês, liga a partir das 00h do dia 1º. Antes disso, o botão fica desligado, com o motivo numa linha embaixo: "O mês ainda não terminou: remessa a partir de 01/01 às 08h."
- **Prazo.** A linha de baixo mostra "Remessar até 05/01 (faltam N dias)". No próprio dia, "Remessar até hoje". Depois, "Prazo da remessa passou em 05/01", no tom de atenção. É só aviso. O dia-limite vem do parâmetro `REMESSA_DIA_LIMITE` das Configurações, com padrão 5. Entra no cadastro genérico de parâmetros, sem migração, porque o princípio é preferir cadastro a constante.
- Na escala dos oficiais, o mesmo botão vai na barra dela, com a mesma regra.

### 2. A confirmação (6.273)

Ao clicar, abre uma janela, com os números do mês:

```
Remessar a escala de dezembro de 2026
  • 412 serviços em 31 dias
  • 6 permutas registradas
  • 3 alterações em turnos que já tinham começado
  Esta escala está em retificação: a remessa vale como a versão final.   (só quando está)

  Número do processo no SEI (opcional)  [________________]

  Depois de remessada, só o administrador altera a escala.
                                        [Cancelar]  [Remessar]
```

- A contagem de permutas e de alterações vem dos registros que já existem: as permutas do mês e da escala, e o `registro_de_alteracao` do tipo `escala_no_passado`.
- A janela é a confirmação: o viewer não usa `confirm()`.

### 3. O que a remessa faz (6.273)

Numa transação só, com a trava exclusiva `chaveDoEstado` (a mesma do publicar):

1. Confere a passagem:
   - do rascunho ou da prévia, recusa com "Esta escala ainda não foi publicada.";
   - de uma escala já remessada, não faz nada, como repetir a mesma passagem;
   - antes do fim do mês, recusa com a frase do botão desligado.
2. **Se a escala está em retificação**, a remessa faz primeiro o que o "Republicar" faz (o mesmo caminho de `mudarEstado(..., 'republicar')`, inclusive `aoMudarEstadoDosOficiais(..., 'republicar')`, que refaz o saldo dos oficiais com as correções) e só depois remessa. É o mesmo que o gestor clicar em "Republicar" e depois em "Remessar": nada novo acontece ao saldo do mês seguinte além do que a republicação já faz hoje.
3. Grava `escala_estado` (`estado = 'remessada'`, `em_retificacao = false`, `mudou_por`, `mudou_em`) e uma linha na tabela nova `escala_remessa` (escala, unidade, mês, `sei` opcional, aparado, com o vazio virando null; `estado_antes` `publicada` ou `retificada`; `remessada_por`; `remessada_em`). Na escala dos oficiais, chama então `aoMudarEstadoDosOficiais(tx, ..., 'remessada')`, que encerra o mês.
4. Gera o PDF "Escala executada" (seção 4), com a hora do documento depois da passagem e o guarda em `documento_gerado` com `documento = 'escala_executada'`, sem prévia.
5. Responde com o estado novo e o id do documento, e o site abre o PDF.

Se o PDF falhar, a remessa inteira volta e o escalante vê o erro. A escala não fica remessada sem o documento.

**O número do SEI depois.** Quem remessou, ou qualquer um com `GESTAO` na unidade do mês, pode pôr ou corrigir o número na barra da escala remessada ("Processo SEI: 0000000-00.2026… [Alterar]"). A alteração mexe só em `escala_remessa`: não destrava a escala, não gera outro PDF e não marca PDF nenhum como "desatualizado". O número não vai impresso no PDF, porque o PDF é que vai dentro do processo.

**O "desatualizado".** A passagem para "remessada" e o desfazer não mudam o conteúdo da escala: nenhum dos dois marca os PDFs do mês como "desatualizado", nem o publicado, nem a executada recém-gerada. O plano ajusta `consultaDaUltimaMudanca` para não contar essas passagens. Só uma alteração de alocação depois, feita pelo administrador, marca, como hoje.

### 4. O PDF "Escala executada" (6.273)

- É o mesmo documento da escala do mês (`apps/api/src/documentos/escala-do-mes.ts`, com a coluna Guarnição da 6.269), com o título "Escala executada", o mês e a linha "Remessada em dd/mm/aaaa por POSTO NOME".
- Sai sempre com todos os escalados, e as vagas vazias não aparecem, como no "só escalados".
- Leva uma folha final, "Permutas e alterações registradas", com duas tabelas:
  - **Permutas:** data, quem saiu, quem entrou e o número SEI, se houver.
  - **Alterações em turnos que já tinham começado:** data, o que mudou (antes e depois, em uma linha), quem alterou e a justificativa.
  - Sem nenhuma das duas, a folha diz "Nenhuma permuta nem alteração registrada no mês."
- O histórico dos documentos lista o PDF como "Escala executada · dezembro/2026". Se o administrador mudar a escala depois, o PDF ganha o "desatualizado" de sempre (6.229).

### 5. Desfazer a remessa (6.273)

- Só o administrador do sistema (`ehAdministrador`: o nível de administrador só existe na raiz, `acesso.ts`). Na barra da escala remessada aparece "Desfazer a remessa", que abre uma janela com a justificativa (pelo menos 10 letras, como no passado).
- O estado volta ao `estado_antes` da última linha de `escala_remessa`, com `em_retificacao = false`. A linha de `escala_remessa` ganha `desfeita_em` e `desfeita_por` e fica guardada, com o SEI. Uma nova remessa grava outra linha, e vale a mais nova sem `desfeita_em`.
- O desfazer grava uma linha em `registro_de_alteracao`, com o tipo novo `remessa_desfeita`, `escala_id`, mês e justificativa.
- O PDF da executada continua no histórico.
- Na escala dos oficiais, o desfazer reabre o mês (`oficiais_mes.encerrada_em = null`), e a próxima remessa encerra de novo. O plano confere se `aoMudarEstadoDosOficiais` aguenta isso sem duplicar o saldo do mês. Se não aguentar, o desfazer na escala dos oficiais fica para uma entrega seguinte, com a frase "Na escala dos oficiais a remessa ainda não se desfaz.".

### 6. A vista de cima (6.274)

Em Escalas da corporação, num mês que já terminou:

```
Escalas · Dezembro/2026        Escalas da unidade [2º GB ▾]
Remessadas: 5 de 8 · faltam 3 (prazo 05/01)     [ ] Só as que faltam remessar
  1ª SB   Escala ordinária        [Remessada]
  2ª SB   Escala ordinária        [Publicada]   ← falta
  ...
```

- **A conta** é das escalas que a lista mostra com o filtro da unidade (a unidade e as de baixo), no mês:
  - o total é toda escala listada, em prévia, publicada, retificada ou remessada, inclusive a dos oficiais e cada unidade de uma escala que desce (o estado é por unidade);
  - a escala em rascunho não entra, porque a lista não a mostra hoje.
  - "Faltam" são as que não estão remessadas. A prévia depois do fim do mês também falta e leva a etiqueta "Não publicada".
- **O filtro** "Só as que faltam remessar" esconde as remessadas.
- **O prazo** é o menor dia-limite entre as escalas contadas (a unidade do filtro pode nem ter escala). "O mês terminou", na lista, é a partir do dia 1º do mês seguinte, para não ler o fim do último turno de cada escala; a conta pelo último turno fica só no botão. Passado o prazo, a linha fica no tom de atenção.
- **Antes do fim do mês** a linha não aparece.
- **O tráfego:** a contagem sai da mesma lista que a tela já recebe, sem consulta nova. A rota `GET /visualizacao/escalas/:mes` só passa a dizer, em cada escala, se ela é "remessável" (o mês terminou), se a lista não já der isso.

## Migração

**0120**, idempotente e sem prefixo de esquema:
- tabela nova `escala_remessa`: `id`, `escala_id`, `unidade_id`, `mes` (dia 1), `sei text` nulo, `estado_antes text not null check in ('publicada','retificada')`, `remessada_por`, `remessada_em`, `desfeita_por` nulo e `desfeita_em` nulo. Tem índice por (escala, unidade, mês, remessada_em desc) e auditoria. No máximo uma linha viva (sem `desfeita_em`) por escala, unidade e mês: índice único parcial;
- `registro_de_alteracao`: o check de `tipo` passa a aceitar `remessa_desfeita`, que exige `escala_id` e justificativa de pelo menos 10 letras, como `escala_no_passado`;
- a regra da unidade "Dia-limite da remessa", se as regras forem um cadastro genérico (ver seção 1).

A 6.272 (Minha ficha) passa a usar a **0121**.

## Regras (catálogo)

- **RN-177 (nova).** A remessa: quem pode, quando liga, o que grava, o PDF, o SEI e o desfazer.
- RN-118 e RN-119 mudam de texto ("o botão de remessa é da fase 9" sai).
- RN-85 continua como está.
- `docs/negocio/processo-do-mes.md`: o passo 16 e o E4 respondidos (o chefe da SB, pelo SEI). A tabela do fim passa a dizer "Funciona (6.273)".
- Glossário: "Remessar" (o botão) e "Escala executada" (o PDF gerado na remessa).

## Decisões minhas (para o usuário conferir)

1. Remessar a escala em retificação faz "Republicar" e depois "Remessar", sem exigir o clique em "Republicar" antes. Na dos oficiais, o saldo é refeito com as correções antes de encerrar (como na republicação de hoje). Fica guardado "retificada" como o estado de antes.
2. O botão liga quando o último turno do mês termina, e não à meia-noite do dia 1º.
3. A folha final traz as permutas e as alterações em turnos que já tinham começado (o que tem justificativa registrada). As correções de turnos futuros feitas depois da publicação não entram, porque a escala já mostra o resultado delas, e o registro completo é a auditoria (fase 11).
4. Desfazer a remessa é só do administrador. O PDF anterior e o número do SEI ficam guardados.
5. O SEI pode ser corrigido depois sem destravar a escala.
6. O dia-limite é regra da unidade, com padrão 5.
7. A vista de cima fica em Escalas da corporação, que já lista as escalas do mês por unidade, com o estado e o filtro da unidade e das de baixo, e não numa tela nova. A escala em rascunho não entra na conta.
8. O número do SEI não vai impresso no PDF e mora em `escala_remessa`. Corrigi-lo, remessar e desfazer não marcam os PDFs como "desatualizado".

## O que fica para quem constrói

- Onde mora a função que diz "o mês terminou": ela calcula o fim do último turno com alocação, com a hora de Recife, e com o relógio injetável para o teste, como `hojeRecife()`.
- A frase exata de cada recusa, no padrão dos `MSG_*` de `estado.ts`.
- Como a folha final se desenha em `folha.ts`, usando os blocos que já existem (`parte`, tabela).
- O custo da leitura das permutas e do registro: uma consulta cada, filtrada por escala, unidade e mês.

## Entregas

| Entrega | O que traz | Migração |
|---|---|---|
| 6.273 | Remessar (botão, confirmação, trava, SEI, PDF "Escala executada" com a folha final, desfazer pelo administrador), na ordinária e na dos oficiais | 0120 |
| 6.274 | A vista de cima em Escalas da corporação: "Remessadas: N de M · faltam K" e o filtro "Só as que faltam remessar" | — |
| 6.275 | Exportar e importar as alocações da escala em .xlsx (sem plano: pede modelagem própria) | — |
