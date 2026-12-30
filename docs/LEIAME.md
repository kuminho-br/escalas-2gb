# Documentação do projeto

Índice dos documentos do Sistema de Escalas 2º GB: o que é cada um, quem cuida e se ainda vale. Quem cuida deste índice é a sessão de DOCUMENTAÇÃO.

## Como a documentação está organizada

- **O repositório é a versão oficial** de todos os documentos. O que existia só no claude.ai (catálogo de regras, glossário, diagrama de atividades, ER da meta de ativação) foi trazido em 20/11/2026 e passa a ser editado aqui.
- Cada documento tem **um lugar só** e **um dono** (coluna "Quem cuida").
- Documento novo entra neste índice no mesmo PR que o cria.
- **Sem adendos** (desde 20/11/2026): a mudança vai direto no texto do documento, que diz como as coisas estão hoje, e a decisão ganha uma linha em [decisoes.md](decisoes.md) no mesmo PR. O histórico fica no registro e no git.
- **Página publicada** (artefato do claude.ai feito a partir de um documento) é só uma vista dele: vale o arquivo do repositório, e o rodapé da página diz isso. A página é gerada do arquivo da `main` por um script guardado em `docs/ferramentas/`, e quem cuida dela a gera de novo a cada mudança mesclada no arquivo. As páginas estão em [Páginas publicadas](#páginas-publicadas).
- A situação diz se o documento vale: `vigente`, `em execução`, `concluído` (descreve algo já feito; serve de histórico), `superado` (não usar) ou `rascunho`.

## Para começar

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [CLAUDE.md](../CLAUDE.md) | Instruções para toda sessão: onde está cada coisa, como trabalhar, papéis, princípios | DOCUMENTAÇÃO | vigente |
| [prototipo/CLAUDE.md](../prototipo/CLAUDE.md) | Regras do clasp e da planilha, só para quem mexe no protótipo | DOCUMENTAÇÃO | vigente |
| [casos/LEIAME.md](../casos/LEIAME.md) | Casos gravados do protótipo, referência do motor | DESENVOLVIMENTO | vigente |

## Negócio

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [negocio/regras/LEIAME.md](negocio/regras/LEIAME.md) | Catálogo de regras (RN-XX), dividido por assunto (o LEIAME da pasta lista os arquivos); segunda conferência em 25/11/2026 | DOCUMENTAÇÃO | vigente |
| [negocio/glossario.md](negocio/glossario.md) | Termos do domínio na linguagem do sistema novo (reescrito em 25/11/2026; atualizado em 05/12/2026) | DOCUMENTAÇÃO | vigente |
| [negocio/glossario-pendencias.md](negocio/glossario-pendencias.md) | Perguntas em aberto do glossário (G2 a G9) e divergências | DOCUMENTAÇÃO | vigente |
| [negocio/processo-do-mes.md](negocio/processo-do-mes.md) | Diagrama de atividades do mês, do formulário à escala executada | DOCUMENTAÇÃO | rascunho (E1 a E7 em aberto) |

## Sistema

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [decisoes.md](decisoes.md) | Registro de decisões: as mais recentes da fase em andamento (desde 4/12/2026), uma linha por decisão, da mais velha para a mais nova, com onde está o resultado | PLANEJAMENTO | vigente |
| [decisoes/fase-6-22-a-23-11.md](decisoes/fase-6-22-a-23-11.md), [fase-6-24-a-27-11.md](decisoes/fase-6-24-a-27-11.md), [fase-6-28-a-30-11.md](decisoes/fase-6-28-a-30-11.md) e [fase-6-01-a-03-12.md](decisoes/fase-6-01-a-03-12.md) | Decisões da fase 6 de 22/11 a 3/12/2026, por período (divididas em 06/12/2026 para caber na régua) | PLANEJAMENTO | vigente |
| [decisoes/fases-0-a-4.md](decisoes/fases-0-a-4.md), [decisoes/fase-5.md](decisoes/fase-5.md) e [decisoes/fase-7.md](decisoes/fase-7.md) | Decisões das fases já fechadas (fases 0 a 5, de 16 a 21/11/2026; fase 7, de 24 e 25/11/2026) | PLANEJAMENTO | concluído |
| [superpowers/specs/2026-11-16-migracao-design.md](superpowers/specs/2026-11-16-migracao-design.md) | Como o sistema é pensado hoje: decisões técnicas (D1 a D7), atores, cadastros, montagem da escala e módulos | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-16-esquema-banco.md](superpowers/specs/2026-11-16-esquema-banco.md) | Esquema do banco: o índice e o que é de todo o banco; uma seção por tabela, com o sentido de cada uma, nos arquivos abaixo (o diagrama fica no DER) | DESENVOLVIMENTO | vigente (toda tabela até a migração 0087) |
| [estrutura-e-pessoas.md](superpowers/specs/2026-11-16-esquema-banco/estrutura-e-pessoas.md), [cadastros-e-escalas.md](superpowers/specs/2026-11-16-esquema-banco/cadastros-e-escalas.md), [mes.md](superpowers/specs/2026-11-16-esquema-banco/mes.md), [oficiais.md](superpowers/specs/2026-11-16-esquema-banco/oficiais.md), [comunicacao.md](superpowers/specs/2026-11-16-esquema-banco/comunicacao.md) e [instrucao-e-laboratorio.md](superpowers/specs/2026-11-16-esquema-banco/instrucao-e-laboratorio.md) | As seções do esquema do banco, por assunto | DESENVOLVIMENTO | vigente |
| [der/LEIAME.md](der/LEIAME.md) | DER do banco: o diagrama entidade-relacionamento em Mermaid, um desenho por bloco e a visão geral, gerado das migrações (não se edita à mão) | DOCUMENTAÇÃO | vigente (gerado até a migração mais recente a cada atualização) |
| [superpowers/specs/2026-11-16-telas.md](superpowers/specs/2026-11-16-telas.md) | Identidade visual, navegação e cada tela | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-18-ordem-de-escala-e-acumulo-design.md](superpowers/specs/2026-11-18-ordem-de-escala-e-acumulo-design.md) | Ordem de escala e acúmulo de funções | PLANEJAMENTO | concluído |
| [superpowers/specs/2026-11-19-voluntariado-por-faixa-design.md](superpowers/specs/2026-11-19-voluntariado-por-faixa-design.md) | Voluntariado por faixa de horário, com 4 adendos | PLANEJAMENTO | concluído (a consolidar) |
| [superpowers/specs/2026-11-20-meta-de-ativacao-design.md](superpowers/specs/2026-11-20-meta-de-ativacao-design.md) | Meta de ativação e Efetivo do dia | PLANEJAMENTO | concluído |
| [superpowers/specs/2026-11-20-grade-geral-design.md](superpowers/specs/2026-11-20-grade-geral-design.md) | Grade geral (entrega 4) | PLANEJAMENTO | concluído |
| [superpowers/specs/2026-11-20-grade-geral-ux-design.md](superpowers/specs/2026-11-20-grade-geral-ux-design.md) | Ajustes de interface da grade geral | PLANEJAMENTO | concluído |
| [casos-de-uso.md](casos-de-uso.md) | Quem pode fazer o quê: os módulos, a matriz e um diagrama para o militar comum e cada nível de acesso (auxiliar, gestor, coordenador, administrador) | DOCUMENTAÇÃO | vigente (conferido em 25/11/2026) |
| [superpowers/specs/2026-11-20-sintese-design-e-roadmap-design.md](superpowers/specs/2026-11-20-sintese-design-e-roadmap-design.md) | Intervenção para sintetizar o design e o roadmap | DOCUMENTAÇÃO (desenho); PLANEJAMENTO (execução) | vigente |
| [superpowers/specs/2026-11-20-limpeza-da-fase-3-design.md](superpowers/specs/2026-11-20-limpeza-da-fase-3-design.md) | Limpeza das pendências da fase 3 | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-20-peculio-design.md](superpowers/specs/2026-11-20-peculio-design.md) | Pecúlio do 2º GB (fase 5): estrutura da ficha, rastreio e interface com a escala | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-21-usuarios-e-modulos-design.md](superpowers/specs/2026-11-21-usuarios-e-modulos-design.md) | Usuários e módulos (fase 6): contas, papéis, unidade de trabalho e tela inicial | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-22-escala-dos-oficiais-design.md](superpowers/specs/2026-11-22-escala-dos-oficiais-design.md) | Escala dos oficiais (entrega paralela P1): cota, saldo e regras; mockup em `telas/escala-dos-oficiais/mockup.html` | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-20-transicao-login-design.md](superpowers/specs/2026-11-20-transicao-login-design.md) | Transição do login (as mangueiras), versão 2 de 26/11/2026; mockups em `telas/transicao-login/mockup.html` (versão 1) e `telas/refatoracao/entrada/index.html` (versão 2) | DESIGN | versões 1 e 2 aprovadas (a 2 em 26/11/2026) |
| [superpowers/specs/2026-11-23-refatoracao-da-interface-design.md](superpowers/specs/2026-11-23-refatoracao-da-interface-design.md) | Refatoração da interface: achados da análise, direção proposta e necessidades de implementação | DESIGN | vigente (direção e decisões D1 a D4 aprovadas em 23/11/2026) |
| [superpowers/specs/2026-11-23-sistema-de-estilo-design.md](superpowers/specs/2026-11-23-sistema-de-estilo-design.md) | Diretrizes gerais da interface: valores dos tokens e medidas dos componentes (blocos N1 e N2 da refatoração) e a organização dos mockups em áreas | DESIGN | aprovado |
| [superpowers/specs/2026-11-23-camadas-de-visao-design.md](superpowers/specs/2026-11-23-camadas-de-visao-design.md) | Camadas de visão e o chefe de divisão: ver separado de editar, a borda nas Configurações, a consulta e as escalas só para leitura | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-23-arvore-generica-design.md](superpowers/specs/2026-11-23-arvore-generica-design.md) | Árvore genérica e configurações gerais | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-23-oficiais-escala-comum-design.md](superpowers/specs/2026-11-23-oficiais-escala-comum-design.md) | Escala dos oficiais como escala comum e dias vermelhos | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-23-oficiais-tela-de-escalar-design.md](superpowers/specs/2026-11-23-oficiais-tela-de-escalar-design.md) | A tela de escalar dos oficiais | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-24-ficha-da-escala-e-militar-externo-design.md](superpowers/specs/2026-11-24-ficha-da-escala-e-militar-externo-design.md) | Ficha do militar na escala, Escala do mês e militar externo | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-24-choque-universal-design.md](superpowers/specs/2026-11-24-choque-universal-design.md) | Choque de horário universal, o expediente do Adm e a cota de saldo à vista | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-24-pre-escala-turnos-e-expediente-design.md](superpowers/specs/2026-11-24-pre-escala-turnos-e-expediente-design.md) | A pré-escala só nos turnos e com o expediente do Adm | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-24-deploy-so-com-codigo-design.md](superpowers/specs/2026-11-24-deploy-so-com-codigo-design.md) | Deploy só quando o código muda (caminho 1 do Vercel) | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-24-peculio-geral-e-atualizacao-em-lote-design.md](superpowers/specs/2026-11-24-peculio-geral-e-atualizacao-em-lote-design.md) | Pecúlio Geral: as views, a pesquisa com filtros e a atualização em lote | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-25-fase7-visualizacao-de-escalas-design.md](superpowers/specs/2026-11-25-fase7-visualizacao-de-escalas-design.md) | Fase 7: o militar marca o voluntariado, os estados da escala e a visualização de escalas | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md](superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md) | Herança de configurações e travas (6.98): o desenho, dividido em dez partes | PLANEJAMENTO | vigente (partes 1 a 5 em produção; 6 a 10 esperam ordem) |
| [superpowers/specs/2026-11-25-unidade-pelo-caminho-de-siglas-design.md](superpowers/specs/2026-11-25-unidade-pelo-caminho-de-siglas-design.md) | Desenho curto: a unidade pelo caminho de siglas nas planilhas | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-30-estrutura-e-competencias-design.md](superpowers/specs/2026-11-30-estrutura-e-competencias-design.md) | Estrutura organizacional e competências: a árvore como linha de comando, a competência na unidade (assunto e alcance), o rótulo da lotação pelas marcas do tipo e os acoplamentos a eliminar | DOMÍNIO | aprovado |
| [superpowers/specs/2026-12-02-tela-inicial-v4-design.md](superpowers/specs/2026-12-02-tela-inicial-v4-design.md) | Tela inicial, versão 4 (proposta F, aprovada em 02/12/2026): tema escuro, a foto do login com a saudação e a busca, avisos ao lado, links úteis, módulos pelo uso, missões, publicações, rodapé com o mapa das unidades e o game feel; mockup em `telas/refatoracao/inicio-v4/index.html` | DESIGN | aguardando plano |
| [superpowers/specs/2026-12-05-enquete-destaques-design.md](superpowers/specs/2026-12-05-enquete-destaques-design.md) | Enquete dos destaques do 2º GB: a experiência (a votação em duas missões, o cartão com a chama em volta na tela inicial e o acompanhamento dos oficiais); regras em `ideias/enquete-destaques.md`; mockups em `telas/refatoracao/enquete/index.html` | DESIGN | aprovado; plano da 6.122 pronto |

