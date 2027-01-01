# Roadmap — Migração do Sistema de Escalas 2º GB

16/11/2026 · aprovado em 16/11/2026 · reorganizado e sintetizado em 20/11/2026

**Objetivo:** levar o sistema do protótipo em Apps Script + Sheets para uma aplicação própria (banco, API, site), primeiro num ambiente de teste com cerca de 5 escalantes e depois no servidor do Estado.

**O sistema** se chama Nexus (marca aprovada em 31/12/2026, 9.3; antes, "Sistema de Gestão - 2º GB") e nasceu com três módulos: Confecção de escalas (fases 3, 4 e 8 em diante), Pecúlio (fase 5) e Visualização de escalas (fase 7). Na fase 6 entraram a Árvore hierárquica, a Minha ficha, o Meu voluntariado, as Instruções (com o Quiz e o Acervo), as Ocorrências e o Laboratório. Como ele é pensado: `docs/superpowers/specs/2026-11-16-migracao-design.md`.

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
| 6. Usuários e módulos | Tipos de usuário, contas, acesso por lotação, tela inicial e os módulos novos | Todos os militares | concluída; dois restos em aberto (a 6.210.6 e a tela dos oficiais) |
| 7. Visualização de escalas | Estados da escala (prévia, publicada, retificada), Minha escala, próprio voluntariado | Todos os militares | concluída; recebe as melhorias vistas no piloto |
| 8. Primeiro mês real | Distribuições automáticas, documento e o piloto | ~5 escalantes (piloto 1ª SB) | concluída em 30/12/2026 (decisão do usuário): o piloto de dezembro feito, as distribuições dadas por cumpridas (18/12) e a planilha das alocações (6.275) no ar |
| 9. Operação diária | Efetivo por dia na operação, permutas, escala executada | Escalantes | **em andamento, a fase atual desde 30/12**: o objetivo cumprido (a escala de janeiro de 2027 feita toda no sistema, observação do usuário de 31/12); a 9.2, a 9.3 e a 9.4 em produção; faltam a 9.1, a 9.4.2 e a presença no Efetivo do dia (em modelagem com a CONCEPÇÃO) |
| 10. Regras novas | Regras validadas no laboratório e a tela de Ajuda | Escalantes | planejada |
| 11. Institucionalização | Níveis acima do GB, Histórico, servidor do Estado | Corporação | planejada |

**Análise de 29/12:** a etapa de construção está terminando; o trabalho virou dívida do modelo e polimento. Diretrizes sugeridas (fechar as fases 8 e 9, mutirão de validação, consolidação técnica e só então a fase 11) em [análise do projeto](2026-12-29-analise-do-projeto.md).

## Fases concluídas

As fases 0 a 5, a fundação da refatoração da interface, a fase 7 e as entregas da fase 6 que já estão em produção estão no [histórico](2026-11-16-roadmap-historico.md), com a situação de cada uma.

## Fase 6 — Usuários e módulos · o que ainda está em aberto

Design: `docs/superpowers/specs/2026-11-21-usuarios-e-modulos-design.md`. Plano: `docs/superpowers/plans/2026-11-21-fase6-usuarios-e-modulos.md`. As entregas da 6.1 à 6.325.1 estão no [histórico](2026-11-16-roadmap-historico.md), uma linha por entrega com o PR.

| Entrega | O que traz | Situação |
|---|---|---|
| 6.210.6 | Ocorrências: abrir o aplicativo sem sinal, instalado no celular (o resto do módulo, da 6.210.1 à 6.210.5, está em produção) | sem plano; espera a decisão do usuário sobre guardar no aparelho a cópia das ocorrências, com o estado das vítimas (LGPD), e o corpo das ações guardadas sem sinal |
| 6.82 (resto) | A tela da escala dos oficiais refeita inteira. O serviço do saldo marcado no cadastro da escala saiu na 6.313.1, e os oficiais de outras unidades na 6.313.2 | sem plano; espera a entrevista com o escalante dos oficiais |

**Espera o usuário, de entregas já no ar:**

