# Catálogo dos artefatos

As páginas do claude.ai (artefatos) que documentam o projeto: o que é cada uma, quem cuida, se ainda vale e qual arquivo do repositório vale no lugar dela. O repositório é a versão oficial; a página que é vista de um arquivo diz qual. Os artefatos pessoais ficam de fora.

Atualizado em 31/12/2026. Quem cuida deste catálogo é a DOCUMENTAÇÃO: artefato novo de documentação entra aqui, em `docs/ferramentas/artefatos/artefatos.json`, e a página do catálogo é gerada de novo com `gerar-catalogo.py`.

## Em uso: planejamento e acompanhamento

As páginas em que o projeto anda: a fila das entregas, o retorno dos testes e as decisões de acesso.

| Artefato | O que é | Quem cuida | Situação | Vale no repositório | Última mudança |
|---|---|---|---|---|---|
| [Roadmap 2º GB](https://claude.ai/artifact/Ky5NfdZvajkjH71wX8tGz4) | As fases, a fila e o que espera o usuário, atualizado pela PLANEJAMENTO a cada PR mesclado (à mão, à parte do roadmap do repositório). | PLANEJAMENTO | em uso | [docs/superpowers/plans/2026-11-16-roadmap-migracao.md](superpowers/plans/2026-11-16-roadmap-migracao.md) | 31/12/2026 |
| [Pool da validação](https://claude.ai/artifact/Vo9f3s4Y8njqFhsza73tkv) | Os retornos do usuário sobre as entregas testadas, item a item; o usuário decide no próprio pool. | VALIDAÇÃO | em uso |  | 28/12/2026 |
| [Testes da validação](https://claude.ai/artifact/DB51dGSewRGvHDBLMmiUTT) | O checklist de todos os roteiros de teste, por prioridade e entrega, com as marcas do que já foi testado. | VALIDAÇÃO | em uso |  | 31/12/2026 |
| [Matriz de Acesso](https://claude.ai/artifact/4SxAHHZ1iTV3hN371sNhVa) | Quem vê e quem altera cada parte do sistema, por nível de acesso. | PLANEJAMENTO | em uso |  | 03/12/2026 |
| [Acoplamento e modularização](https://claude.ai/artifact/TGfgDsxJxXsiojvRf9aFSV) | O catálogo dos acoplamentos entre os módulos (A01 em diante) e os débitos técnicos (D01 em diante). | DOMÍNIO | em uso |  | 31/12/2026 |

## Em uso: referência do sistema

As páginas de consulta. As que são vista de um arquivo do repositório dizem qual; vale o arquivo.

| Artefato | O que é | Quem cuida | Situação | Vale no repositório | Última mudança |
|---|---|---|---|---|---|
| [Catálogo dos artefatos](https://claude.ai/artifact/66Pzj5YrAnCCAveZLowR3U) | Esta lista: os artefatos de documentação do projeto, com quem cuida e o que vale no repositório. | DOCUMENTAÇÃO | em uso | [docs/artefatos.md](artefatos.md) | 31/12/2026 |
| [Manual do usuário](https://claude.ai/artifact/Kn5B68Hdi1Shaw6UKLHcAM) | O guia de consulta para todos os tipos de usuário: uma parte por módulo (1 a 8, mais anexos), o roteiro de leitura de cada perfil e um glossário curto. Revisto todo dia às 0h. Não confundir com o Manual de Identidade Visual. | UNIVERSIDADE | em uso (aberto a quem tem o link) | [docs/manual/index.html](manual/index.html) | 31/12/2026 |
| [Manual de Identidade Visual](https://claude.ai/artifact/GNMQKUXn463nYqDLErXE6X) | As diretrizes de interface e as áreas de cada tela (mockups aprovados), com o índice das seções. | DESIGN | em uso (aberto a quem tem o link) | [docs/telas/refatoracao/index.html](telas/refatoracao/index.html) | 22/12/2026 |
| [DER do banco](https://claude.ai/artifact/Gr9VQDcdAbYbqvuCrbm8Mx) | O diagrama entidade-relacionamento do banco, por bloco, gerado das migrações com docs/ferramentas/der/gerar-der.mjs depois de cada migração aplicada. | PLANEJAMENTO (artefato) e DOCUMENTAÇÃO (docs/der/) | em uso (aberto a quem tem o link) | [docs/der/LEIAME.md](der/LEIAME.md) | 30/12/2026 |
| [Glossário do 2º GB](https://claude.ai/artifact/G1Sshh5FDAZ4RpNRXPSu7g) | Os termos do domínio, com busca e as sugestões de nome e definição por verbete. | DOMÍNIO | em uso (aberto a quem tem o link) | [docs/negocio/glossario.md](negocio/glossario.md) | 14/12/2026 |
| [Catálogo de regras](https://claude.ai/artifact/FzrNYpW61TydoWX981DJwy) | As regras de negócio (RN) e os requisitos (RS), com a situação, onde já valem no sistema novo, a barreira e as regras que cada uma cita; mais as pendências e as que saíram. | DOCUMENTAÇÃO | em uso | [docs/negocio/regras/LEIAME.md](negocio/regras/LEIAME.md) | 31/12/2026 |
| [Mapa de equivalências ESE](https://claude.ai/artifact/6XiSqvCPKgW4gFFxaRDVQP) | As opções do ESE (OME, ponto-base, grupo, lançamento, categoria, turno e função) e a equivalência com os cadastros do sistema. | SAC | em uso (aberto a quem tem o link) | [docs/ideias/ese.md](ideias/ese.md) | 21/12/2026 |
| [Mapa dos documentos](https://claude.ai/artifact/KGpA4h5Ko1Sww5q5frEmpm) | Todos os arquivos de documentação do repositório, com quem cuida, a situação e os links entre eles. | DOCUMENTAÇÃO | em uso | [docs/LEIAME.md](LEIAME.md) | 31/12/2026 |
| [Sessões do Escalas 2º GB](https://claude.ai/artifact/FRtjohxj2JapXd5ZoZwEi5) | Os papéis das sessões e o caminho de uma entrega entre elas, em dois diagramas. É de 25/11: faltam a DESENVOLVIMENTO 2, a BACK-END e a DEPURAÇÃO. A tabela das sessões do CLAUDE.md é a que vale. | sem dono | desatualizado | [CLAUDE.md](../CLAUDE.md) | 25/11/2026 |
| [Avatares das sessões](https://claude.ai/artifact/UyGwfvEoWsRdeMjAsEuZvE) | Os avatares de cada sessão. É de 22/11, antes das sessões mais novas. | sem dono | desatualizado |  | 22/11/2026 |

## Mockups e propostas de tela (histórico)

Telas desenhadas antes do Manual de Identidade Visual. Servem de histórico: o que vale está no Manual e em docs/telas.

| Artefato | O que é | Quem cuida | Situação | Vale no repositório | Última mudança |
|---|---|---|---|---|---|
| [Sistema de Gestão 2º GB](https://claude.ai/artifact/73ExwJ1S3TZJVKC1pbmt5S) | O login e a tela inicial escolhidos (opção 1). | PLANEJAMENTO | histórico (aberto a quem tem o link) | [docs/telas/login-e-inicio/mockup.html](telas/login-e-inicio/mockup.html) | 19/11/2026 |
| [Escala dos oficiais](https://claude.ai/artifact/772huejH9tNb7igNq4DE4a) | O mockup da Escala dos oficiais dentro da Confecção de escalas. | PLANEJAMENTO | histórico | [docs/telas/escala-dos-oficiais/mockup.html](telas/escala-dos-oficiais/mockup.html) | 22/11/2026 |
| [Transição das mangueiras](https://claude.ai/artifact/W5RAADdsUP7Nx2QMSmmuns) | A animação da transição do login. | DESIGN | histórico (aberto a quem tem o link) | [docs/telas/refatoracao/entrada/index.html](telas/refatoracao/entrada/index.html) | 23/11/2026 |
| [Análise da interface](https://claude.ai/artifact/83wEEdCMkqm2VBvj2RJAfZ) | As fotos das telas de 23/11 e o que melhorar em cada uma; deu origem à refatoração da interface. | DESIGN | histórico | [docs/telas/analise-da-interface/evidencias.html](telas/analise-da-interface/evidencias.html) | 23/11/2026 |
| [Vaga vazia](https://claude.ai/artifact/QpUcUQRbhNgMqzv8faAiBp) | Proposta de como mostrar a vaga vazia na guarnição, com as opções lado a lado. | DESIGN | histórico |  | 21/11/2026 |

## Superados: o conteúdo foi trazido para o repositório

Documentos do claude.ai de antes de 20/11/2026. A colheita de 20/11 trouxe o que servia; não usar como fonte.

| Artefato | O que é | Quem cuida | Situação | Vale no repositório | Última mudança |
|---|---|---|---|---|---|
| [Catálogo de Regras de Negócio — Escalas 1ª SB/2º GB](https://claude.ai/artifact/N5kvGmtcq6cvJvaXKBsMgL) | O catálogo das regras (RN-XX). Para consultar, use o Catálogo de regras, gerado do repositório. | sem dono | superado | [docs/negocio/regras/LEIAME.md](negocio/regras/LEIAME.md) | 15/11/2026 |
| [Catálogo de regras das escalas (rascunho para validação)](https://claude.ai/artifact/EPADGT9dSSy9rK4ZtsZTZu) | A primeira versão do catálogo de regras. Para consultar, use o Catálogo de regras, gerado do repositório. | sem dono | superado | [docs/negocio/regras/LEIAME.md](negocio/regras/LEIAME.md) | 07/10/2026 |
| [Glossário — Sistema de Escalas 2º GB](https://claude.ai/artifact/E8GDV8xFTRoKjG1W4a4aQ1) | A primeira versão do glossário. | sem dono | superado | [docs/negocio/glossario.md](negocio/glossario.md) | 16/11/2026 |
| [Modelo ER — Sistema de Escalas 2º GB](https://claude.ai/artifact/HXRNbfPf57CwKuJpfwaaYX) | O modelo entidade-relacionamento proposto (v0.8), ponto de partida do esquema. | sem dono | superado | [docs/der/LEIAME.md](der/LEIAME.md) | 16/11/2026 |
| [ER da meta de ativação](https://claude.ai/artifact/P8K2tqf9cV72nmCC3sdces) | O modelo da meta de ativação. | sem dono | superado | [docs/superpowers/specs/2026-11-20-meta-de-ativacao-design.md](superpowers/specs/2026-11-20-meta-de-ativacao-design.md) | 20/11/2026 |
| [Diagrama de Atividades — Montagem das Escalas (2º GB)](https://claude.ai/artifact/1HdKC72ormKLxi13q3sPTV) | O processo da montagem do mês. | sem dono | superado | [docs/negocio/processo-do-mes.md](negocio/processo-do-mes.md) | 16/11/2026 |
| [Roadmap da migração — Sistema de Escalas 2º GB](https://claude.ai/artifact/TBMEk6rYAftmocU8DZs7R5) | O primeiro roadmap, de 16/11. | sem dono | superado | [docs/superpowers/plans/2026-11-16-roadmap-migracao.md](superpowers/plans/2026-11-16-roadmap-migracao.md) | 16/11/2026 |
| [Sistema de Escalas 2º GB — Design da Arquitetura](https://claude.ai/artifact/2Tbg1UyVJDhP4reZXWaDYs) | A arquitetura da era do protótipo (Apps Script e Sheets). | sem dono | superado | [docs/superpowers/specs/2026-11-16-migracao-design.md](superpowers/specs/2026-11-16-migracao-design.md) | 11/10/2026 |
| [Proposta: Escalas de Serviço (guarnições e funções)](https://claude.ai/artifact/X3oMNMYainS6riYPhohZuj) | A proposta das guarnições e funções, da era do protótipo. | sem dono | superado | [docs/superpowers/specs/2026-11-16-migracao-design.md](superpowers/specs/2026-11-16-migracao-design.md) | 11/10/2026 |
| [P13 — Grade da escala sem turno na linha](https://claude.ai/artifact/E8C6sCrYgDBcK6rnL394N6) | Uma pendência da Grade da era do protótipo. | sem dono | superado |  | 13/10/2026 |

## Registro de ocorrências

O projeto do registro de ocorrências do 2º GB, que virou um módulo do sistema na entrega 6.210.

| Artefato | O que é | Quem cuida | Situação | Vale no repositório | Última mudança |
|---|---|---|---|---|---|
| [Documento de Migração — Sistema de Registro de Ocorrências do 2º GB](https://claude.ai/artifact/6JW4m1SMNhXGcZZSxZyie2) | Como o registro sai do AppSheet e entra no sistema. | CONCEPÇÃO | referência | [docs/ideias/ocorrencias.md](ideias/ocorrencias.md) | 09/12/2026 |
| [DDS — Documento de Design de Sistema: Registro de Ocorrências 2º GB](https://claude.ai/artifact/Br8TG5ZhMGdWiRmthUMcg5) | O desenho do sistema de ocorrências da era do AppSheet. | sem dono | histórico | [docs/ideias/ocorrencias.md](ideias/ocorrencias.md) | 23/10/2026 |
| [Guia do Despachante — Gerenciamento de Ocorrências (2º GB)](https://claude.ai/artifact/Y1XpqSywp7Wqz4nA8iayXY) | O passo a passo de quem despacha. | sem dono | histórico |  | 06/11/2026 |
| [Manual do Despachante — 2º GB](https://claude.ai/artifact/JEt2RzDMy97yLUvPvcLq5T) | O manual do despachante, diagramado. | sem dono | histórico |  | 11/11/2026 |
| [Folder do Despachante — 2º GB](https://claude.ai/artifact/WsF55KB5tewCMDHQf56atj) | O folder do despachante. | sem dono | histórico |  | 06/11/2026 |
| [Folder do Despachante — prévia](https://claude.ai/artifact/A5rhYayj6FNhjgDdLjatLw) | A prévia do folder. Superado pelo Folder do Despachante. | sem dono | superado |  | 06/11/2026 |

## Do 2º GB, fora do sistema

Trabalhos do 2º GB que não são documentação do sistema de escalas.

| Artefato | O que é | Quem cuida | Situação | Vale no repositório | Última mudança |
|---|---|---|---|---|---|
| [Serviço de Operações · 2º GB](https://claude.ai/artifact/2hfyhMLzgnYh9NGFBBGnZm) | O painel de serviço por dia: comando, roteiro, mensagem, efetivo e especiais. | sem dono | ferramenta (aberto a quem tem o link) |  | 01/12/2026 |
| [Board do Dia](https://claude.ai/artifact/WjdzRNxNHUp7Q3qfL6UW4G) | A ferramenta do secretariado. | sem dono | ferramenta |  | 18/10/2026 |
| [Militares Externos — Serviço no 2º GB (Nov/2026)](https://claude.ai/artifact/TRLmM279ktnWsYexNUQvdS) | A lista dos externos de novembro. Tem dados pessoais reais: não entra no repositório. | sem dono | dados |  | 11/11/2026 |
| [Instrução Diária 02–05NOV26 · INC Florestal: Aceiros e Métodos de Combate](https://claude.ai/artifact/1sDETGYCb2dkzXeYEYBG37) | Material de instrução. | sem dono | material |  | 02/11/2026 |
| [Métodos de Combate a Incêndio Florestal](https://claude.ai/artifact/GG6CkewsA2nH1Nsdp71bEX) | Os slides da instrução. | sem dono | material |  | 05/11/2026 |
| [Untitled (slides)](https://claude.ai/artifact/19Zo1wCNGdeE6xfYzCwEwL) | Uma apresentação sem título. | sem dono | sem uso |  | 15/10/2026 |
