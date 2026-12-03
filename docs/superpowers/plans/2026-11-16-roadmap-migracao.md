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
| 8. Primeiro mês real | Distribuições automáticas, documento, Escala por militar e o piloto | ~5 escalantes (piloto 1ª SB) | **em andamento** (o piloto de dezembro) |
| 9. Operação diária | Efetivo por dia na operação, permutas, escala executada | Escalantes | planejada |
| 10. Regras novas | Regras validadas no laboratório e a tela de Ajuda | Escalantes | planejada |
| 11. Institucionalização | Níveis acima do GB, Histórico, servidor do Estado | Corporação | planejada |

## Fase 0 — Decisões e especificação · concluída

Decisões técnicas D1 a D7, esquema do banco e telas. PR #8.

Documentos: o design, o esquema e as telas, em `docs/superpowers/specs/2026-11-16-*`. Em aberto: Q6 (permutas antigas, fase 9) e o processo do mês (`docs/negocio/processo-do-mes.md`, E1 a E8).

## Fase 1 — Fundação · concluída

Repositório reorganizado (protótipo em `prototipo/`), banco com o esquema completo e migrações, auditoria pelo banco, site e API no ar com login. PRs #9, #10 e #11. Plano: `docs/superpowers/plans/2026-11-16-fase1-fundacao.md`.

## Fase 2 — Motor de regras · concluída

O motor está em `pacotes/dominio`. Os casos são gravados do protótipo (`pnpm casos:gravar`) e conferidos contra os dois sistemas. A pré-escala, a distribuição do Adm e os parâmetros ganharam testes de caracterização.

A regra das remoções existe só no sistema novo. PR #12. Plano: `docs/superpowers/plans/2026-11-17-fase2-motor.md`.

## Fase 3 — Cadastros · concluída

Um cadastro por vez, cada um com API, tela e importação, num PR próprio. Plano: `docs/superpowers/plans/2026-11-17-fase3-cadastros.md`.

Entregas 1 a 5 (configurações, militares e afastamentos, guarnições, serviços e escalas, cotas e feriados), PRs #13 a #24.

## Revisões antes da fase 4 · concluídas

Pendências de interface, testes com pessoas e revisão de código (2 críticos e 10 importantes, corrigidos com teste): PRs #25 a #27. Planos: `docs/superpowers/plans/2026-11-18-revisao-1.md` e `2026-11-18-revisao-3.md`. O que ficou sem corrigir está em "Pendências conhecidas".

## Fase 4 — Montagem da escala · concluída

Montar e conferir a escala do mês à mão, nas telas de trabalho (Escala do mês, Efetivo por dia, Grade geral). Plano: `docs/superpowers/plans/2026-11-18-fase4-escala.md`.

Entregas 1 a 4.7, PRs #28 a #68: Escala do mês à mão, acúmulo, voluntariado por faixa, ordem de escala, pré-escala do Pronto, meta de ativação, Efetivo por dia, Grade geral e quatro lotes de acabamento. A tabela com cada entrega está no plano da fase.

**A fase fechou na 4.7** (21/11/2026), o terceiro lote de pendências simples. Os escalantes conseguem montar e conferir a escala de um mês à mão, sem os tropeços conhecidos.

## Fase 5 — Pecúlio · concluída

A estrutura da ficha do militar que hoje vive na planilha do Pecúlio, e a parte dela que a escala usa. Design: `docs/superpowers/specs/2026-11-20-peculio-design.md`.

Ficha com dono por bloco, rastreio, CNH separada do quadro, sete seções, importação e módulo. Plano: `docs/superpowers/plans/2026-11-21-fase5-peculio.md`.

