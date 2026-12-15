# Roadmap — Migração do Sistema de Escalas 2º GB

16/11/2026 · aprovado em 16/11/2026 · reorganizado e sintetizado em 20/11/2026

**Objetivo:** levar o sistema do protótipo em Apps Script + Sheets para uma aplicação própria (banco, API, site), primeiro num ambiente de teste com cerca de 5 escalantes e depois no servidor do Estado.

**O sistema** se chama "Sistema de Gestão - 2º GB" e tem três módulos: Confecção de escalas (fases 3, 4 e 8 em diante), Pecúlio do 2º GB (fase 5) e Visualização de escalas (fase 7). Como ele é pensado: `docs/superpowers/specs/2026-11-16-migracao-design.md`.

**Como ler:**
- Este documento é só o mapa: a ordem das fases, a situação de cada entrega e onde está cada coisa.
- O porquê de cada decisão está em `docs/decisoes.md`.
- Cada fase tem um plano de tarefas, escrito por entrega, só quando ela está para começar. Plano pedido pelo usuário vai direto ao GitHub e é mesclado; vai para a execução só quando o usuário mandar (Sonnet executa, Opus revisa).
- Ao terminar uma entrega, a DESENVOLVIMENTO envia o branch; a PLANEJAMENTO abre o PR, mescla e avisa a VALIDAÇÃO, que monta os testes de navegador para o usuário.
- Não há datas: a ordem importa mais que o prazo.

## Princípios

- **O protótipo é o laboratório de regras.** Regra nova ou complexa é validada na sandbox antes de ir para o sistema novo.
- **As regras têm um teste só para os dois sistemas.** Uma regra está portada quando passa nos mesmos casos (`casos/`).
- **Tudo deve ir para o servidor do Estado sem retrabalho.** Postgres padrão, sem recurso exclusivo de fornecedor.
- **A auditoria existe desde o primeiro dia.** O banco grava as alterações desde a fase 1; a tela de Histórico vem na fase 11.
- **Dados reais só com decisão explícita.** O tratamento de dados pessoais é a D7 do design.
- **A validação não trava o roadmap.** Cada entrega é validada na sandbox pela sessão de VALIDAÇÃO enquanto a programação segue. Mesclada não quer dizer validada.
- **O retorno da validação vai para frente:** vira uma entrega nova no fim da fase em andamento; nunca reabre uma fase passada nem passa na frente do que já está previsto.

## Visão geral