## Controle da documentação

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [relatorio-documentacao.md](relatorio-documentacao.md) | Último relatório da checagem, feita quando o usuário pede (sobrescrito a cada vez; o histórico está no git) | DOCUMENTAÇÃO | vigente |
| [ferramentas/checar-documentacao.sh](ferramentas/checar-documentacao.sh) | Script que mede a régua abaixo e imprime o relatório | DOCUMENTAÇÃO | vigente |
| [ferramentas/gerar-pagina-glossario.py](ferramentas/gerar-pagina-glossario.py) | Gera a página publicada do glossário a partir do `glossario.md` (modelo em `pagina-glossario.tpl.html`) | DOMÍNIO | vigente |
| [ferramentas/pagina-glossario.tpl.html](ferramentas/pagina-glossario.tpl.html) | Modelo da página publicada do glossário, usado pelo gerador acima | DOMÍNIO | vigente |
| [ferramentas/der/gerar-der.mjs](ferramentas/der/gerar-der.mjs) | Gera o DER (`der/*.md`) e a página publicada dele a partir das migrações; o agrupamento das tabelas fica em [blocos.json](ferramentas/der/blocos.json) e o modelo da página em [pagina-der.tpl.html](ferramentas/der/pagina-der.tpl.html) | DOCUMENTAÇÃO | vigente |