- **O mapa das Ocorrências** fica no estado "sem mapa" até a conta do Google Cloud da unidade e a chave na Vercel ([passo a passo](../../mapa-do-google-passo-a-passo.md)).
- **A seção sem endereço próprio no mapa das unidades** (6.102.7): ela não pode ter posição e nunca aparece como "A sua unidade". Opções: (a) deixar como está; (b) permitir a posição sem endereço próprio; (c) destacar a unidade de cima mais próxima que tem posição. A DESENVOLVIMENTO e a PLANEJAMENTO recomendam a (c), que não pede cadastro novo.

## Fase 8 — Primeiro mês real · concluída em 30/12/2026

Encerrada por decisão do usuário de 30/12/2026.

- **Piloto na 1ª SB:** a escala de dezembro feita à mão no sistema, em paralelo com as planilhas.
- **Distribuições automáticas:** cumpridas por decisão do usuário (18/12/2026). A pré-escala do Pronto e as funções padrão automatizam o que importa, e o JES e o Saldo ficam à mão. O motor guarda `distribuirCotas` e `distribuirAdm`, sem uso. Com isso, saem as perguntas abertas das distribuições: a ordem dos buracos do Pronto, o saldo que não cabe, a cota como limite das vagas e a compulsória.
- **Gerar documento:** o PDF da escala do mês e do Efetivo do dia, com o histórico dos documentos, e a planilha das alocações para backup (6.275, 30/12).
- **Escala por militar:** foi para a fase 9, junto com as permutas (decisão de 3/12).
- **As melhorias 6.x:** seguem a mesma numeração; da 6.325 em diante são da fase 9.

**O que sobrou e para onde foi (decisão do usuário de 30/12/2026):**
- **O mesmo modelo de guarnição mais de uma vez no dia** (P-30; por exemplo, duas ABT): em modelagem com a CONCEPÇÃO. Depois vira entrega.
- **O painel do dia mais leve** (42 consultas com uma escala e três faixas, e cresce com cada faixa): vai para a consolidação técnica (diretriz 3 da [análise do projeto](2026-12-29-analise-do-projeto.md)).
- **As pendências técnicas das distribuições** (`distribuirAdm` sem `servico`, o B de D+1 no noturno de 24h, a comparação de nomes): o motor está sem uso; ficam para a consolidação técnica, se ele voltar a ser usado.
- **`ADM_CUMPRE_CARGA` (P-34) e a prioridade da cota (P-35):** continuam sem prioridade.

## Fase 9 — Operação diária · em andamento

**Numeração (decisão do usuário de 31/12/2026):** as entregas desta fase se numeram 9.1, 9.2…, e não mais 6.x. A 9.1 são as guarnições (antes 6.326), a 9.2 o documento da permuta para o SEI (antes 6.327) e a 9.3 a marca Nexus (antes 6.328). Até a 6.325.1, os números ficam como estão.