| Fase | Entrega | Quem usa | Situação |
|---|---|---|---|
| 0. Decisões e especificação | Design aprovado (D1 a D7), esquema do banco e telas | Você | concluída |
| 1. Fundação | Banco, API e site no ar, com login e auditoria | Você | concluída |
| 2. Motor de regras | Regras do protótipo portadas, com os casos passando | Você | concluída |
| 3. Cadastros | Todas as telas de cadastro, com importação da planilha | Você e os escalantes | concluída |
| Revisões antes da fase 4 | Pendências, testes com pessoas e revisão de código | Você e alguns usuários | concluídas |
| 4. Montagem da escala | Montar e conferir a escala do mês à mão, nas telas de trabalho | Você e os escalantes | concluída |
| 5. Pecúlio | A base de militares do 2º GB inteiro e o módulo Pecúlio | Você e a administração do GB | concluída |
| 6.211 | A cota reconhece o serviço fixo pelo nome (URGENTE; defeito do piloto em 15/12, pela DEPURAÇÃO: na 2ª SB o JES de janeiro não se lança porque a cota está no JES da DInter/1 e a escala usa o de CBMPE). Decisão do usuário, opção A (15/12): nas contas de cota, os fixos de mesmo nome da unidade e das de cima contam como o mesmo; o de outra unidade fora da cadeia nunca. Sem migração | Plano pronto: [2026-12-15-fase6-211-cota-reconhece-o-fixo-pelo-nome.md](2026-12-15-fase6-211-cota-reconhece-o-fixo-pelo-nome.md) |
| 6.210 | O registro de ocorrências do 2º GB, módulo novo migrado do AppSheet (ideia `docs/ideias/ocorrencias.md`, modelada com o usuário em 14/12 pela CONCEPÇÃO): o despachante pela escala, o empenho da guarnição do dia, a linha do tempo do andamento, os horários por guarnição, o painel diário, a taxonomia e os motivos como catálogos, o endereço e o mapa (Google Maps), o Espelho do Mapa e o relatório de incêndios florestais, a fila sem sinal. Em etapas: 6.210.1 o ciclo da ocorrência com o despachante, as guarnições pela escala, o painel, o endereço e o mapa; 6.210.2 o Espelho e o relatório de incêndios florestais; 6.210.3 a fila sem sinal. Espera: os mockups da DESIGN (recebeu o documento), a conta do Google Cloud da unidade (do usuário) e a confirmação das duas escolhas da CONCEPÇÃO | Sem plano; espera os mockups |
| 6.208 | O tema da conta: Padrão e Escuro (item 195, mockup aprovado pelo usuário em 15/12): a escolha nas Preferências, da conta, em todo aparelho; as cores escuras das telas internas; PDF sempre claro, Destaques e a animação de entrada sempre escuros. Migração 0108 | Plano pronto: [2026-12-14-fase6-208-tema-escuro.md](2026-12-14-fase6-208-tema-escuro.md); com a DESENVOLVIMENTO |
| 6.208.1 | A tela inicial clara e a opção Claro (item 195). Sem migração; depois da 6.208 | Plano pronto: [2026-12-14-fase6-208-1-tela-inicial-clara.md](2026-12-14-fase6-208-1-tela-inicial-clara.md) |
| 6.210.1 | Ocorrências: o modelo, os cadastros e o ciclo na API (migração 0109) | Plano pronto: [2026-12-14-fase6-210-1-ocorrencias-modelo-e-ciclo.md](2026-12-14-fase6-210-1-ocorrencias-modelo-e-ciclo.md); pronta no #706, recebendo dois acertos |
| 6.210.2 | Ocorrências: as telas do serviço (o despachante, o celular do chefe, os formulários, as guarnições do dia; o menu do módulo) | Plano pronto: [2026-12-14-fase6-210-2-ocorrencias-telas-do-servico.md](2026-12-14-fase6-210-2-ocorrencias-telas-do-servico.md); com a DESENVOLVIMENTO 2 |
| 6.210.3 | Ocorrências: o endereço e o mapa (Google Maps; sem a chave da conta da unidade, o estado "sem mapa") | Plano pronto: [2026-12-14-fase6-210-3-ocorrencias-endereco-e-mapa.md](2026-12-14-fase6-210-3-ocorrencias-endereco-e-mapa.md) |
| 6.210.4 | Ocorrências: a Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais | Plano pronto: [2026-12-14-fase6-210-4-ocorrencias-tabela-espelho-e-incendios.md](2026-12-14-fase6-210-4-ocorrencias-tabela-espelho-e-incendios.md) |
| 6. Usuários e módulos | Tipos de usuário, contas, acesso por lotação, tela inicial | Todos os militares | concluída |
| 7. Visualização de escalas | Estados da escala (prévia, publicada, retificada), Minha escala, próprio voluntariado | Todos os militares | concluída; recebe as melhorias vistas no piloto |
| 8. Primeiro mês real | Distribuições automáticas, documento e o piloto | ~5 escalantes (piloto 1ª SB) | **em andamento** (o piloto de dezembro) |
| 9. Operação diária | Efetivo por dia na operação, permutas (com a linha do tempo, o comparativo e a busca de quem troca), escala executada | Escalantes | planejada |
| 10. Regras novas | Regras validadas no laboratório e a tela de Ajuda | Escalantes | planejada |
| 11. Institucionalização | Níveis acima do GB, Histórico, servidor do Estado | Corporação | planejada |

## Fases concluídas

As fases 0 a 5, a fundação da refatoração da interface, a fase 7 e as entregas da fase 6 que já estão em produção estão no [histórico](2026-11-16-roadmap-historico.md), com a situação de cada uma.

## Fase 6 — Usuários e módulos · entregas em aberto

Design: `docs/superpowers/specs/2026-11-21-usuarios-e-modulos-design.md`. Plano: `docs/superpowers/plans/2026-11-21-fase6-usuarios-e-modulos.md`.