## Planos

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [superpowers/plans/2026-11-16-roadmap-migracao.md](superpowers/plans/2026-11-16-roadmap-migracao.md) | Roadmap: a ordem das fases, a situação de cada entrega e as pendências conhecidas | PLANEJAMENTO | vigente |
| [pendencias.md](pendencias.md) | Pendências conhecidas, achadas nas revisões e validações, ainda sem entrega | PLANEJAMENTO | vigente |
| [superpowers/plans/LEIAME.md](superpowers/plans/LEIAME.md) | Índice dos planos: um por entrega ou lote, com a situação de cada um | DOCUMENTAÇÃO | vigente |

## Ideias

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [ideias/LEIAME.md](ideias/LEIAME.md) | Ideias novas de domínio ou escopo, antes do roadmap: uma por arquivo, com perguntas em aberto e esboço da estrutura | CONCEPÇÃO | vigente |

## Telas e mockups

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [telas/telas-v12-anonimizado.html](telas/telas-v12-anonimizado.html) | Esboços aprovados das telas (versão 12), com dados anonimizados | PLANEJAMENTO | vigente como referência |
| [telas/login-e-inicio/mockup.html](telas/login-e-inicio/mockup.html) | Login e tela inicial aprovados | PLANEJAMENTO | concluído |
| [telas/mockup-voluntariado-faixas.html](telas/mockup-voluntariado-faixas.html) | Voluntariado por faixa de horário | PLANEJAMENTO | concluído |
| [telas/mockup-entrega-2-4.html](telas/mockup-entrega-2-4.html) | Acabamento do voluntariado e da Escala do mês | PLANEJAMENTO | concluído |
| [telas/analise-da-interface/evidencias.html](telas/analise-da-interface/evidencias.html) | Fotos das telas de 23/11/2026 com as marcas da análise da interface (dados fictícios) | DESIGN | concluído |
| [telas/refatoracao/index.html](telas/refatoracao/index.html) | Manual de Identidade Visual: o índice em partes numeradas (a identidade visual, com os catálogos de cores, peças, movimento e documentos; depois uma parte por módulo; o Arquivo das pranchas substituídas), com o sumário, a busca, o estado e as seções de cada prancha | DESIGN | vigente; reorganizado em 19/12/2026 |
| [telas/refatoracao/diretrizes-gerais/index.html](telas/refatoracao/diretrizes-gerais/index.html) | Área "Diretrizes gerais": identidade, cores, letra, ícones, placa e encaixe, componentes, resposta do sistema e moldura da tela (dados fictícios) | DESIGN | aprovado |
| [telas/refatoracao/tela-inicial/index.html](telas/refatoracao/tela-inicial/index.html) | Área "Tela inicial": a cena de combate menor, com a saudação, os próximos serviços em cartões e os avisos; embaixo, os atalhos e o próximo serviço (dados fictícios). A tela em si está em `inicio.css` e `inicio.js`, que a área Entrada reaproveita | DESIGN | versão 3 aprovada em 26/11/2026 (entregas 6.55 e 6.61) |
| [telas/refatoracao/inicio-v4/index.html](telas/refatoracao/inicio-v4/index.html) | Área "Tela inicial, versão 4": seis propostas no tema escuro (a F, a versão de produção aprovada em 02/12; a E e a D, que juntam as três primeiras: Sala de operações, Quadro de prontidão e Portal do quartel), no computador e no celular (dados de exemplo) | DESIGN | versão 4 em revisão |
| [telas/refatoracao/inicio-v5/index.html](telas/refatoracao/inicio-v5/index.html) | Tela inicial, versão 5 (item 194): três colunas (missões, módulos, publicações), blocos com arte própria e borda visível com pouca luz, o módulo em evidência pegando fogo, a tela nova de Missões e as Configurações em dois blocos, no computador e no celular (dados de exemplo) | DESIGN | aprovada em 13/12/2026 |
| [telas/refatoracao/voluntariado/index.html](telas/refatoracao/voluntariado/index.html) | Voluntariado sem coleta (item 197): o calendário editável de hoje até o fim do mês seguinte, os horários ocupados pelos serviços, a marca travada, "Ver o voluntariado de", as correções, o lembrete da tela inicial e o quadro da coleta que sai, no computador e no celular (dados de exemplo) | DESIGN | com a PLANEJAMENTO desde 13/12/2026; espera a revisão do usuário |
| [telas/refatoracao/notas/index.html](telas/refatoracao/notas/index.html) | As notas de escalas (item 223): a marca de quem tem nota na Grade e nas listas de escolha (faixa vinho na borda e a espiada das notas) e o quadro "Notas"; no item 228, o quadro em quadrados com os detalhes no botão i e a nota dentro do cartão da lista de escolha (dados de exemplo) | DESIGN | aprovada em 17/12/2026, com o item 228; com a PLANEJAMENTO |
| [telas/refatoracao/temas/index.html](telas/refatoracao/temas/index.html) | Temas claro e escuro (item 195): a tela inicial clara, a Grade, a Escala do mês e a janela "Escolher militar" no escuro, a escolha em "Minhas preferências", as cores dos serviços nos dois temas e a tabela das cores de cada tema (dados de exemplo) | DESIGN | aprovada em 15/12/2026; com a PLANEJAMENTO |
| [telas/refatoracao/video-afastamento/roteiro.md](telas/refatoracao/video-afastamento/roteiro.md) | Vídeo do módulo Escalas, "Afastamentos do militar" (3 min 48 s, deitado, com legendas): o que o usuário decidiu, como é gravado, o cenário de dados inventados e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos, a folha do PDF do Efetivo do dia e a API do vídeo | DESIGN | versão 4 aprovada em 25/12/2026; com a UNIVERSIDADE |
| [telas/refatoracao/video-historico-funcional/roteiro.md](telas/refatoracao/video-historico-funcional/roteiro.md) | Vídeo do módulo Pecúlio, "Histórico funcional do militar" (2 min 43 s, deitado, com legendas): o que o usuário decidiu, como é gravado, o cenário de dados inventados e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e a API do vídeo | DESIGN | versão 1 aprovada em 26/12/2026, com a UNIVERSIDADE; versão 2 (o clique no sumário à vista), para a revisão do usuário |
| [telas/refatoracao/video-cotas/roteiro.md](telas/refatoracao/video-cotas/roteiro.md) | Vídeo 2.6 do curso, "Cotas", versão de desktop (4 min 51 s, deitado, com legendas): o que o usuário decidiu, como é gravado, o cenário de dados inventados e as cenas com as legendas; a versão de celular, da tela antiga, foi aposentada; a pasta guarda a cena, o roteiro em passos e a API do vídeo | DESIGN | versão 1 de desktop aprovada em 28/12/2026; com a UNIVERSIDADE |
| [telas/refatoracao/video-permutas/roteiro.md](telas/refatoracao/video-permutas/roteiro.md) | Vídeo do módulo Escalas, "Permutas pela Grade geral (escalante e gestor)" (4 min 41 s, deitado, com legendas): o que o usuário decidiu, como é gravado (com duas contas, a do escalante e a do gestor), o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e o cenário. O MP4 fica fora do repositório | DESIGN | versão 2, para a revisão do usuário |
| [telas/refatoracao/video-grade-geral/roteiro.md](telas/refatoracao/video-grade-geral/roteiro.md) | Série de três vídeos do módulo Escalas sobre a Grade geral (ler, consultar, mexer; deitados, com legendas): o que o usuário decidiu, como é gravada (um motor para os três, com o relógio no dia do cenário), o cenário único de dados inventados, as cenas com as legendas e onde se afasta dos roteiros da UNIVERSIDADE; a pasta guarda as cenas, os roteiros em passos e o cenário. Os MP4 ficam fora do repositório | DESIGN | vídeos 1 (3 min 14 s), 2 (2 min 55 s) e 3 (3 min 8 s): versão 1, para a revisão do usuário |
| [telas/refatoracao/video-funcoes-padrao/roteiro.md](telas/refatoracao/video-funcoes-padrao/roteiro.md) | Vídeo do módulo Escalas, "Funções padrão" (4 min 37 s, deitado, com legendas): o que o usuário decidiu, como é gravado, o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e a API do vídeo | DESIGN 2 | versão 2 aprovada em 28/12/2026; com a UNIVERSIDADE |
| [telas/refatoracao/video-efetivo-do-dia/roteiro.md](telas/refatoracao/video-efetivo-do-dia/roteiro.md) | Vídeo do módulo Escalas, "Efetivo do dia" (4 min 25 s, deitado, com legendas), sobre a tela da Confecção de escalas (ler o dia, escalar ali mesmo, a meta do dia e o PDF): o que o usuário decidiu, como é gravado, o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos, a folha do PDF do Efetivo do dia e a API do vídeo. O MP4 fica fora do repositório | DESIGN | versão 1 de 29/12/2026, para a revisão do usuário |
| [telas/refatoracao/video-painel-do-mes/roteiro.md](telas/refatoracao/video-painel-do-mes/roteiro.md) | Vídeo do módulo Escalas, "Painel do mês" (3 min 15 s, deitado, com legendas), sobre os quatro modos do painel (Serviços, Guarnições, Cotas e Funções): o que o usuário decidiu, como é gravado, o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e a API do vídeo. O MP4 fica fora do repositório | DESIGN | versão 1 de 29/12/2026, para a revisão do usuário |
| [telas/refatoracao/video-formas-de-escalar/roteiro.md](telas/refatoracao/video-formas-de-escalar/roteiro.md) | Vídeo do módulo Escalas, "As formas de escalar" (3 min 42 s, deitado, com legendas), o mapa que aponta qual tela usar em cada situação, com o selo do vídeo que detalha cada forma: o que o usuário decidiu, como é gravado, o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e a API do vídeo. O MP4 fica fora do repositório | DESIGN | versão 1 de 29/12/2026, para a revisão do usuário |
| [telas/refatoracao/video-acumulo-de-funcoes/roteiro.md](telas/refatoracao/video-acumulo-de-funcoes/roteiro.md) | Vídeo do módulo Escalas, "O acúmulo de funções" (4 min 20 s, deitado, com legendas): o que é, como se faz em cada tela e o que muda no resto do sistema; o que o usuário decidiu, como é gravado, o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e a API do vídeo. O MP4 fica fora do repositório | DESIGN | versão 1 de 29/12/2026, para a revisão do usuário |
| [telas/refatoracao/video-habilitacoes-e-cnh/roteiro.md](telas/refatoracao/video-habilitacoes-e-cnh/roteiro.md) | Vídeo "Habilitações e CNH" (4 min 24 s, deitado, com legendas), sobre a CNH e o quadro de motoristas: onde se atualizam e onde pesam no resto do sistema; o que o usuário decidiu, como é gravado, o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e a API do vídeo. O MP4 fica fora do repositório | DESIGN | versão 1 de 29/12/2026, para a revisão do usuário |
| [telas/refatoracao/video-primeiro-acesso/roteiro.md](telas/refatoracao/video-primeiro-acesso/roteiro.md) | Vídeo "Primeiro acesso" (3 min 20 s, celular em pé, com legendas): a senha provisória pela Seção de Pessoal, o código por e-mail e o "Esqueci minha senha"; o que o usuário decidiu, como é gravado, o cenário de dados inventados, as cenas com as legendas e onde se afasta do roteiro da UNIVERSIDADE; a pasta guarda a cena, o roteiro em passos e a API do vídeo, que guarda o e-mail em vez de enviar. O MP4 fica fora do repositório | DESIGN | versão 1 de 29/12/2026, para a revisão do usuário |
| [telas/refatoracao/video-voluntariado/roteiro.md](telas/refatoracao/video-voluntariado/roteiro.md) | Vídeo de 60 s para ensinar o militar a preencher o voluntariado (vertical, só legendas e trilha): o roteiro aprovado e o que refaz o vídeo (cena em HTML, gravação dos quadros e trilha). O MP4 fica fora do repositório | DESIGN | roteiro aprovado em 16/12/2026; vídeo pronto para a sua revisão |
| [telas/refatoracao/ocorrencias/index.html](telas/refatoracao/ocorrencias/index.html) | Registro de ocorrências, prancha 1, o serviço: a tela do despachante no computador e no celular, o celular do chefe da guarnição, os formulários, as guarnições do dia, o mapa e o que fica guardado sem sinal (dados de exemplo) | DESIGN | aprovada em 15/12/2026; com a PLANEJAMENTO |
| [telas/refatoracao/ocorrencias/gestao.html](telas/refatoracao/ocorrencias/gestao.html) | Registro de ocorrências, prancha 2, depois do serviço: a tabela e o histórico, o Espelho do Mapa, o relatório de incêndios florestais, quem despacha e os cadastros (dados de exemplo) | DESIGN | aprovada em 15/12/2026; com a PLANEJAMENTO |
| [telas/refatoracao/ficha-do-peculio/index.html](telas/refatoracao/ficha-do-peculio/index.html) | Área "Ficha do Pecúlio e notas do militar" (item 48): a ficha do militar no Pecúlio e nas Escalas, no estilo da Minha ficha, com os pedidos no campo, e as notas com prazo que viram Missão, com alternativas (dados de exemplo) | DESIGN | aprovada em 06/12/2026 |
| [telas/refatoracao/guarnicao/index.html](telas/refatoracao/guarnicao/index.html) | Área "A guarnição sem limite e a madrugada" (itens 138 e 139): a guarnição sem número máximo de militares e a faixa das 00h às 08h no Efetivo por dia, com alternativas, no computador e no celular (dados de exemplo) | DESIGN | aprovada em 06/12/2026 |
| [telas/refatoracao/proximo-servico/index.html](telas/refatoracao/proximo-servico/index.html) | Área "O detalhe do próximo serviço" (item 150): a placa de "Seus próximos serviços" abre o serviço, com a escala e a guarnição; duas formas, os estados e o game feel, no computador e no celular (dados de exemplo) | DESIGN | aprovada em 06/12/2026 |
| [telas/refatoracao/peculio-geral/index.html](telas/refatoracao/peculio-geral/index.html) | Área "Pecúlio Geral" (item 23): a busca de militares com o desenho novo e as três propostas do "não" nos filtros, no computador e no celular (dados de exemplo) | DESIGN | aprovada em 07/12/2026 |
| [telas/refatoracao/painel-do-mes/index.html](telas/refatoracao/painel-do-mes/index.html) | Área "Painel do mês das escalas": a primeira peça do painel, o gráfico de horas por dia de serviço, com a frase do mês, a linha da média, os modos Serviços, Guarnições e Cotas (três paletas), o filtro de estado e o detalhe do dia, no computador e no celular (dados de exemplo) | DESIGN | aprovada em 07/12/2026 (pranchas 1 e 2) |
| [telas/refatoracao/minha-escala/index.html](telas/refatoracao/minha-escala/index.html) | Área "Minha escala e as permutas do militar" (item 157): o próximo serviço em destaque, a lista curta, as abas Serviços e Permutas, o mural de ofertas e a janela "Permuta" com dois caminhos, no computador e no celular (dados de exemplo) | DESIGN | aprovada em 08/12/2026 |
| [telas/refatoracao/visualizacao/index.html](telas/refatoracao/visualizacao/index.html) | Área "Visualização de escalas e o documento" (itens 158 a 161): o Efetivo do dia e a Grade só leitura na Visualização, a escala aberta que obedece ao cadastro e o documento em PDF (a escala do mês e o efetivo do dia), no computador e no celular (dados de exemplo); a prancha 2 (`efetivo-em-pdf.html`) refaz o efetivo do dia em PDF; a prancha 3 (`resumo-por-militar.html`) acrescenta o resumo por militar à escala do mês; a prancha 4 (`afastado-que-manteve.html`) mostra o afastado que manteve o serviço como uma permuta | DESIGN | aprovada em 09/12/2026; prancha 2 aprovada em 10/12/2026; prancha 3 aprovada em 11/12/2026; prancha 4 aprovada em 13/12/2026 |
| [telas/refatoracao/motorista/index.html](telas/refatoracao/motorista/index.html) | Área "A marca de motorista na Grade geral" (item 162): o ícone de carro de passeio (CNH B) ou de carro de bombeiros (C, D ou E) com a letra da categoria na placa da linha, na cor da barra de saldo e em cima dela; os dois ícones, o ponto aberto e o celular em tela cheia (dados de exemplo) | DESIGN | aprovada em 09/12/2026 (prancha 2) |
| [telas/refatoracao/minha-ficha/index.html](telas/refatoracao/minha-ficha/index.html) | Área "Minha ficha: consultar, pedir e decidir" (item 146): a ficha do militar, a fila "Atualizações pedidas" com o "Em análise" e o PDF da ficha, com alternativas para cada ponto (dados de exemplo) | DESIGN | aprovada em 06/12/2026 |
| [telas/refatoracao/escala-do-mes/index.html](telas/refatoracao/escala-do-mes/index.html) | Área "Escala do mês: permuta, indicadores e removidos" (item 140): a tela de hoje e três alternativas para a permuta, os indicadores da placa, os removidos e a divisória entre os turnos, nas escalas Ordinário e PE Seguro (dados de exemplo) | DESIGN | prancha 1: a comparação |
| [telas/refatoracao/escala-do-mes/aprovada.html](telas/refatoracao/escala-do-mes/aprovada.html) | A versão aprovada da Escala do mês (item 140: 1A, 2B, 3B, 4C), em tela larga e no celular, com as medidas e o comportamento | DESIGN | prancha 2: aprovada em 06/12/2026 |
| [telas/refatoracao/escala-do-mes/funcoes-padrao.html](telas/refatoracao/escala-do-mes/funcoes-padrao.html) | Funções padrão do Pronto e "Zerar escala" (item 196): os botões na Escala do mês, a janela das funções padrão (equipes em painéis, listas com o que cabe, "Salvar padrões"), a prévia da pré-escala com os avisos e a confirmação de zerar (dados de exemplo) | DESIGN | prancha 3: aprovada em 13/12/2026 |
| [telas/refatoracao/enquete/index.html](telas/refatoracao/enquete/index.html) | Área "Enquete dos destaques": a votação em duas missões, o cartão com a chama em volta na tela inicial e o acompanhamento dos oficiais, no computador e no celular (dados de exemplo; imagens geradas, de pessoas que não existem) | DESIGN | versão 1 em revisão |
| [telas/refatoracao/enquete/oficial.html](telas/refatoracao/enquete/oficial.html) | Área "Enquete: o oficial que vota" (item 145): a tela final do voto do oficial e a volta à tela inicial, com os quadros da animação | DESIGN | aprovada em 06/12/2026 (1A e 2A) |
| [telas/refatoracao/entrada/index.html](telas/refatoracao/entrada/index.html) | Área "Entrada": o login com a foto nova do quartel e a animação das mangueiras, versão 2 (mais brasas, que viram cinza), pousando no quadro da tela inicial (dados fictícios) | DESIGN | versão 2 aprovada em 26/11/2026 pelo usuário |
| [telas/refatoracao/historico-de-rastreio/index.html](telas/refatoracao/historico-de-rastreio/index.html) | Área "Histórico de rastreio", seção da ficha do militar: o quadro "Hoje" e a linha do tempo das mudanças, sem os afastamentos (dados fictícios) | DESIGN | em revisão pelo usuário |
| [telas/refatoracao/dia-seguinte/index.html](telas/refatoracao/dia-seguinte/index.html) | Efetivo do dia, o dia seguinte na madrugada (item 243): a ponta das 00h às 08h de amanhã mostra apagados os militares do dia seguinte, e o toque abre esse dia; a placa apagada das duas pontas com patente, nome e matrícula; os painéis das guarnições responsivos (item 242), com um deslizador de largura (dados de exemplo) | DESIGN | aprovada em 19/12/2026 |
| [telas/refatoracao/cotas/index.html](telas/refatoracao/cotas/index.html) | Tela Cotas refeita (item 265, com os itens 260, 263 e 264), com lista e detalhe, a régua da cota, o calendário e o painel do dia fixos, "Sem cota neste dia", a cópia com prévia, a reserva do dia em traços e o celular em duas telas (dados de exemplo) | DESIGN | aprovada em 22/12/2026 |
| [telas/refatoracao/barras/index.html](telas/refatoracao/barras/index.html) | Área "Barras de contagem": o saldo do Adm, o PJES e as Diárias como barras de segmentos (prancha de escolha com sete estilos, dados de exemplo) | DESIGN | aprovada na prancha 3 (só o saldo) |
| [telas/refatoracao/grade-geral/index.html](telas/refatoracao/grade-geral/index.html) | Área "Grade geral e menu lateral": a Grade redesenhada (borda da rolagem, afastados, célula do nome, legenda, painel do dia, celular) e o menu largo com os itens de hoje (dados fictícios) | DESIGN | aprovado em 26/11/2026 (entrega B) |
| [telas/refatoracao/pesquisar/index.html](telas/refatoracao/pesquisar/index.html) | Área "Pesquisar militares", versão 2: "Selecionados" em painel lateral com agrupamento, Importar e Exportar no alto, o botão "Critérios de pesquisa" com a marca âmbar (dados fictícios) | DESIGN | aprovado em 26/11/2026 (entrega 6.63) |
| [telas/refatoracao/quiz/index.html](telas/refatoracao/quiz/index.html) | Área "Quiz da instrução" (módulo Instruções): a sessão ao vivo com três telas ligadas (quem conduz, o militar, a tela projetada), o acervo por tema, a carga da planilha e as deficiências por militar (dados de exemplo) | DESIGN | versão 1 em revisão |
| [telas/refatoracao/instrucoes/index.html](telas/refatoracao/instrucoes/index.html) | Área "Instrução do dia" (módulo Instruções): o militar, o adjunto de dia, a SICT e o painel, no computador e no celular (dados fictícios) | DESIGN | aprovado em 28/11/2026 (versão 2) |
| [telas/refatoracao/permutas/index.html](telas/refatoracao/permutas/index.html) | Área "Permutas": a marca na Grade, o modo Permutas e o painel, registrar e autorizar, o Efetivo do dia, o pedido do militar e o aceite, as configurações, o endereço da unidade e o documento para o SEI (dados fictícios) | DESIGN | versão 1 em revisão |
| [telas/refatoracao/lote/index.html](telas/refatoracao/lote/index.html) | Área "Escalar e remover em lote": a faixa do lote na Grade geral, as células travadas com o motivo, a vaga a cada clique e o remover (usa a Grade da área Permutas; dados fictícios) | DESIGN | versão 1 em revisão |
| [telas/refatoracao/escala-e-efetivo/index.html](telas/refatoracao/escala-e-efetivo/index.html) | Área "Escala do mês e Efetivo por dia": as duas telas com o dar função arrastando (ou tocando) e o "Escolher militar" em abas, entrega 6.76 (dados fictícios) | DESIGN | aprovado em 28/11/2026 (entrega 6.76) |