| Entrega | O que traz | Situação |
|---|---|---|
| 9.1 | Várias guarnições do mesmo modelo no mesmo dia (ideia `docs/ideias/guarnicoes-do-modelo.md`), em cinco partes: 9.1.1 a tabela `guarnicao` vira `modelo_guarnicao` (migração 0137); 9.1.2 a fundação (0138); 9.1.3 a meta e o Efetivo; 9.1.4 escalar; 9.1.5 as saídas e as ocorrências (0139). [Plano](2026-12-30-fase9-1-guarnicoes-do-modelo.md) | em execução: a 9.1.1 no PR #944, que só se mescla na janela da noite, com cópia de segurança |
| 9.2 | O documento da permuta para colar no SEI, um só para as 24 h. [Plano](2026-12-31-fase9-2-documento-da-permuta-para-o-sei.md) | em produção (#929) |
| 9.3 | A marca Nexus no site, nos documentos e nos e-mails, e a animação de entrada, versão 3. [Plano](2026-12-31-fase9-3-marca-nexus.md) | em produção (#931) |
| 9.4 | Acertos do documento para o SEI, das permutas entre seções, da Árvore e da marca. [Plano](2026-12-31-fase9-4-acertos.md) | em produção (#935) |
| 9.4.1 | Os acertos da revisão da 9.4; a linha do cargo fica "Comandante" até o QOD. [Plano](2026-12-31-fase9-4-1-acertos-da-revisao.md) | em produção (#938, #939) |
| 9.4.2 | O brasão do CBMPE em resolução maior. [Plano](2026-12-31-fase9-4-2-brasao-maior.md) | no PR #945, depois da 9.1.1 |

O que a fase traz:

- Efetivo por dia na operação: operações do período das 08h de D às 08h de D+1, motoristas de serviço, presença e impressão.
  - **A presença:** em modelagem com a CONCEPÇÃO desde 31/12/2026 (decisão do usuário): o que é e como se liga à escala executada.
- Permutas pedidas pelo militar, com o mural de ofertas, e registradas pelo gestor; cada restrição tem a sua chave (6.85, 6.140, 6.324 e 6.325). Em produção.
- **Linha do tempo, comparativo e busca de quem troca** (ideia `docs/ideias/linha-do-tempo-e-permutas.md`, de 3/12): a linha do tempo e o comparativo foram **abandonados** pelo usuário em 31/12/2026; a busca de quem troca já existe (o Permuta da Minha escala lista os serviços que podem trocar, desde a 6.140.1, e o mural).
- **Escala executada e remessa** (em produção; desenho `docs/superpowers/specs/2026-12-18-remessa-e-escala-executada-design.md`; o chefe da SB envia pelo SEI até o dia 5 do mês seguinte): a **6.273** traz o botão "Remessar" na Escala do mês (liga depois do último turno do mês; quem publica remessa; o número do SEI opcional; trava a escala; gera o PDF "Escala executada" com a folha das permutas e das alterações registradas; o administrador desfaz com justificativa; na dos oficiais encerra o saldo do mês) e a **6.274** mostra em Escalas da corporação quantas escalas foram remessadas e quantas faltam, com o prazo.

**Entrega:** o escalante passa o mês inteiro no sistema, do dia 1 ao envio da escala executada. **Cumprida:** a escala de janeiro de 2027 foi feita toda no sistema (usuário, 31/12/2026). A fase fecha com a 9.1 e a presença (a 9.2 e a 9.3 já estão no ar); depois vem a fase 10.

## Fase 10 — Regras novas · planejada

- Regras validadas no laboratório, na ordem em que forem aprovadas: operações por função (B38/RN-81), equilíbrio de situações boas e ruins na compulsória (RN-43), causas de não ativação.
- A ajuda distribuída pelas telas, onde for necessária (não há tela de Ajuda), incluindo o roteiro do mês.
- A importação do Google Forms saiu do roadmap; volta só se o voluntariado marcado pelo próprio militar (fase 7) não pegar.

## Fase 11 — Institucionalização · planejada

O escopo passa do 2º GB para todo o CBMPE: ideia [Nexus](../../ideias/nexus.md) (usuário, 25/12/2026), que ainda espera a conversa com a CONCEPÇÃO sobre quais sistemas se unem e em que ordem.

- Estrutura acima do GB (CBMPE › DGO › Diretorias › GB), com o seletor de unidade.
- Escalas, guarnições e cotas em qualquer nível.
- Acesso por unidade acima do GB, com um gestor por nível.
- Tela de Histórico, sobre a auditoria que existe desde a fase 1 (fora do trilho do módulo de escala; o lugar se decide na fase 11).
- Antiguidade acima do GB, pelos almanaques.
- O brasão de cada unidade como cadastro, com o de cima valendo para as de baixo (hoje é a imagem fixa do 2º GB; decisão do usuário de 31/12/2026, ao aprovar a marca Nexus).
- O horário do turno padrão por unidade: cada unidade começa o seu turno padrão no seu horário (ex.: o 2º GB às 8h, o GBS às 7h). Hoje o horário é o dos turnos do serviço, que as unidades herdam de cima (o Pronto do CBMPE), e por isso é um só para todas (pedido do usuário de 31/12/2026; toca a herança e a especialização-molde de 22/12).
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
