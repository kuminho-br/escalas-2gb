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
| 6.82 | Escala dos oficiais por todos os serviços cadastrados nela, cada um com a própria cota (o código deixa de achar o JES pelo nome, `oficiais/leitura.ts:70`); "Adicionar serviço" guarda a vaga pela guarnição e função, e não pela posição na lista | devolvida à VALIDAÇÃO em 29/11 (pedido do usuário): sem plano até fechar o desenho da tela dos oficiais com N serviços e a decisão do saldo; o "Adicionar serviço" pela vaga pode sair antes, sozinho |
| 6.100 | Gestor delegado (decisão 21 da ideia da herança, 1/12): o gestor dá poderes de gestor a um auxiliar administrativo, com início e fim opcional, como os níveis de acesso | sem plano; espera o desenho do DOMÍNIO nos níveis de acesso; independe da 6.98 |
| 6.102 | Tela inicial v4, partes 6 a 10 (spec `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`; as partes 1 a 5 estão em produção, e a linha completa está no [histórico](2026-11-16-roadmap-historico.md)): 6, gestão à vista; 7, mapa e "Ver no mapa"; 8, últimas pesquisas e busca de escalas e documentos; 9, botão com peso, som e vibração; 10, a ordem da chegada pela animação do login | partes 6 a 10 esperam ordem do usuário |
| 6.108 | Raio-x da regra "PJES antes do Pronto ou do Saldo" (grupo N, itens 89 e 88; pool da VALIDAÇÃO, decisões do usuário de 2 e 3/12): análise da PLANEJAMENTO, que volta ao usuário (a lista exata dos serviços a que a emenda se aplica e a descrição do parâmetro `PERMITIR_PJES_ANTES_DO_PRONTO`); o dado já gravado que fere a regra fica em vermelho, sem apagar nada (no passado como registro; no mês atual e no futuro para o usuário ver se ainda dá para retificar). **Raio-x (PLANEJAMENTO, 3/12):** (1) a emenda proibida vale de todo serviço do tipo PJES para todo serviço do tipo ordinário, menos o Expediente (pelo nome): Pronto, Saldo e qualquer outro ordinário que a unidade cadastrar (`horarios.ts:42`); a descrição do parâmetro diz só "Pronto ou Saldo". (2) O dado já gravado já fica em vermelho hoje: o choque é calculado na leitura (`detectarChoques`, tipo `emenda`), em qualquer unidade, e a Grade desenha o contorno vermelho (6.83), também na escala dos oficiais; nada é apagado. Então o item 88 já está atendido e não há entrega. Volta ao usuário só a escolha do item 89: mudar o texto do parâmetro para "Permitir PJES antes de um serviço ordinário (Pronto, Saldo e outros, menos o Expediente)?" (recomendação: vale pelo tipo, como a 6.105) ou restringir o código ao Pronto e ao Saldo | análise feita; espera a escolha do usuário (item 89) |
| 6.113 | Tela inicial: um só Pecúlio e Meu voluntariado (grupo O, itens 126 e 132; pool da VALIDAÇÃO, decisões do usuário de 2 e 3/12): uma carta "Pecúlio Digital" com Pecúlio da unidade, Pecúlio Geral e Aniversários, somando os acessos contados; "Meu voluntariado" vira carta própria para todo militar e sai de Visualização de Escalas | plano `2026-12-03-fase6-113-cartas-da-inicial.md`, **em produção (6/12, #456), migração 0079 aplicada.** Decisões da DESENVOLVIMENTO para o usuário (recomendação: manter as três): a foto do quartel na carta do Pecúlio para todos; uma situação só, "Contatos e dados dos militares"; Meu voluntariado logo depois da Visualização na ordem padrão. Os acessos do Meu voluntariado dentro da Visualização ficaram com a Visualização. Menores adiados: a spec da tela inicial v4 (linhas 207–209 e 217) ainda descreve duas cartas de Pecúlio; faltam o teste da barreira de /meu-voluntariado para conta sem militar e o do clique de quem cuida do Pecúlio |
| 6.116 | Pedido de atualização da própria ficha (grupo Q, item 134; pool da VALIDAÇÃO, decisões do usuário de 2 e 3/12): "Pedir atualização" em Minha ficha; a tela "Atualizações pedidas" no Pecúlio, campo a campo, com aprovação, recusa com motivo e a configuração das seções que o militar edita (por unidade, descendo pela hierarquia); aprova quem tem o Pecúlio na unidade do militar ou acima | plano `2026-12-03-fase6-116-pedido-de-atualizacao.md`, migração 0081; **em produção** desde 6/12 (#462, 0081 aplicada). Decisões da DESENVOLVIMENTO: a Identificação do pedido tem o nome completo, o nome de guerra e o sexo (posto, antiguidade, função e abono vêm de boletim); os Dados pessoais têm o nascimento, o CPF, o RG funcional e o endereço; as Habilitações têm motorista e CNH; o Comportamento não entra; um "Pedir atualização" por seção; CPF ou e-mail de outro militar só é barrado na aprovação; o telefone de Minha ficha virou pedido. O usuário decide: remover o `PATCH /eu/telefone`, que ainda grava sem aprovação (recomendo remover), e se quem só tem o Pecúlio aprova motorista e CNH (recomendo manter, pela decisão de 3/12). Menores adiados: o pedido de quem está sem lotação hoje não entra em fila nenhuma; os editores guardam o estado só ao montar; aprovar não atualiza a ficha aberta em outras telas; depois de Recusar o foco não vai ao motivo |
| 6.117 | Instrução do dia, segunda volta (grupo R, itens 77 a 80; pool da VALIDAÇÃO, decisões do usuário de 2 e 3/12; só no Laboratório): fora da gestão, registrar só no próprio dia; o adjunto pré-marcado inclui quem cobre a função por acúmulo; "Registrar a instrução de hoje" no menu de quem está de serviço; "Ainda não leram" com os 10 primeiros e "Ver todos" | plano `2026-12-03-fase6-117-instrucao-segunda-volta.md`, sem migração; na fila da pipeline |
| 6.119 | Meus serviços mostra o serviço sem escala (retorno da DESENVOLVIMENTO na 6.106, 4/12): o militar vê em "Meus serviços" as alocações de serviço marcado "Não usa escala nem guarnição" (o sobreaviso, por exemplo), menos o Expediente. A permuta desses serviços espera a decisão do usuário | plano `2026-12-05-fase6-119-servico-sem-escala-na-minha-escala.md`, sem migração; também nos próximos serviços da tela inicial; o serviço sem escala aparece desde o lançamento, com "Sem escala" no lugar da escala e sem etiqueta de estado. Decisão leve minha (o usuário confirma): sem "Pedir permuta" nesses serviços até ele decidir se entram em permuta; na fila depois da 6.120 |
| 6.120 | Cabeçalho da Grade no tablet (retorno da DESENVOLVIMENTO na 6.111, 5/12): a 768 px, numa unidade com unidades abaixo, o cabeçalho da Grade transborda 82 px para o lado; ele passa a caber na largura, quebrando em duas linhas se preciso. Já acontecia antes da 6.111. E no Escolher militar o choque com um serviço sem escala sai "(, 1ª SB)", com a escala vazia (vem da 6.106, visto na 6.112): a frase passa a sair sem a escala. E a 768 px as migalhas do alto passam por cima do menu da conta (visto na 6.121) | plano `2026-12-05-fase6-120-grade-no-tablet.md`, só site, sem migração; a medida é a página não rolar para o lado em 390, 768, 1024 e 1440 px; as migalhas encolhem e o menu da conta fica inteiro; na fila depois da 6.117 |
| 6.124 | Refatoração do módulo Estrutura (pool da VALIDAÇÃO, item 1, decisões do usuário de 6/12): a árvore abre recolhida (só o caminho até a unidade do cabeçalho); uma planilha só para baixar e carregar, com prévia e erro linha a linha, e a posição pelo CAMINHO MÍNIMO (o rótulo da lotação, incluindo a própria unidade; sem coluna de unidade de cima); mover uma unidade é a linha que muda o caminho mínimo; RN-134 vira diretriz de modelagem (a DOMÍNIO valida a redação); o código do tipo de unidade fica, por enquanto (confirmado pelo usuário em 6/12) | plano `2026-12-06-fase6-124-refatoracao-da-estrutura.md`, sem migração; enviada à DESENVOLVIMENTO em 6/12, para começar depois da 6.127 |
| 6.127 | Minha ficha e "Atualizações pedidas", refatoração (pool da VALIDAÇÃO, item 146, retorno da 6.116, escolhas 1A, 2B e 3C aprovadas com a DESIGN em 6/12): a ficha abre para consulta e "Editar" libera uma seção por vez; duas colunas ("O que você pode pedir" e "Só consulta"); o valor pedido no lugar, com selo; "Em análise por…" com Assumir e Largar por campo; "Ciente" por campo (o aviso da tela inicial fica até o último); a fila por campo; "Exportar ficha em PDF" (vista de impressão A4). O item 144 (quem decide motorista e CNH) segue aberto, sem bloquear | plano `2026-12-06-fase6-127-minha-ficha-refatoracao.md`, migração 0083; mockup `docs/telas/refatoracao/minha-ficha/index.html`; na DESENVOLVIMENTO desde 6/12 (o usuário a passou à frente da 6.117) |
| 6.128 | Links da unidade na tela inicial (decisão do usuário de 6/12, trazida pela DEPURAÇÃO): ao lado de "Meus links" (6.102.3), os "Links da unidade", públicos, descendo na hierarquia como os avisos, sem opção de esconder; cadastram o gestor e os auxiliares pela hierarquia e pela competência; limite de 20 por unidade; auditoria | plano `2026-12-06-fase6-128-links-da-unidade.md`, migração 0084; na fila; sem mockup: reaproveita o desenho de hoje da faixa (decisão do usuário de 6/12) |
| 6.129 | RN-03 nos dois sentidos, o Adm não tira Pronto (texto da DOMÍNIO aprovado pelo usuário em 6/12, PR #481; caso de origem rastreado pelo SAC): o motor ganha a violação "Pronto com militar do Adm"; a escolha, a gravação, a troca, a permuta e o lote recusam com "Adm não tira Pronto"; trava a alocação, não o fechamento; o Adm já lançado no Pronto fica marcado, sem apagar; os casos gravados não mudam; sai o que a 6.71 deixou do Adm candidato ao Pronto A. Antes do deploy, uma consulta só de leitura no banco real, só com a autorização do usuário | plano `2026-12-06-fase6-129-adm-fora-do-pronto.md`, sem migração; na fila, depois da 6.124 |
| 6.130 | Notas do militar e a ficha do Pecúlio no estilo da Minha ficha (item 48, escolhas 1B, 2A e 3B aprovadas com a DESIGN em 6/12): a nota sobre o militar, com prazo, lembra pessoas e unidades, e o lembrete vira Missão ("Cumprida" por pessoa; encerrar a nota cancela as missões); uma lista só para o Pecúlio e as Escalas; o militar não vê; a ficha ganha sumário lateral, "Editar" por seção, cadeado e os pedidos decididos no campo; a ficha das Escalas no mesmo estilo e sem trocar de módulo | plano `2026-12-06-fase6-130-notas-e-ficha-do-peculio.md`, migração 0085; depois da 6.127; mockup `docs/telas/refatoracao/ficha-do-peculio/index.html`, quase gabarito; na fila |
| 6.131 | Primeiro acesso (pool da VALIDAÇÃO, item 149; decisão do usuário de 6/12 trazida pela SAC): ao gerar a senha provisória, o "Copiar" leva a mensagem pronta para o WhatsApp (link do sistema, e-mail de entrada, senha, validade e instruções), mostrada na janela antes de copiar; o código do primeiro acesso por e-mail passa a valer 24 horas (era 15 minutos; o Brevo chega ao e-mail institucional com 1 a 2 horas de atraso), de uso único, com as tentativas e os limites de hoje | plano `2026-12-06-fase6-131-primeiro-acesso.md`, sem migração; na fila |
| 6.132 | O esquema do banco explicado (pedido 2 da DOCUMENTAÇÃO, aceito pelo usuário em 6/12): as 52 tabelas sem seção ganham o sentido em `docs/superpowers/specs/2026-11-16-esquema-banco.md`; o diagrama fica em `docs/der/`, gerado | plano `2026-12-06-fase6-132-esquema-do-banco.md`, só documentação; fim da fila |

**A fila** (06/12/2026; cada entrega só começa quando o usuário mandar):

1. **6.127** Minha ficha refeita: com a DESENVOLVIMENTO.
2. **6.129** O Adm fora do Pronto (RN-03): enviada; vem logo depois da 6.127, à frente da 6.124 por decisão do usuário (pesa no piloto).
3. **6.124** Refatoração da Estrutura: enviada; depois da 6.129.
4. **6.128** Links da unidade.
5. **6.130** Notas do militar e a ficha do Pecúlio (depende da 6.127).
6. **6.131** Primeiro acesso: a mensagem para o WhatsApp e o código de 24 horas.
7. **6.117**, **6.120** e **6.119**.
8. **6.132** O esquema do banco explicado (documentação; fim da fila, decisão do usuário).

Esperam o usuário: a 6.100 (o desenho do DOMÍNIO), a 6.102 (partes 6 a 10), a 6.82 e a 6.108 (a escolha do texto do parâmetro), e as decisões abertas da 6.113 e da 6.116. A 6.122 não espera mais nada: o item 141 resolveu o que faltava (6/12). Os números das migrações não impõem ordem: cada plano manda usar o próximo número livre.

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
- **Remessar a escala** (estado "remessada", criado na 7.3.1): o botão que envia a escala cumprida aos superiores, para comprovar carga horária ou cotas; depois dele só o administrador altera.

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