As versões v5 a v11 dos esboços ficam só na pasta local `.superpowers/` (fora do git) e estão superadas pela v12.

## Páginas publicadas

| Página | Vista de | Para que serve | Quem cuida | Situação |
|---|---|---|---|---|
| [Glossário do 2º GB](https://claude.ai/artifact/G1Sshh5FDAZ4RpNRXPSu7g) | [negocio/glossario.md](negocio/glossario.md) | Consulta do glossário: busca sem acento, filtro pela situação do termo, link para cada verbete e sugestões de nome e definição por verbete, guardadas na própria página (a DOMÍNIO as lê e leva as aceitas ao arquivo) | DOMÍNIO | vigente (varredura da DOMÍNIO de 05/12/2026, na `main` desde o #449) |
| [DER do banco](https://claude.ai/artifact/Gr9VQDcdAbYbqvuCrbm8Mx) | [der/LEIAME.md](der/LEIAME.md) | Os mesmos diagramas do DER, desenhados na página, com "Tamanho real" e "Copiar Mermaid" | DOCUMENTAÇÃO | vigente (gerada em 06/12/2026, até a migração 0082) |

## Fora do repositório

- `docs/fontes de dados/`: planilhas e PDFs com dados pessoais, **nunca vão para o git** (ignorada no `.gitignore`). Só quem trabalha na máquina do usuário as vê.

## Régua de qualidade

Cada medida é um alerta, não um bloqueio. A DOCUMENTAÇÃO mede quando o usuário pede. Os planos de fase e de revisão (`superpowers/plans/`, menos os roadmaps) ficam fora das medidas de tamanho e de parágrafo: são temporários e se dividem por entrega.

| Medida | Bom | Atenção |
|---|---|---|
| Documento lido inteiro (spec, guia, glossário, índice) | até 25 KB (25.600 bytes, como mede o script) | acima de 50 KB é crítico |
| `CLAUDE.md` da raiz | até 120 linhas, sem "estado atual" datado, sem número que envelhece (contagem de testes ou de arquivos) | |
| Parágrafo (linha de tabela fica de fora) | até 400 caracteres | |
| Adendos num mesmo documento (só os antigos; não se escreve adendo novo) | até 3 | mais de 3: consolidar |
| Caminhos e links citados | todos existem | link quebrado |
| ER × migrações | toda tabela tem um título `###` no esquema do banco | tabela sem título |
| Índice × arquivos | todo `.md` e `.html` de `docs/` aparece aqui ou no LEIAME da sua pasta | arquivo fora do índice |

## Como checar

Da raiz do repositório, no Git Bash: `bash docs/ferramentas/checar-documentacao.sh > docs/relatorio-documentacao.md`.

O script mede tamanho, parágrafos longos, adendos, o `CLAUDE.md` (nota: bom, regular ou insatisfatório), o esquema do banco contra as migrações, o índice contra os arquivos e os links, e as branches `docs-*` e `documentacao-*` sem merge.

A nota do `CLAUDE.md` é "bom" sem falhas, "regular" com uma e "insatisfatório" com duas ou mais.

Para decidir o que fazer com cada alerta, a DOCUMENTAÇÃO traz alternativas e uma recomendação.