Entregas: 1 rastreio e CNH (#73, migração 0023); 2 ficha e dono por bloco (#79, 0024); 3 importação e módulo (#80); 4 retorno da validação (#82). Migrações aplicadas no teste.

**Postergado:** abono de permanência e função (decididos em 22/11), QOD, férias, quem vê cada atributo, jornada dos oficiais, cópia de segurança, data de ingresso e CPF.

## Fase 6 — Usuários e módulos · concluída

Design: `docs/superpowers/specs/2026-11-21-usuarios-e-modulos-design.md`. Plano: `docs/superpowers/plans/2026-11-21-fase6-usuarios-e-modulos.md`.

| Entrega | O que traz | Situação |
|---|---|---|
| 1 a 5, 7 a 14 | Contas, unidade de trabalho, tela inicial, transição do login, retornos da validação, Pecúlio, níveis de acesso, divisões, camadas de visão, consulta, escalas só para leitura, animação | mescladas (#86 a #143) |
| 6 | Retorno da validação com mockup | absorvida na refatoração |
| 15 a 18 | Pendências antes da fase 7: abono e função; três lotes de acabamento | mescladas (#146, #149, #166, #175, #178) |
| 19 | Correções de interface sem desenho (N0) | mesclada (#128) |
| 20 e 21 | Fundação da interface: sistema de estilo (N1); resposta do sistema (N2, 0040) | mescladas (#190, #191) |
| 25 e 26 | Árvore genérica (0035); configurações gerais | mescladas (#167, #171) |
| 22 a 24, 27 a 31 | Oficiais (refeitos, escala comum 0036, dias vermelhos 0037, tela de escalar, memorial 0039); mover na hierarquia; admin como militar; raiz sem "nível acima" | mescladas (#157 a #185) |
| 32 a 36 | Ficha na escala; Escala do mês no ordinário; militar externo; testes instáveis; RG funcional (0041), Grade sem Voluntariado | mescladas (#192 a #199) |
| 37 a 40 | Choque universal (0042); resolver o choque; cota de saldo; choque nos Oficiais; pré-escala só nos turnos e com o expediente (0043) | mescladas (#201 a #212) |
| 41 a 45, 47, 48 | Deploy só com código e só da `main`; tela inicial; dia vermelho só no ordinário; escolher a unidade pela árvore; lista de quem está hoje | mescladas (até #230) |
| 46 e 49 | Ajustes da Grade; histórico de rastreio pelo mockup | mescladas (#233, #239, #242 o acabamento) |
| 50 a 52 | Pecúlio Geral: as três telas e a ficha no lugar; a pesquisa com filtros, árvore, arquivo e seleção; a atualização em lote | 50, 51 e 52 mescladas (#244, #246, #248) |
| 53 | Acabamento do piloto: o filtro de CNH pela hierarquia, o motivo do passado uma vez por ação, "ADM" e "24:00", controles soltos do voluntariado e do Pecúlio, a atualização em lote | mesclada (#261) |
| 54 | Exportar militares para Excel em Pesquisar militares (os campos escolhidos, com as colunas da importação) e a busca sem corte para "Selecionar estes N" | mesclada (#264) |
| 55 | Tela inicial: os próximos serviços do militar (cartão com dia da semana, dia, serviço e horário, na cor do serviço), sobre a Minha escala da 7.5 | mesclada (#275) |
| 56 | Tela inicial: o quadro de avisos, com o cadastro de avisos (a modelagem do aviso passa pela CONCEPÇÃO antes do plano) | mesclada (#280), migração 0047 aplicada no teste |
| 57 | Planilhas: a unidade pelo caminho de siglas ("2º GB / 1ª SB"); toda importação devolve a planilha das linhas com problema, com o motivo; o trilho sem Histórico e Ajuda | mesclada (#267) |
| 58 | Laboratório 1: o espelho do banco (schema `laboratorio`, mesma estrutura do real, só dados de teste) e a marca `de_teste` no cadastro (a matrícula não diz o que é teste) | mesclada (#287), migração 0048 aplicada em 27/11; a limpeza não roda: todo militar hoje no banco é real |
| 59 | Laboratório 2: o cartão na tela inicial, o perfil de teste, a faixa "Laboratório: dados de teste. Nada aqui vale." e o sistema inteiro sobre o espelho, com o isolamento provado; "Recomeçar" | mesclada (#306), migração 0049 aplicada em 27/11; a carga do espelho espera a 6.59.1 |
| 59.1 | Faixa de matrícula de teste: a carga do espelho e os cinco perfis passam de `990xxx-x` (faixa de militar real) para `100xxx-x`, que nenhum militar real usa | mesclada (#308) em 27/11; a carga do espelho rodou (58 militares, todos 100xxx-x) |
| 60 | Laboratório 3: as ferramentas em teste e o retorno (texto e nota de 1 a 5), com a lista de retornos para o administrador | mesclada (#309), migração 0050 aplicada em 27/11 |
| 61 | Cabeçalho novo do mockup v3 da tela inicial: fio vinho, brasão do 2º GB, o nome "Sistema de Gestão - 2º GB" e a unidade em degraus (um botão por nível, cada um abre só as unidades de dentro do anterior), no lugar do seletor da 6.45 | mesclada (#302, entrega A com a 6.67) |
| 62 | Pecúlio: o Pecúlio da unidade abre na unidade do Topo (defeito), o lote não desfaz a seleção (defeito), a unidade pelo menor caminho na pesquisa | mesclada (#284) |
| 63 | Pesquisar militares, segunda versão: "Selecionados" em painel lateral, com a matrícula e o agrupamento; "Exportar" perto de "Importar"; o botão "Critérios de pesquisa", com o nome completo desligado por padrão e a marca dos filtros ativos; Importar e Exportar no alto | mesclada (#320), em 28/11; sem migração |
| 64 | Equipes como cadastro: a tabela `equipe` ganha tipo (Pronto, ADM, Externa) e posição no ciclo, herdada da corporação; Alfa a Delta e a Externa deixam de ser texto no código; o externo só é escalado nas operações | mesclada (#323) em 28/11; migração 0054 aplicada (a 1ª SB herdou Alfa a Delta da corporação; 58 rastreios reapontados) |
| 65 | Acabamento das revisões (os menores das 6.46, 6.53, 6.55, 6.57 e da 7.x) e a ficha do militar pela Grade geral | mesclada (#290); sem migração |
| 66 | ~~Remover uma mudança do histórico de rastreio com motivo (migração 0050)~~ | **descartada em 26/11**: o motivo deixou de ser obrigatório e a 6.69 já cancela e edita a mudança |
| 67 | Entrada v2 (login): a foto nova do quartel por plataforma, as brasas que esfriam até virar cinza (59, por 4,2 s), mais fracas sobre a saudação, e o pouso no quadro da tela inicial v3 | mesclada (#302, entrega A com a 6.61) |
| 68 | Primeiro acesso e "Esqueci minha senha" por código no e-mail institucional (Brevo), e trocar a senha estando logado, na Minha ficha: o militar cria a própria senha; a senha provisória fica como reserva; os requisitos da senha à vista (migração 0051) | mesclada (#298); migração 0051 aplicada em 26/11 com a autorização do usuário |
| 69 | Histórico de rastreio: "Cancelar" e "Editar mudança" (na fase de testes o administrador mexe em qualquer período) e o aviso de militar do Pronto sem equipe, na pré-escala e em "Alterar situação" | mesclada (#292); sem migração |
| 70 | Grade geral redesenhada e menu lateral novo: o afastado (traço no dia, com o período na dica), a célula do nome clicável, a borda espessa e escura entre a área fixa e a que rola, a legenda com a cor certa e o menu pelo mockup da DESIGN (com os itens de hoje) | mesclada (#304), publicada em 27/11; sem migração |
| 71 | Expediente só lançado (retorno da 6.70): o expediente calculado da jornada Adm sai (a elegibilidade, a Grade e o painel do dia); expediente passa a ser só o serviço "Expediente" cadastrado, lançado pela pré-escala; sem pré-escala, nada choca com expediente. O botão "Tirar do expediente" sai (o lançado sai por "Remover"), e o "Tirar do expediente e escalar aqui" e o choque são revistos no mesmo sentido. A regra fixa "o Adm entra pelo Saldo" sai; a ordem de escala do cadastro fica. Defeito a reproduzir com teste antes de corrigir: Adm tirado do expediente, "Adicionar serviço" com JES escolhido e gravou Saldo | mesclada (#313), em 27/11; sem migração |
| 72 | Cotas com dias (retorno da 6.70): a cota ganha a lista opcional de dias (data, mínimo, máximo opcional): só o total do mês, dia obrigatório (mínimo 1) ou dia com meta (mínimo N); o resto do total vale nos outros dias; o máximo fica no banco e na regra, sem tela. Cadastro dos dias na tela Cotas; dia abaixo da meta avisa na Escala do mês (não bloqueia fechar); "Adicionar serviço" só mostra serviço com cota no mês; cota esgotada bloqueia escalar naquele serviço, à mão e na pré-escala (decisão de 27/11). A origem (interna/externa) sai do banco, do contrato, da tela, da importação e da chave única; RN-34 e RN-89 ficam sem efeito | mesclada (#313), em 27/11; migração 0053 aplicada (a prioridade fica; interna e externa viram uma com a soma) |
| 73 | Acabamento das telas (retorno da 6.70): o seletor de unidade em degraus deixa entrar no nível de uma só opção (CBMPE, DGO) e ganha o botão da árvore inteira; "Adicionar serviço" vem "Sem guarnição" por padrão; a Grade perde o fundo cinza do fim de semana e do feriado; os traços de afastamento têm o mesmo tamanho em todas as linhas | mesclada (#313), em 27/11; sem migração |
| 72.1 | Cota sem cadastro e escala dos oficiais (retorno da 6.72, decisão de 27/11): o serviço PJES ou diária sem cota no mês vale como cota zero em todo caminho do `escalar` ("Não há cota de {serviço} em {mês}. Cadastre na tela Cotas."), e a escala dos oficiais passa a conferir a cota ao gravar JES. Itens soltos: a vaga marcada no "Adicionar serviço" é guardada por posição; a auditoria de `cota_dia` fica sem unidade; trocar a data de um dia leva o máximo escondido | mesclada (#316), em 28/11; sem migração |
| 74 | Painel do dia da Grade e legenda (retorno da validação, 28/11): "Trocar" ganha duas abas, "Por outro militar" (o que existe hoje) e "Por outra função" (o mesmo militar vai para outra vaga do MESMO turno, sem remover o serviço; mudar de turno continua sendo remover e adicionar); a frase "Ele não volta para este turno quando a pré-escala for gerada de novo." sai do painel do dia da Grade (fica na Escala do mês); na legenda da Grade o quadrado de cada serviço fica liso, só com a cor, sem a letra do turno (a letra continua nas células) | mesclada (#321, lote 6.74 + 6.75), em 28/11; sem migração |
| 75 | Defeito: a lista do degrau do seletor de unidade passa por trás da linha dos dias da Grade (a lista abre dentro do topo, sem portal, e o cabeçalho fixo da Grade fica por cima). Corrigir com teste antes; o "Ver todas as unidades" já abre em portal e não tem o problema | mesclada (#321, lote 6.74 + 6.75), em 28/11; sem migração |
| 76 | Dar função arrastando a quem está alocado no dia sem função: coluna "Alocado no dia, sem função" no Efetivo por dia (por turno) e a lista "Sem guarnição" arrastável na Escala do mês; ao pegar o militar as vagas onde ele cabe acendem e o horário vem do turno dele; soltar em vaga ocupada pergunta se troca os dois; arrastar de volta tira a função e mantém o militar no turno; de uma guarnição direto para outra. No celular e no teclado, tocar no militar e depois na vaga (proposta, ainda não decidida pelo usuário). Espera os mockups da DESIGN (Efetivo por dia e Escala do mês, junto com a janela "Escolher militar" em abas); não fixar o desenho da tela antes | mesclada (#330) em 28/11; sem migração |
| 6.64.1 | Defeito da 6.64: a ADM da corporação mostra Excluir na aba Equipes; a equipe padrão só se renomeia (EquipesDaUnidade.tsx:110) | mesclada (#326) em 28/11; sem migração |
| 6.63.1 | Pesquisar militares, retorno da validação (28/11): "Pesquisar por" (Matrícula, Nome de guerra, Nome completo) sai da aba de nome e vai acima da caixa de busca; sai o seletor "Lotados em" da barra; os critérios passam a 3 abas | mesclada (#326) em 28/11; sem migração |
| 6.78 | Pecúlio da unidade, fichas (28/11, pool da VALIDAÇÃO): plaquinhas que copiam (matrícula, telefone, e-mail), ficha responsiva na largura da tela, caixa "Só com pendência de cadastro" perto de Importar | mesclada (#326) em 28/11; sem migração |
| 6.79 | Tipos de afastamento: caixa "Mostrar os desativados" (desmarcada por padrão), com a marca "desativado" e Reativar; só nesta lista | mesclada (#326) em 28/11; sem migração |
| 6.80 | Dois acabamentos pequenos: o menu "Oficiais" vira "Escala dos oficiais"; o botão da árvore do cabeçalho mostra só a unidade da pessoa e as de baixo (há usuários que não sobem até a raiz) | mesclada (#350) em 29/11; sem migração |
| 6.81 | Cotas: o "Desfazer" é recusado quando passaria da cota; "Dias da cota" vira um calendário pequeno e flutuante (controle "− n +", "Metas: X de Y", "Copiar do mês anterior"); a auditoria de `cota_dia` guarda a unidade | mesclada (#352) em 29/11; migração 0058 aplicada (auditoria) |
| 6.82 | Escala dos oficiais por todos os serviços cadastrados nela, cada um com a própria cota (o código deixa de achar o JES pelo nome, `oficiais/leitura.ts:70`); "Adicionar serviço" guarda a vaga pela guarnição e função, e não pela posição na lista | devolvida à VALIDAÇÃO em 29/11 (pedido do usuário): sem plano até fechar o desenho da tela dos oficiais com N serviços e a decisão do saldo; o "Adicionar serviço" pela vaga pode sair antes, sozinho |
| 6.83 | PJES antes do Pronto ou do Saldo: a regra vira o parâmetro "Permitir PJES antes do Pronto ou do Saldo?" (hoje "Não"), pelo tipo do serviço e não pelo nome (RN-24); na Grade, o choque entre dias vizinhos é um contorno contínuo em volta dos dois serviços | mesclada (#354) em 29/11; sem migração; parâmetro PERMITIR_PJES_ANTES_DO_PRONTO (padrão Não) |
| 6.84 | Escalar e remover em lote na Grade geral: serviço e turno escolhidos, um clique por célula, células travadas só no lote, menu da vaga em plaquinhas, "Qualquer serviço" no remover e o histórico "Feito neste lote" com Desfazer; mockup `docs/telas/refatoracao/lote/` | mesclada (#357) em 29/11; sem migração; falta medir o desempenho do mapa (cerca de 3,4 s por mês no banco local) antes do piloto |
| 6.85 | Permutas, etapa 1: o escalante registra e o gestor autoriza no sistema (muda a RN-88); três parâmetros em Regras do processo; marca de duas setas na Grade e o modo Permutas; a permuta no Efetivo do dia. Plano `2026-11-28-fase6-85-87-permutas.md` | mesclada (#333) em 28/11; migração 0055 aplicada (tabelas vazias) |
| 6.85.1 | Retorno do teste da 6.85 (28/11): o defeito do nome (Registrou e Autorizou mostram a conta, não o militar do cadastro); "Registrar permuta" pela Grade (faixa, dois cliques, serviços que podem trocar acesos, "ou procure pelo nome", "Permutar" no painel do dia); o cartão do painel do dia com a permuta; o botão "Permutas" no tamanho e no lugar certos. Plano `2026-11-28-fase6-85-1-e-6-89-retornos.md` | mesclada (#339) em 29/11; sem migração |
| 6.86 | Permutas, etapa 2: o militar pede pela Minha escala ("Pedir permuta": colega, serviço dele, motivo) e acompanha em "Minhas permutas", com aceitar e recusar quando o parâmetro do aceite estiver ligado | mesclada (#337) em 28/11; sem migração |
| 6.87 | Permutas, etapa 3: o .docx de uma permuta para o SEI (DejaVu Sans, uma tabela, assina o gestor) e o endereço da unidade, cadastro novo na Estrutura (CEP, logradouro, número, complemento, bairro, cidade, UF; sem endereço, usa o da unidade de cima) | mesclada (#343) em 29/11; migração 0056 aplicada (endereço da unidade) |
| 6.88 | Instrução do dia, etapa 1 (ideia `docs/ideias/instrucoes.md`, mockups da DESIGN aprovados em 28/11): cronograma pela SICT, material com arquivo ou link (depósito de arquivos), leitura, registro do adjunto com a presença pela escala do dia, e o painel; sem fotos, Acervo e Quiz | mesclada (#345) em 29/11; migração 0057 aplicada; só no Laboratório (falta o administrador cadastrar a ferramenta) |
| 6.89 | Grade (retorno de 28/11): clicar no dia marca a coluna; a Grade, a Escala do mês e o Efetivo por dia lembram o último mês escolhido. Plano `2026-11-28-fase6-85-1-e-6-89-retornos.md` | mesclada (#341) em 29/11; sem migração |
| 6.90 | Efetivo por dia e tela inicial do Laboratório (pool da VALIDAÇÃO, 29/11): a matrícula embaixo do nome e o nome inteiro nas placas, a dica com o serviço e o horário, sem a etiqueta "não ativada", a ordem num selo no canto, e a tela inicial do Laboratório em duas colunas. Plano `2026-11-29-fase6-90-efetivo-por-dia-e-tela-inicial.md` | mesclada (#360) em 29/11; sem migração |
| 6.91 | O botão de ajuda nas telas de escalas (pool da VALIDAÇÃO, 29/11): o "?" no título, a janela flutuante, a ajuda própria de permutas, lote e pré-escala, os textos nas Configurações com herança e os textos iniciais. Plano `2026-11-29-fase6-91-botao-de-ajuda.md` | mesclada (#362) em 29/11; migração 0059 aplicada; os textos iniciais são rascunho para o usuário rever |
| 6.92 | Estrutura e competências, parte 1: o tipo de unidade ganha as marcas "Aparece na lotação" e "Mostra a unidade de cima", e o rótulo da lotação passa a ser um só; o tipo "Seção" vira "Seção de Bombeiros" e entra "Seção administrativa". Spec `2026-11-30-estrutura-e-competencias-design.md`; plano `2026-11-30-estrutura-e-competencias.md` | mesclada (#366) em 30/11; migração 0060 aplicada |
| 6.93 | Estrutura e competências, parte 2: a competência (assunto e alcance) com herança pela árvore; o acesso ao Pecúlio, à Instrução e aos módulos pela competência, numa função só; o /api/eu com os assuntos; as competências na tela Estrutura. Carga que reproduz o acesso de hoje | mesclada (#368) em 1/12; migração 0061 aplicada. Pendência: a competência de alcance fixo ainda não abre as rotas da ficha fora da árvore (decisão do usuário) |
| 6.94 | Estrutura e competências, parte 3: o Coordenador (gestor_lateral) vira gestor na mesma unidade e o quinto nível sai do código | mesclada (#373) em 1/12; migração 0062 aplicada; no banco real não havia Coordenador; o perfil de teste do Laboratório virou gestor da 1ª SB |
| 6.93.1 | Acesso somado (decisão do usuário, 1/12): a hierarquia vale sozinha em todos os assuntos; as competências se somam; o alcance ganha "só a unidade"; a ficha e a lista do Pecúlio obedecem à soma (a Seção de Pessoal passa a editar o GB inteiro). Plano `2026-12-01-fase6-93-1-acesso-somado.md` | mesclada (#376) em 1/12; migração 0063 aplicada (no real ficaram as 2 fixas, SICT e SP sobre o 2º GB; no Laboratório, nenhuma); pendências menores: o "Novo militar" da Seção de Pessoal só lista as seções de trabalho dela, e o bloco "Acesso ao sistema" da ficha mostra "sem permissão" para quem só tem a competência (sem entrega ainda) |
| 6.93.2 | Sobras do acesso somado (pendências registradas pela DESENVOLVIMENTO na 6.93.1): o "Novo militar" oferece as seções do alcance do Pecúlio (a Seção de Pessoal escolhe as seções do 2º GB); o bloco "Acesso ao sistema" da ficha some para quem não pode dar nível. Plano `2026-12-01-fase6-93-2-sobras-do-acesso-somado.md` | plano pronto (1/12, escrito com o pipeline religado); só site, sem migração; **mesclada em 1/12 (#383)**; fechou a fila aprovada, e o pipeline espera planos aprovados pelo usuário. Pendências menores, para uma entrega de sobras: `noAlcanceDoPeculio` (`apps/web/src/api/eu.ts`) ficou sem uso; o teste do 403 espera um tempo fixo, em vez de um sinal; o 403 da senha provisória também esconderia o bloco, mas nesse caso o site abre antes a tela de criar a senha |
| 6.95 | Estrutura e competências, parte 4: o efetivo das escalas pelo alcance da competência Escalas (o GB inteiro, inclusive no ordinário e no JES); o externo só fora do alcance | **Junta o grupo H do pool da VALIDAÇÃO (itens 128, 129, 130 e 123), por decisão do usuário em 3/12:** o grupo "Efetivo da {sigla}" na Grade, a cota de Saldo pela lotação, PJES e Diárias de todas as unidades, o dia fora do vínculo aberto e a busca de quem não está no mês. Plano `2026-12-03-fase6-95-efetivo-pelo-alcance.md`, sem migração. A pré-escala do Pronto e o expediente seguem a própria unidade. Fica de fora o expediente do Adm lotado numa unidade sem pré-escala. Envio à DESENVOLVIMENTO só com ordem do usuário (pipeline desligada) | plano pronto (3/12) |
| 6.96 | Militares de outras unidades (pool da VALIDAÇÃO, 1/12, teste real da 1ª SB): todos os trazidos na Grade em "Outras seções"; o serviço do militar aparece na Grade de qualquer unidade em que ele está, com a marca "escalado em outra unidade" e a unidade de origem no painel; o gerenciamento vira a aba "De outras unidades" em Militares | plano `2026-12-01-fase6-96-militares-de-outras-unidades.md` (1/12); depois da 6.93.1; sem migração; **mesclada em 1/12 (#379)**. Quem traz e tira é quem escala na unidade, pela soma da 6.93.1. Do serviço de fora, o painel mostra só o serviço, o horário e a unidade. **Pergunta ao usuário:** a Grade deve mostrar o serviço de fora quando a escala da outra unidade ainda está em rascunho? Hoje mostra. Pendências menores, para uma entrega de sobras: a célula com serviço de fora num dia fora do vínculo não trava; o vínculo que terminou antes do mês, com alocação no mês, não trava nenhum dia; a "Unidade de origem" não aparece para quem foi lotado na unidade em parte do mês; o teste das colunas PJES, Diárias e horas só usa o serviço ordinário; quem tem só a competência Escalas traz e tira, mas `exigirLeituraDaEscala` não usa a soma e ele não lê a Grade |
| 6.97 | Acabamentos de tela (pool da VALIDAÇÃO, 1/12, uma entrega só a pedido do usuário): Efetivo por dia com nome e matrícula sempre inteiros e o trecho que emenda dois turnos que volta para "Alocados sem função"; a permuta visível em qualquer largura na Escala do mês e no Efetivo; o nome do serviço sempre em "Adicionar serviço"; a segunda busca na Grade; o rótulo novo no "Acesso ao sistema" | plano `2026-12-01-fase6-97-acabamentos-de-tela.md` (1/12); depois da 6.96; sem migração; **mesclada em 1/12 (#381)**. A régua do Efetivo virou grade e cresce com o conteúdo. O trecho emendado volta numa operação só, e a rota de movimentos confere o nível e a rodada de cada alocação. Pendências menores, para uma entrega de sobras: a barra diz "dos dois turnos" também para 3, e um trecho com mais de 4 alocações continua pegável, mas a API recusa; na Escala do mês, a linha da permuta empurra os três pontinhos para uma terceira linha; `moverNoTurno` devolve a escala da menor id, não a da data mais cedo; `semPosicao` ficou sem efeito; no celular, uma placa com nome longo e serviço que não é o Pronto passa da largura do cartão (pré-existente); os testes antigos usam matrículas de exemplo na faixa real 990xxx-x (como 990001-1), que devem passar para 100xxx-x |
| 6.98 | Herança de configurações e travas por assunto (ideia `docs/ideias/heranca-de-configuracoes.md`, CONCEPÇÃO, modelada e fechada em 1/12, decisões 1 a 20; itens 27 e 29 do pool da VALIDAÇÃO): a configuração desce do CBMPE até a seção em três grupos (A: serviços e turnos, guarnições, funções, equipes, regras, ajuda e endereço; C que desce: escalas e feriados; C que não desce: cotas, voluntariado e cronograma); a unidade de baixo adapta item por item a partir de uma data; trava no tema e no item, marcada pelo dono (o nó, ou o assessor em nome da unidade assessorada), tirada por quem marcou ou por alguém acima, nunca pelo auxiliar; a unidade de cima força ou só avisa a cada mudança, e a adaptação sob trava ou mudança forçada fica guardada; o tamanho do ciclo do Pronto vira configuração (só avisa se não bater com as equipes; a pré-escala usa o ciclo configurado; muda a RN-22) | desenho `docs/superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md` (1/12), dividido em sete partes: 6.98.1 (ciclo do Pronto; plano `2026-12-01-fase6-98-1-ciclo-do-pronto.md`, migração 0064), 6.98.2 (assuntos e trava do tema; plano `2026-12-01-fase6-98-2-travas-por-assunto.md`, migração 0065), 6.98.3 (a unidade nas tabelas do mês, sem mudança visível; plano `2026-12-01-fase6-98-3-unidade-nas-tabelas-do-mes.md`, migração 0066), 6.98.4 (a escala do mês por unidade, sem mudança visível; plano `2026-12-02-fase6-98-4-escala-do-mes-por-unidade.md`, sem migração), 6.98.5 (serviços, guarnições e escalas descem; plano `2026-12-02-fase6-98-5-cadastros-descem.md`, sem migração), 6.98.6 (adaptação item por item e trava do item) e 6.98.7 (mudança de cima: forçar ou avisar); a antiga 6.98.4 foi dividida em 2/12, porque a escala do mês por unidade toca cerca de 25 rotas e a descida dos cadastros muda as telas. **Pipeline religado em 1/12, à noite, para a série inteira** (usuário: "inicie o pipeline e implemente essas 5 entregas"; a antiga 6.98.3 virou a 6.98.3 e a 6.98.4). **6.98.1 mesclada (#391), 0064 aplicada, em 2/12**; sobras menores: a recusa da equipe desligada ainda não vale no cadastro novo, na importação do Pecúlio e no período aberto; concorrência na posição entre unidades (o 23505 vira "nome repetido") e desligar duas vezes ao mesmo tempo dá 500; a prévia da posição no GB não enxerga as equipes de baixo; o formulário de desligar fecha mesmo com erro e não mostra "enviando"; no mês em que o ciclo muda, o voluntariado não calcula as folgas; excluir unidade mostra `equipe_desligada` sem rótulo. **6.98.2 mesclada (#393), 0065 aplicada, em 2/12**. Fica com o usuário: o gestor de uma unidade assessora (ex.: a SICT, com a competência de Instrução sobre o 2º GB) só trava pela API; para ter tela, a aba Travas precisa de um seletor de unidade e a lista precisa aceitar a competência. Sobras menores: trava em corrida dá 500 (23505); 404 antes de conferir o acesso; a caixa da trava própria fica desabilitada quando há outra de cima; a frase "Só <unidade> muda este assunto." é imprecisa para o gestor da própria unidade; fieldset sem legend; a lista de travas faz cerca de 50 consultas; as fichas usam a unidade de trabalho, e não a do registro; nas Funções da guarnição só somem o "Nova função…" e o renomear. **6.98.3 mesclada (#395), 0066 aplicada, em 2/12**; pré-check só de leitura antes do merge: nenhuma alocação nem remoção com serviço de unidade diferente da dona da escala (real: 0 de 1302 e 0 de 85; Laboratório: 0 de 1004); a `escala_previa` já não existia (fundida na 0046) e o expediente sem escala recebeu a unidade do serviço. **6.98.4 mesclada (#397), sem migração, em 2/12**: as rotas do mês aceitam `?unidade=`; ficaram com a dona a gravação da ordem de escalação, os cadastros e os oficiais. Na revisão, o "Desfazer a resolução" passou a conferir o acesso na unidade da remoção (falha anterior). Os minors adiados entram na 6.98.5: a visibilidade da prévia por escala e unidade, `?escala=` de fora, o cache da ordem por unidade, os testes de mover e desfazer pela seção e o desfazer da desativação com escala herdada. A adaptação segue a leitura do desenho (item inteiro), sem resposta do usuário. **6.98.5 mesclada (#399), sem migração, em 2/12**: serviços, guarnições e escalas descem só para leitura, com a marca "de <sigla>", e o próprio ativo de mesmo nome encobre o de cima. Ficaram com a dona a gravação, a importação, os oficiais, a ordem de escalação e as cotas. Minors adiados: "Onde é usado" casa por nome; a lista de escalas encobre pelo nome antes de filtrar o jeito de distribuir; a leitura por id de item de cima inativo ou encoberto. **Plano da 6.98.6** (`docs/superpowers/plans/2026-12-02-fase6-98-6-adaptacao.md`, migração 0067): a adaptação é uma cópia do item inteiro com vigência por mês; o mês troca o serviço e a guarnição de cima pelos adaptados na leitura, sem mudar ids gravados; a trava do item suspende a adaptação a partir do mês seguinte ao da marcação. **6.98.6 mesclada (#401), 0067 aplicada, em 2/12**. Fica com o usuário: desfazer a adaptação de um serviço fixo impede refazê-la (o nome fica com a cópia antiga); a seção que já tem o próprio fixo (ex.: Pronto) não adapta o de cima; a guarnição aparece nas duas faixas quando só o Pronto muda de horário (mantido pelo Saldo). Minors adiados: os vínculos lidos por unidade calculam todas as versões; adaptar responde 400 antes de conferir o acesso; a cópia não leva as versões da origem marcadas para depois do início; a API não recusa gravar numa escala substituída por endereço direto; item criado pela importação com o tema travado nasce livre. **Plano da 6.98.7** (`docs/superpowers/plans/2026-12-02-fase6-98-7-mudanca-de-cima.md`, migração 0068): toda mudança no item de origem com adaptação embaixo é avisada; o gestor da dona força a última mudança, o que trava o item e guarda as adaptações a partir do mês seguinte; sob mudança forçada a adaptação só volta quando a unidade escolhe "Voltar a usar a adaptação", sem trava (decisão 19) **6.98.7 mesclada (#404), 0068 aplicada, em 2/12: série 6.98 concluída**; roteiro na VALIDAÇÃO. Fica com o usuário: a adaptação criada depois da mudança não ganha guarda ao forçar (a trava a suspende, e ela volta quando a trava sai). Minors adiados: duas forçadas ao mesmo tempo dão 500; quem lê abaixo da cópia vê "mudou em cima" na lista sem aviso na ficha; vários avisos somem um de cada vez; gravar sem mudar nada registra mudança; adaptação desfeita depois do início fica com a guarda aberta e oferece "Voltar a usar"; o mês no texto de forçar vem do relógio do navegador; "mudou o <nome>" soa errado com nome feminino. **Os pontos abertos da 6.98.6 e da 6.98.7 ficam para depois dos testes da VALIDAÇÃO** (usuário, 2/12) |
| 6.99 | Sobras da fila de 1/12 (pendências menores da 6.96, da 6.97 e da 6.93.2): os dias fora do vínculo e a unidade de origem de quem saiu no meio do mês; a frase e o limite do trecho emendado; `moverNoTurno` pela data; a placa com permuta e a do celular; o código morto do Pecúlio; as matrículas de exemplo dos testes passam de 990xxx-x para 100xxx-x. Plano `2026-12-01-fase6-99-sobras-da-fila-de-1-12.md` | plano pronto (1/12, escrito com o pipeline ligado, sem decisão pendente do usuário); sem migração; a competência Escalas na Grade fica para a 6.95; **mesclada em 1/12 (#386)**, e o pipeline pausou depois dela, por ordem do usuário. Na troca das matrículas, as de 991 a 997 viraram 101 a 107; o total de testes não mudou. Pendências menores: a "Unidade de origem" pode mostrar a própria unidade (militar sem lotação antes e lotado aqui só a partir do dia 15, no painel do dia 5); na placa com permuta, em 390 px, com nome longo, matrícula e Diária juntos, os pontinhos ainda podem cair para a segunda linha; o teste da legenda da 6.96 ficou mais fraco (pede uma Grade só para o MISTO); `separar-teste.test.ts:328` ainda chama de "real990" um militar que agora é 100777-7; falta o teste de um trecho de 4 alocações que se pega; `prototipo/` e `casos/` ainda têm matrículas 990xxx-x |
| 6.100 | Gestor delegado (decisão 21 da ideia da herança, 1/12): o gestor dá poderes de gestor a um auxiliar administrativo, com início e fim opcional, como os níveis de acesso | sem plano; espera o desenho do DOMÍNIO nos níveis de acesso; independe da 6.98 |
| 6.101 | Número SEI na permuta (decisão 22 da ideia da herança, 1/12): campo opcional "número SEI do documento" na permuta, porque muita permuta é lançada antes de o documento existir | sem plano; pequena e sem decisão pendente (uma migração: coluna nova na permuta); o plano espera a ordem do usuário (pipeline pausado em 1/12) |
| 6.102 | Tela inicial v4 (proposta F da DESIGN, aprovada pelo usuário em 2/12; spec `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`, mockup `docs/telas/refatoracao/inicio-v4/`): tema escuro só na tela inicial; a foto do fim da animação do login no alto, com a saudação e a busca, e os avisos ao lado; as placas dos próximos serviços com a do serviço em andamento acesa; links úteis da pessoa; mosaico de módulos com tamanho pelo uso; missões pendentes; publicações; gestão à vista; rodapé com o endereço e o mapa das unidades; a faixa refletiva como carga em todo o site; som e vibração desligados por padrão. Fatiamento sugerido pela DESIGN em 10 partes (base; módulos vivos; links úteis; missões; publicações; gestão à vista; mapa; busca unificada; game feel restante; pouso da Entrada). **Decidido em 2/12:** o quadro que encolhe ao rolar (6.42) e o detalhe do primeiro serviço (6.55) saem; publicações e missões cadastradas passam pela CONCEPÇÃO antes das partes que as usam (enviado em 2/12). Também em 2/12: a busca da parte 1 acha militares e módulos, e "Tudo funcionando" é um teste simples de que o sistema responde. **Plano da 6.102.1** (base: tema escuro, foto com a saudação, a busca e os avisos ao lado, placas com a acesa, mosaico com os nomes novos e rodapé; `docs/superpowers/plans/2026-12-02-fase6-102-1-tela-inicial-base.md`, sem migração). Ficam com o usuário o sino e o fornecedor do mapa (parte 7) | **6.102.1 mesclada (#407), sem migração, em 2/12**; roteiro na VALIDAÇÃO. A placa em prévia diz "Em prévia". "Tudo funcionando" só confirma que a API responde. Menores adiados: a foto encolhe quando os avisos chegam; placas e lista de avisos sem parada de Tab no Safari; a busca não acha o Laboratório, com 1 ou 2 letras não avisa e o Enter sem opção não faz nada; "Sua função" na Confecção também para quem só consulta; a placa acesa só se atualiza no redesenho ou na volta à aba; buraco no fim do mosaico em alguns perfis; uma consulta a mais na rota do rodapé; o número de avisos em vermelho. **Plano da 6.102.2** (módulos vivos: a ordem e o tamanho das cartas pelo uso dos últimos 30 dias, a entrada no módulo com "Entrando em …", a volta com o "+1", e a faixa refletiva no lugar da espera e da rodinha em todo o site; `docs/superpowers/plans/2026-12-02-fase6-102-2-modulos-vivos.md`, migração 0069). **6.102.2 mesclada (#410) em 3/12, com a migração 0069 aplicada**; roteiro na VALIDAÇÃO. Escolhas da DESENVOLVIMENTO: recarregar ou abrir um favorito dentro do módulo conta como entrada; sem os acessos em 3 s vale a ordem padrão; entrando pelo menu a volta não desliza as cartas; com a carta abaixo da dobra a tela inicial volta rolada até ela. Menores adiados: voltar antes de o módulo carregar deixa "Entrando em …" por até 0,7 s; em rede lenta os módulos esperam até 3 s; os "Retornos do Laboratório" não têm volta; a volta importa constantes do componente; no login com acessos demorados as cartas aparecem sem subir. **Missões e publicações modeladas pela CONCEPÇÃO** (`docs/ideias/publicacoes-e-missoes.md`, 3/12), com os planos prontos: **6.102.4**, as missões pendentes, automáticas e cadastradas, com o carimbo (`docs/superpowers/plans/2026-12-03-fase6-102-4-missoes.md`, migração 0071), e **6.102.5**, as publicações com endereço próprio (`docs/superpowers/plans/2026-12-03-fase6-102-5-publicacoes.md`, migração 0072; depois da 6.102.4). **Plano da 6.102.3**, os links úteis da pessoa, com ícone da galeria, iniciais ou PNG (`docs/superpowers/plans/2026-12-03-fase6-102-3-links-uteis.md`, migração 0070). **Em 3/12 o usuário ligou a pipeline para 6.102.3 → 6.102.4 → 6.102.5.** **6.102.3 mesclada (#413) em 3/12, com a migração 0070 aplicada**; roteiro na VALIDAÇÃO. Escolhas da DESENVOLVIMENTO: "Editar" só aparece com algum link; o lugar do painel fica reservado enquanto os links carregam; a roda do mouse anda o carrossel e, nas pontas, a página volta a rolar; no celular o encaixe tem 84 px para "Contracheque" não quebrar; a varredura de isolamento entre unidades pula `/api/eu/links`, rota da conta. Menores adiados: Esc ou o X durante a gravação fecham a janela e o link é gravado; a roda e o trackpad sobre o carrossel seguram a rolagem; a rota da imagem pode ganhar Content-Security-Policy; o leitor de tela diz "Concluir, pressionado"; tirando dois links em seguida, o segundo pode reaparecer por um instante. **6.102.4 mesclada (#415) em 3/12, com a migração 0071 aplicada**; roteiro na VALIDAÇÃO. Escolhas da DESENVOLVIMENTO: a varredura de isolamento entre unidades pula `/api/missoes` (quem não recebe nem cadastrou recebe 404); a recusa pelo nível de acesso nomeia quem está fora do alcance; as vagas contam só as escalas ativas que valem no mês, sem a rodada dos oficiais; o carimbo leva 0,7 s e a linha desce antes da confirmação; "Tirar da lista" pede confirmação; equipe usada como destino de missão conta como usada (excluir desativa). Automáticas em 142 a 170 ms com a carga fictícia; com o volume real não medido. Menores adiados: marcar ou desmarcar recalcula as automáticas; uma escala que falhe ao montar derruba todas as automáticas; "Cumprida por" compara posto e nome; a lista das enviadas faz uma consulta por missão; na janela, sem o alcance "Cadastrar missão" fica parado sem dizer por quê, e a busca de pessoas não mostra carregando nem erro; numa "cada um", marcar disputando com o cancelamento pode gravar numa cancelada. **6.102.5 mesclada (#417) em 3/12, com a migração 0072 aplicada**; roteiro na VALIDAÇÃO; a pipeline 6.102.3 → 6.102.5 terminou. Achado da revisão, corrigido: a lista de publicações segue a lotação, como a do aviso, mais as da própria pessoa; quem só altera de cima chega pelo endereço e não descobre pela tela a publicação de uma unidade de baixo. Escolhas da DESENVOLVIMENTO: fechar uma publicação aberta pela lista volta à tela inicial; no endereço "2º" vira "2o"; capa ou anexo enviados nos 10 primeiros minutos não marcam "atualizada em"; apagar o militar autor apaga as publicações dele; "Todas as publicações" vai até 100. **Pendência para entrega pequena:** os arquivos da publicação retirada ou do autor apagado ficam no depósito, e faltam índices em `publicacao.capa_id` e `anexo_arquivo_id`. Menores adiados: quem só tem competência publica na assessorada mas não altera as dos colegas lá; o autor vê a própria como "Nova" até abrir; "Aberta por N" diz 0 logo depois de publicar; a lotação de hoje usa `limit 1` sem ordem, como no aviso. As partes 6 a 10 esperam ordem | partes 1 a 5 em produção; partes 6 a 10 esperam ordem |

**Ordem de execução das entregas com plano pronto** (26/11/2026, a pedido do usuário; o critério é o piloto de dezembro). Cada uma só começa quando o usuário mandar:

1. **6.58** Laboratório 1: tem prazo (antes da montagem de dezembro); exige a autorização do banco.
2. **6.65** Acabamento: defeitos já vistos e a ficha pela Grade; sem migração.
3. **6.68** Código por e-mail: para os militares criarem a própria senha no piloto; antes da validação o usuário põe a chave do Brevo no Vercel; migração 0051.
4. ~~**6.66** Remover do rastreio~~: descartada em 26/11 (a 6.69 cobre).
5. **6.63** Pesquisar militares v2: melhora o uso, não trava o piloto.
6. **6.61 e 6.67** Cabeçalho novo e Entrada v2: só visual; vão juntas, porque a animação pousa com o cabeçalho novo em volta.
7. **6.59 e 6.60** Laboratório 2 e 3: sem prazo; dependem da 6.58.
- **6.64** Equipes: modelada em 26/11 e com plano; é urgente, então entra logo depois da 6.58 e da 6.68 (migração).
- **6.71, 6.72 e 6.73** (retorno da 6.70, 27/11): um lote só (pedido do usuário): plano `2026-11-27-fase6-71-73-retorno-da-grade.md`, uma branch, mesclado de uma vez (#313, 27/11), com a 0053 aplicada.
- **6.74, 6.75 e 6.76** (pool da VALIDAÇÃO, 28/11): a 6.74 (painel do dia e legenda) e a 6.75 (defeito da lista por trás da Grade) são pequenas e podem ir juntas; a 6.76 (arrastar para dar função) foi mesclada em 28/11 (#330).
- **6.64.1, 6.63.1, 6.78 e 6.79** (pool da VALIDAÇÃO, 28/11; decisão de planejamento): um lote só, plano `2026-11-28-fase6-retornos-da-validacao-28-11.md`, uma branch e um PR, nesta ordem de tarefas. A 6.64.1 vem primeiro por ser defeito de tela recém-entregue; a 6.63.1 melhora o uso da pesquisa, como a 6.63; a 6.78 e a 6.79 são pequenas e podem ir juntas. Nenhuma trava o piloto de dezembro. Só começam quando o usuário mandar.
- **6.80 a 6.87** (pool da VALIDAÇÃO, 28/11; proposta de planejamento, a confirmar pelo usuário): primeiro os pequenos e de pouco risco (6.80, 6.81, 6.82), depois a regra do PJES (6.83) e o lote (6.84), e as permutas em três etapas (6.85, 6.86, 6.87), que têm migração e o documento. Em 28/11 o usuário pediu o plano das permutas e o envio à DESENVOLVIMENTO; elas passam à frente das outras. Cada uma só começa quando o usuário mandar. As permutas eram da fase 9 e vieram para cá por estarem modeladas e com mockup fechado.
- **Pipeline da noite de 28 para 29/11** (o usuário ligou a pipeline ao ir dormir; uma entrega por vez): 6.86 (mesclada, #337) → 6.85.1 (mesclada, #339) → 6.89 (mesclada, #341) → 6.87 (mesclada, #343) → 6.88 (mesclada, #345) → 6.80 (mesclada, #350) → 6.81 (mesclada, #352) → 6.83 (mesclada, #354) → 6.84 (mesclada, #357). **Pipeline pausada em 29/11 por ordem do usuário** (só retoma com ordem nova). A 6.82 voltou à VALIDAÇÃO (desenho da tela dos oficiais e decisão do saldo). Os itens 6.80 a 6.84 seguem sem plano.
- Os números das migrações não impõem ordem: o executor aplica os arquivos pendentes por nome, e cada plano manda usar o próximo número livre se houver colisão.

## Refatoração da interface · fundação concluída

Spec: `docs/superpowers/specs/2026-11-23-refatoracao-da-interface-design.md`. N0 = 6.19; N1 e N2 = 6.20 e 6.21 (plano `2026-11-23-fundacao-da-interface.md`). As telas seguem as áreas do Manual de Identidade Visual: Grade geral e Escala do mês antes do piloto; moldura, fichas e celular entre as duas.

## Fase 7 — Visualização de escalas · concluída

Design: `docs/superpowers/specs/2026-11-25-fase7-visualizacao-de-escalas-design.md` (decisões do usuário de 24 e 25/11).

| Entrega | O que traz | Situação |
|---|---|---|
| 1 | API do voluntariado: a coleta por unidade e mês, o militar marca o próprio, o registro das correções (0044) | mesclada (#235) |
| 2 | Telas: Meu voluntariado (área pessoal), outro horário no dia, o interruptor da coleta, as correções | mesclada (#240) |
| 3 | API da prévia: lançar e recolher por escala e mês, o passado com justificativa e registro, as leituras da corporação (0045) | mesclada (#238); refeita pela 3.1 |
| 3.1 | API dos estados da escala: rascunho, prévia (unidade e as de baixo), publicada, retificada e remessada; a trava do passado fora do rascunho; a retificação automática; as leituras (0046) | mesclada (#251) |
| 4 | Montagem: o estado da escala, "Lançar prévia", "Publicar", "Republicar", o motivo do passado, as alterações no passado | mesclada (#253) |
| 5 | Módulo Visualização: Minha escala e Escalas, com o estado | mesclada (#255) |

Planos: `docs/superpowers/plans/2026-11-25-fase7-1-…` a `fase7-5-…` (a 3.1 é `fase7-3-1-…`). **Os estados da escala:** rascunho (só quem monta vê), prévia (a unidade e as de baixo; o passado trava), publicada (toda a corporação; mudança vira retificação, com a etiqueta "Escala em retificação" até o gestor republicar), retificada e remessada (a remessa aos superiores é da fase 9). Só o gestor publica. A 1 e a 2 são a prioridade. O .xlsx é a fase 8; a comparação com outro militar entra com a Escala por militar (fase 8) e a busca por permutantes, na fase 9.

## Fase 8 — Primeiro mês real · em andamento

**Onde estamos (28/11/2026, observação do usuário):** a fase 8 está em andamento: a escala do mês é feita na prática, no piloto. As entregas de agora são melhorias da fase 7, vistas ao fazer a escala de verdade. Elas seguem a numeração 6.x da tabela da fase 6 (6.76 em diante), para não mudar o que já foi enviado.

- **Distribuições automáticas:** JES num dia ou período escolhido pelo chefe, o expediente do Adm em todo dia útil (os saldos são à mão, 24/11), operações pelas cotas e buracos do Pronto. O motor já tem `distribuirCotas` e `distribuirAdm`; falta ligá-los às vagas, no padrão da pré-escala do Pronto.
- **Gerar documento:** modelos de impressão em Configurações, a escala em .xlsx a partir do modelo e o histórico dos documentos.
- **O mesmo modelo de guarnição mais de uma vez no dia.**
- **Otimizar o painel do dia** da Grade geral: 42 consultas com uma escala e três faixas, e cresce com cada faixa.
- **Escala por militar:** militares escolhidos, o mês, comparados. Forma com a Grade geral, a Escala do mês e o Efetivo por dia as quatro telas principais. A Minha escala (fase 7) é o caso de um militar só.
- **Piloto na 1ª SB:** dezembro de 2026, em paralelo com as planilhas, **só à mão**: saber se o sistema faz a escala como hoje se faz (24/11). A automação fica para uma rodada seguinte.

**A decidir:**
- distribuições: onde se configura a ordem dos buracos do Pronto; o saldo que não cabe; se a cota limita as vagas; se a compulsória (RN-41, RN-43) entra já;
- documento: o modelo atual de impressão; só o Ordinário ou também as operações;
- Escala por militar: o que se compara, quantos militares, se escala ou só mostra, como se liga às outras telas. Hipótese: o uso é a permuta; se for, a tela pode ir junto com as permutas (fase 9).
- `ADM_CUMPRE_CARGA` existe em Configurações, mas nada o lê (age como desligado, como na RN-17). Sem prioridade (P-34): um parâmetro para "cumpre 160h mas pode tirar PJES no expediente".
- A "prioridade" da cota ordena as operações na distribuição, sem regra no catálogo; talvez o campo saia (P-35, sem prioridade).

**Pendências técnicas para as distribuições** (achadas na revisão 3):
- `distribuirAdm` ignora as remoções quando a entrada vem sem `servico`;
- `turnosPadraoExigidos` não pede o B de D+1 num turno noturno de 24h;
- nomes de serviço e turno são comparados ora normalizados, ora pelo texto exato.

## Fase 9 — Operação diária · planejada

- Efetivo por dia na operação: operações do período das 08h de D às 08h de D+1, motoristas de serviço, presença e impressão.
- Permutas registradas (a Grade geral já trata a troca entre dois ordinários como permuta).
- **Busca por permutantes** (área pessoal): o militar escolhe um dia do mês e o sistema mostra quem está disponível para permutar com ele. Depende das specs de permutas, feitas no começo desta fase.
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