| Entrega | O que traz | Situação |
|---|---|---|
| 6.82 | Escala dos oficiais por todos os serviços cadastrados nela, cada um com a própria cota (o código deixa de achar o JES pelo nome, `oficiais/leitura.ts:70`) | o "Adicionar serviço" pela vaga virou a 6.82.1 (em produção desde 11/12, #599); o resto foi à VALIDAÇÃO em 13/12 para a modelagem, com duas decisões do usuário: o serviço do saldo é marcado no cadastro da escala, e a tela da escala dos oficiais é refeita inteira; sem plano até a modelagem voltar |
| 6.102 | Tela inicial v4, partes 6 a 10 (spec `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`; as partes 1 a 5 estão em produção, e a linha completa está no [histórico](2026-11-16-roadmap-historico.md)): 6, gestão à vista; 7, mapa e "Ver no mapa"; 8, últimas pesquisas e busca de escalas e documentos; 9, botão com peso, som e vibração; 10, a ordem da chegada pela animação do login | partes 6 a 10 com plano (10/12): 6.102.6 gestão à vista, 6.102.7 mapa das unidades (migração), 6.102.8 busca unificada (depois da 6.161), 6.102.9 som e vibração da pessoa (migração) e 6.102.10 ordem da chegada; a 6.102.7 em produção desde 11/12 (#593, migração 0092 aplicada; no histórico); a 6.102.8 em produção desde 12/12 (#616; no histórico); a 6.102.6 em produção desde 12/12 (#618; no histórico); a 6.102.9 em produção desde 12/12 (#621, migração 0095 aplicada; no histórico); a 6.102.10 em produção desde 12/12 (#626; no histórico). As partes 6 a 10 estão todas no ar. **Perguntas ao usuário (12/12, da 6.102.8):** limpar as últimas pesquisas ao sair (computador compartilhado do quartel)? não guardar as últimas no Laboratório? no celular, o texto do campo é cortado em "…documento ou" (o mockup quebra em duas linhas). **Perguntas ao usuário (12/12, da 6.102.6):** fora do Laboratório não há instrução, e o número da instrução fica fixo ("—" para o gestor, "0 instruções para ler" para o militar): deixar, esconder ou trocar o número? "De serviço hoje" conta quem sai e quem entra às 08:00 num turno de 24 h, o Expediente sem escala e as escalas em rascunho (a lista do adjunto de dia, como o plano manda); deve ser "quem está de serviço agora"? **Perguntas ao usuário (12/12, da 6.102.9):** a marca de quem já tinha ligado o som fica no navegador, e não na conta, então num computador compartilhado quem entra primeiro depois do deploy herda "ligado" (acontece uma vez por navegador); o clique soa em todo botão com peso do sistema, ou só na tela inicial? O texto das Preferências ainda fala só do encaixe e do abrir; o timbre e a vibração seguem o plano, e não o mockup: o usuário precisa ouvir. **Pergunta ao usuário (11/12, da revisão da 6.102.7):** a seção sem endereço próprio não pode ter posição e por isso nunca aparece como "A sua unidade" no mapa (é o que o plano pedia). Opções: (a) deixar como está; (b) permitir a posição sem endereço próprio; (c) destacar a unidade de cima mais próxima que tem posição, com "a sua unidade fica no 2º GB". A DESENVOLVIMENTO e a PLANEJAMENTO recomendam (c): não pede cadastro novo |

**A fila agora** (14/12/2026; o usuário saiu à tarde: "cuida da pipeline e crie/implemente o máximo de planos possíveis", com as duas sessões de desenvolvimento em paralelo):

**A fila agora** (15/12/2026, madrugada; o usuário fora desde 14/12 à noite: "cuide da pipeline. implemente todas os planos e tbm pode fazer pequenos ajustes"):

1. **6.210.1** Ocorrências, o modelo e o ciclo (migração 0109): pronta no #706; a DESENVOLVIMENTO faz dois acertos (a guarnição presa como Empenhada depois das 08h; o chefe lê as outras do dia sem os dados das vítimas, provisório até o usuário).
2. **6.208** O tema da conta, Padrão e Escuro (migração 0108): com a DESENVOLVIMENTO.
3. **6.210.2** Ocorrências, as telas do serviço: com a DESENVOLVIMENTO 2, a partir do contrato da 6.210.1.
4. **6.208.1**, **6.210.3** e **6.210.4**: planos prontos, em seguida.

Em produção em 15/12: a 6.204 (#701, migração 0107), a 6.205 (#700: as Instruções e o Quiz no real), a 6.206 (#704) e a 6.207 (#703).

Em produção em 14/12: a 6.188 (#677), a 6.189 (#678), a 6.191 (#679, migração 0104), a 6.195 (#682), a 6.194 (#680) a 6.192 (#683, migração 0105), a 6.193 (#685, migração 0106), a 6.196 (#686), a 6.198 (#687), a 6.197 (#688), a 6.199 (#689), a 6.201 (#690), a 6.200 (#691), a 6.203 (#693) e a 6.202 (#694).

A 6.190 (o teste da permuta sempre no mesmo mês, que travava a CI de 14 a 17/12) está em produção desde 14/12 (#670).

A ordem da fila é da PLANEJAMENTO: primeiro o que mexe na escala do mês (o piloto), depois as telas da 6.102. Ordem do usuário (11/12): depois da 6.161.4, que já estava com a DESENVOLVIMENTO e quase pronta, vêm a 6.173, a 6.174, a 6.174.1 e a 6.175, nesta ordem; depois, as telas da 6.102.

Fora da pipeline: o resto da 6.82 (com a VALIDAÇÃO, na modelagem da tela dos oficiais refeita e do serviço do saldo marcado no cadastro da escala).

**Pergunta de regra ao usuário (11/12, da 6.163.1):** na Grade de cima (6.121), que lança na unidade dela, o aviso "mais antigo que o graduado de dia" procura o graduado de dia entre os escalados da unidade da rota. Com a função herdada e o graduado de dia escalado na seção, o aviso não sai. Recomendação da PLANEJAMENTO: procurar o graduado de dia na unidade onde a função dele é escalada (a seção que herda), além da unidade da rota. Fica como está até o usuário decidir.

**A fila de 7/12** (entregue; cada entrega só começou quando o usuário mandou):

- **6.127**, **6.129**, **6.128**, **6.124**, **6.133**, **6.134**, **6.137**, **6.130**, **6.138**, **6.135**, **6.131**, **6.136**, **6.139** e **6.117**: em produção (#490, #494, #499, #501, #503, #505, #507, #511, #513, #515, #517, #520, #524 e #527), já no histórico.

A fila de 8/12 está entregue: da 6.140.1 à 6.132, tudo em produção. Em 8/12, à noite, o usuário ligou a pipeline: 6.143 (em produção, #550), 6.145 (em produção, #552), 6.146 (em produção, #554), 6.144 (em produção, #556) e 6.100 (em produção, #559), uma por vez; depois, a 6.147 (em produção, #561). Pipeline parada pelo usuário em 9/12, depois da 6.147. **Pipeline religada pelo usuário em 10/12**, uma entrega por vez: 6.158 (em produção, #567), 6.163 (em produção, #570), 6.162 (em produção, #573), 6.160 (em produção, #575), 6.159 (em produção, #579), 6.161 (em produção, #581), 6.161.2 (em produção, #585), 6.161.3 (em produção, #588), 6.108 (em produção, #591), 6.102.7 (em produção, #593), 6.160.1 (em produção, #595), 6.163.1 (em produção, #597), 6.82.1 (em produção, #599), 6.161.4 (em produção, #604), 6.173 (em produção, #607), 6.174 (em produção, #609), 6.174.1 (em produção, #612), 6.175 (em produção, #614), 6.102.8 (em produção, #616), 6.102.6 (em produção, #618), 6.102.9 (em produção, #621), 6.177 (em produção, #624), 6.102.10 (em produção, #626), 6.175.1 (em produção, #628), 6.176 (em produção, #632), 6.179 (em produção, #634), 6.178 (em produção, #637), 6.179.1 (em produção, #639), 6.180 (em produção, #645), 6.181 (em produção, #649), 6.178.1 (em produção, #653), 6.182 (em produção, #655), 6.183.1 (em produção, #657), 6.161.1 (em produção, #658), 6.184 (em produção, #660), 6.183 e 6.182.1 (em curso, nas duas sessões de desenvolvimento), e depois a fila acima. Antes: 6.159 (depois da 6.158) e 6.161 (depois da 6.158 e da 6.160; sem a Task 5, que espera a decisão do comandante com a DOMÍNIO). **Pipeline religada pelo usuário em 8/12:** a fila inteira foi à DESENVOLVIMENTO, uma entrega por vez. Em 8/12 o usuário mandou as 6.140 à frente (elas deviam ter vindo logo depois da 6.139); a 6.120 ficou pausada na branch dela, sem PR.

1. **6.140.1**, **6.140.2** e **6.140.3** A Minha escala refeita, o mural e o game feel (item 157). As três em produção desde 8/12 (#530, #532, #534).
2. **6.141** e **6.142** A escala dos oficiais no ciclo das escalas e pela publicação. As duas em produção desde 8/12 (#536, #539).
3. **6.120** e **6.119** Em produção desde 8/12 (#541, #543).
4. **6.132** O esquema do banco explicado. Em produção desde 8/12 (#544).

Pipeline ligada pelo usuário na madrugada de 7/12: os itens decididos da VALIDAÇÃO (138, 139, 153, 154, 23, 144, 35, 150, 155, 151 e 31) viraram as entregas 6.133 a 6.137 e entraram depois da 6.124, pelo peso no piloto de dezembro. O item 30 (barra de saldo do Adm) e os itens 147, 148 e 152 ainda não foram decididos.

**Itens decididos em 9/12 (pool da VALIDAÇÃO, 158 a 163):** todos com plano (`2026-12-09-fase6-158` a `-163`) e na fila da pipeline religada em 10/12, na ordem 6.158 (em produção desde 10/12, #567), 6.163 (em produção desde 10/12, #570), 6.162 (em produção desde 10/12, #573), 6.160 (em produção desde 10/12, #575), 6.159 (em produção desde 10/12, #579) e 6.161 (em produção desde 10/12, #581; sem a Task 5, que virou a 6.161.1). A matrícula fica no cartão do Efetivo do dia (decisão do usuário, 9/12). **Resto da 6.163, para uma entrega depois:** o aviso de "mais antigo que o graduado de dia" faz umas 8 consultas a cada lançamento, inclusive no lote (dá para cortar quase metade); lançar um serviço sem escala pelo painel da Grade não dá o aviso (a decisão 4 do usuário diz "em qualquer serviço"); o lote da Grade não tem teste do site para o aviso; e o tom de atenção novo do aviso de resposta pode ser revisto pela DESIGN. Pendentes do usuário na 6.161: o lugar do nome e do posto do comandante (estrutura, com a DOMÍNIO; a Task 5 virou a 6.161.1), quem são os "militares da escala" na lista do fim do documento (proposta do plano, entregue assim: os candidatos do mês; na escala dos oficiais ela mostra os praças como não escalados), a matrícula de todo o efetivo no PDF da escala do mês (o plano e o mockup pedem a coluna) e o "Dias no documento" de cada guarnição no efetivo do dia (decisão da PLANEJAMENTO, entregue assim: o da escala dela).

Esperam o usuário: a 6.100 (o desenho do DOMÍNIO), a 6.102 (partes 6 a 10, a ordem de execução), o resto da 6.82 e a 6.161.1 (o nome e o posto do comandante, com a DOMÍNIO). A 6.113 e a 6.116 tiveram as decisões resolvidas em 6/12. A 6.122 não espera mais nada: o item 141 resolveu o que faltava (6/12). Os números das migrações não impõem ordem: cada plano manda usar o próximo número livre.

## Fase 8 — Primeiro mês real · em andamento

**Onde estamos (28/11/2026, observação do usuário):** a fase 8 está em andamento: a escala do mês é feita na prática, no piloto. As entregas de agora são melhorias da fase 7, vistas ao fazer a escala de verdade. Elas seguem a numeração 6.x da tabela da fase 6 (6.76 em diante), para não mudar o que já foi enviado.

- **Distribuições automáticas:** JES num dia ou período escolhido pelo chefe, o expediente do Adm em todo dia útil (os saldos são à mão, 24/11), operações pelas cotas e buracos do Pronto. O motor já tem `distribuirCotas` e `distribuirAdm`; falta ligá-los às vagas, no padrão da pré-escala do Pronto.
- **Gerar documento:** modelos de impressão em Configurações, a escala em .xlsx a partir do modelo e o histórico dos documentos.
- **O mesmo modelo de guarnição mais de uma vez no dia.**
- **Otimizar o painel do dia** da Grade geral: 42 consultas com uma escala e três faixas, e cresce com cada faixa.
- **Escala por militar:** decidida em 3/12 (ideia `docs/ideias/linha-do-tempo-e-permutas.md`). O uso principal é a permuta, como a hipótese dizia, e por isso ela foi para a fase 9, junto com as permutas.
- **Piloto na 1ª SB:** dezembro de 2026, em paralelo com as planilhas, **só à mão**: saber se o sistema faz a escala como hoje se faz (24/11). A automação fica para uma rodada seguinte.

**A decidir:**
- distribuições: onde se configura a ordem dos buracos do Pronto; o saldo que não cabe; se a cota limita as vagas; se a compulsória (RN-41, RN-43) entra já;
- documento: o modelo atual de impressão; só o Ordinário ou também as operações;
- `ADM_CUMPRE_CARGA` existe em Configurações, mas nada o lê (age como desligado, como na RN-17). Sem prioridade (P-34): um parâmetro para "cumpre 160h mas pode tirar PJES no expediente".
- A "prioridade" da cota ordena as operações na distribuição, sem regra no catálogo; talvez o campo saia (P-35, sem prioridade).

**Pendências técnicas para as distribuições** (achadas na revisão 3):
- `distribuirAdm` ignora as remoções quando a entrada vem sem `servico`;
- `turnosPadraoExigidos` não pede o B de D+1 num turno noturno de 24h;
- nomes de serviço e turno são comparados ora normalizados, ora pelo texto exato.

## Fase 9 — Operação diária · planejada

- Efetivo por dia na operação: operações do período das 08h de D às 08h de D+1, motoristas de serviço, presença e impressão.
- Permutas registradas (a Grade geral já trata a troca entre dois ordinários como permuta).
- **Linha do tempo, comparativo e busca de quem troca** (área pessoal; ideia `docs/ideias/linha-do-tempo-e-permutas.md`, decisões do usuário de 3/12). É a antiga "Escala por militar" (fase 8) somada à "Busca por permutantes".
  - **Linha do tempo:** a Minha escala vira uma linha do tempo. Os serviços aparecem em blocos proporcionais à duração, a folga é o espaço vazio e a cor é a do serviço.
  - **Comparativo:** com "Comparar com…", até 8 militares de qualquer unidade ficam empilhados no mesmo eixo de horas, um mês por vez. Mostra só as escalas publicadas e retificadas, sem afastamentos. Quando o colega é da mesma seção, os blocos dele que trocam com os meus ganham uma marca. Nada fica salvo no servidor.
  - **Busca de quem troca:** o militar escolhe um serviço seu e o sistema lista os colegas da seção que formam um par válido. Aparece só quem cabe. "Pedir permuta" abre o pedido da 6.86 já preenchido.
  - **Para o plano:** não há tabela nova. A busca usa a mesma regra da validação de `apps/api/src/permutas/permutas.ts`, num lugar só, para a lista nunca oferecer um par que o pedido recusa. O peso da busca (um serviço contra todos os da seção no mês) se decide no plano. A regra do voluntário segue a 6.105 (tipo PJES).
  - **Mockup:** a linha do tempo e o comparativo são telas novas. A DESIGN desenha quando o usuário falar com ela.
- Escala executada: gerar e enviar até o dia 5 do mês seguinte.
- **Remessar a escala** (estado "remessada", criado na 7.3.1): o botão que envia a escala cumprida aos superiores, para comprovar carga horária ou cotas; depois dele só o administrador altera. Na escala dos oficiais, a remessa precisa chamar `aoMudarEstadoDosOficiais(..., 'remessada')` (6.142), senão o saldo do mês nunca encerra.

**Entrega:** o escalante passa o mês inteiro no sistema, do dia 1 ao envio da escala executada.

## Fase 10 — Regras novas · planejada

- Regras validadas no laboratório, na ordem em que forem aprovadas: operações por função (B38/RN-81), equilíbrio de situações boas e ruins na compulsória (RN-43), causas de não ativação.
- A ajuda distribuída pelas telas, onde for necessária (não há tela de Ajuda), incluindo o roteiro do mês.
- A importação do Google Forms saiu do roadmap; volta só se o voluntariado marcado pelo próprio militar (fase 7) não pegar.

## Fase 11 — Institucionalização · planejada

- Estrutura acima do GB (CBMPE › DGO › Diretorias › GB), com o seletor de unidade.
- Escalas, guarnições e cotas em qualquer nível.
- Acesso por unidade acima do GB, com um gestor por nível.
- Tela de Histórico, sobre a auditoria que existe desde a fase 1 (fora do trilho do módulo de escala; o lugar se decide na fase 11).
- Antiguidade acima do GB, pelos almanaques.
- Servidor do Estado: cópia do banco, implantação, retirada do ambiente de teste. CPF e data de nascimento entram aqui (D7).

## Missões paralelas

Entregas fora das fases, numeradas P1, P2…: usam os dados do projeto, mas não mudam a ordem do roadmap.

| Entrega | O que traz | Situação |
|---|---|---|
| P1.1 | Quadros QOC, QOA e QBMG no banco; o quadro na ficha | mesclada (#94), migração 0026 aplicada no teste |
| P1.2 | Escala dos oficiais: motor, tabelas e API, com o serviço cadastrado | mesclada (#99), migração 0027 aplicada no teste |
| P1.4 | Só o QBMG nas outras telas de escala | mesclada (#101) |
| P1.3 | Escala dos oficiais: telas (escala do mês, saldo, regras), dia e noite só por cor | mesclada (#102) |
| P1.5 | Quem participa da rodada (o gestor escolhe entre os elegíveis) | mesclada (#125) |

Design: `docs/superpowers/specs/2026-11-22-escala-dos-oficiais-design.md`. Plano: `docs/superpowers/plans/2026-11-22-p1-escala-dos-oficiais.md`.

## Pendências conhecidas

Ficam em [`docs/pendencias.md`](../../pendencias.md) desde 24/11/2026: achadas nas revisões e nas validações, saem de lá quando viram entrega mesclada.

## Fluxo de uma regra nova

1. A regra é catalogada (RN-XX) pela DOCUMENTAÇÃO; a ideia nova que muda o domínio passa antes pela CONCEPÇÃO e pela PLANEJAMENTO (ver `CLAUDE.md`).
2. É prototipada no Apps Script e validada na sandbox pelo usuário.
3. Os casos validados viram casos compartilhados: `pnpm casos:gravar` e conferir o `git diff casos`.
4. O motor (`pacotes/dominio`) é ajustado até passar nos mesmos casos (`pnpm --filter dominio test`).
5. PR, revisão e merge com a anuência do usuário.

## Riscos

- **As telas da escala são a parte mais cara.** Por isso começaram só com o motor e os cadastros prontos.
- **Os dois sistemas podem divergir.** Os casos compartilhados são a defesa: nenhuma regra é portada sem eles.
- **Ambiente de teste gratuito:** pausa por inatividade e limites do plano (D2).
- **Dados pessoais numa nuvem comercial durante o teste:** desde 22/11/2026 (D7 revista), CPF, nascimento e endereço no banco de teste.
- **O Pecúlio aumenta o escopo de uma seção para o GB inteiro:** 184 militares em nove lotações; o acesso por lotação (fase 6) precisa estar certo antes de o militar comum entrar.
- **A Grade geral não foi validada com o militar comum:** desde a 6.1, a sandbox pode ter auxiliar, gestor e militar comum (senha provisória); falta a VALIDAÇÃO refazer esses testes.
