# Documentação do projeto

Índice dos documentos do Nexus, o sistema de gestão que nasceu como Sistema de Escalas 2º GB: o que é cada um, quem cuida e se ainda vale. Quem cuida deste índice é a sessão de DOCUMENTAÇÃO.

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
| [negocio/regras/LEIAME.md](negocio/regras/LEIAME.md) | Catálogo de regras (RN-XX), dividido por assunto (o LEIAME da pasta lista os arquivos); conferido em 25/11 e em 31/12/2026 | DOCUMENTAÇÃO | vigente |
| [negocio/glossario.md](negocio/glossario.md) | Termos do domínio na linguagem do sistema novo (reescrito em 25/11/2026; atualizado em 31/12/2026) | DOCUMENTAÇÃO | vigente |
| [negocio/glossario-pendencias.md](negocio/glossario-pendencias.md) | Perguntas em aberto do glossário (G2 a G9) e divergências | DOCUMENTAÇÃO | vigente |
| [negocio/processo-do-mes.md](negocio/processo-do-mes.md) | Diagrama de atividades do mês, do formulário à escala executada | DOCUMENTAÇÃO | rascunho (E1, E2 e E5 a E7 em aberto) |

## Sistema

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [decisoes.md](decisoes.md) | Registro de decisões: as mais recentes (desde 29/12/2026), uma linha por decisão, da mais velha para a mais nova, com onde está o resultado | PLANEJAMENTO | vigente |
| [decisoes/fase-6-22-a-23-11.md](decisoes/fase-6-22-a-23-11.md), [fase-6-24-a-27-11.md](decisoes/fase-6-24-a-27-11.md), [fase-6-28-a-30-11.md](decisoes/fase-6-28-a-30-11.md), [fase-6-01-a-03-12.md](decisoes/fase-6-01-a-03-12.md), [fase-6-05-a-08-12.md](decisoes/fase-6-05-a-08-12.md), [fase-6-09-a-13-12.md](decisoes/fase-6-09-a-13-12.md), [fase-6-14-a-16-12.md](decisoes/fase-6-14-a-16-12.md), [fase-6-17-12.md](decisoes/fase-6-17-12.md), [fase-6-18-a-19-12.md](decisoes/fase-6-18-a-19-12.md), [fase-6-20-a-23-12.md](decisoes/fase-6-20-a-23-12.md) e [fase-6-24-a-28-12.md](decisoes/fase-6-24-a-28-12.md) | Decisões da fase 6 de 22/11 a 28/12/2026, por período (divididas para caber na régua) | PLANEJAMENTO | vigente |
| [decisoes/fases-0-a-4.md](decisoes/fases-0-a-4.md), [decisoes/fase-5.md](decisoes/fase-5.md) e [decisoes/fase-7.md](decisoes/fase-7.md) | Decisões das fases já fechadas (fases 0 a 5, de 16 a 21/11/2026; fase 7, de 24 e 25/11/2026) | PLANEJAMENTO | concluído |
| [manual/index.html](manual/index.html) | Manual do usuário: o "Comece por aqui" com o roteiro de cada perfil, as partes por módulo (cada uma diz o seu usuário padrão), os anexos e o glossário; fonte da página publicada, com o link no Acervo das Instruções | UNIVERSIDADE | em execução |
| [superpowers/specs/2026-11-16-migracao-design.md](superpowers/specs/2026-11-16-migracao-design.md) | Como o sistema é pensado hoje: decisões técnicas (D1 a D7), atores, cadastros, montagem da escala e módulos | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-16-esquema-banco.md](superpowers/specs/2026-11-16-esquema-banco.md) | Esquema do banco: o índice e o que é de todo o banco; uma seção por tabela, com o sentido de cada uma, nos arquivos abaixo (o diagrama fica no DER) | DESENVOLVIMENTO | vigente (toda tabela até a migração 0136) |
| [estrutura-e-pessoas.md](superpowers/specs/2026-11-16-esquema-banco/estrutura-e-pessoas.md), [cadastros-e-escalas.md](superpowers/specs/2026-11-16-esquema-banco/cadastros-e-escalas.md), [mes.md](superpowers/specs/2026-11-16-esquema-banco/mes.md), [oficiais.md](superpowers/specs/2026-11-16-esquema-banco/oficiais.md), [comunicacao.md](superpowers/specs/2026-11-16-esquema-banco/comunicacao.md), [instrucao-e-laboratorio.md](superpowers/specs/2026-11-16-esquema-banco/instrucao-e-laboratorio.md) e [ocorrencias.md](superpowers/specs/2026-11-16-esquema-banco/ocorrencias.md) | As seções do esquema do banco, por assunto | DESENVOLVIMENTO | vigente |
| [der/LEIAME.md](der/LEIAME.md) | DER do banco: o diagrama entidade-relacionamento em Mermaid, um desenho por bloco e a visão geral, gerado das migrações (não se edita à mão) | DOCUMENTAÇÃO | vigente (gerado até a migração mais recente a cada atualização) |
| [superpowers/specs/2026-11-16-telas.md](superpowers/specs/2026-11-16-telas.md) | Identidade visual, navegação e cada tela | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-18-ordem-de-escala-e-acumulo-design.md](superpowers/specs/2026-11-18-ordem-de-escala-e-acumulo-design.md) | Ordem de escala e acúmulo de funções | PLANEJAMENTO | concluído |
| [superpowers/specs/2026-11-19-voluntariado-por-faixa-design.md](superpowers/specs/2026-11-19-voluntariado-por-faixa-design.md) | Voluntariado por faixa de horário, com 4 adendos | PLANEJAMENTO | concluído (a consolidar) |
| [superpowers/specs/2026-11-20-meta-de-ativacao-design.md](superpowers/specs/2026-11-20-meta-de-ativacao-design.md) | Meta de ativação e Efetivo do dia | PLANEJAMENTO | concluído |
| [superpowers/specs/2026-11-20-grade-geral-design.md](superpowers/specs/2026-11-20-grade-geral-design.md) | Grade geral (entrega 4) | PLANEJAMENTO | concluído |
| [superpowers/specs/2026-11-20-grade-geral-ux-design.md](superpowers/specs/2026-11-20-grade-geral-ux-design.md) | Ajustes de interface da grade geral | PLANEJAMENTO | concluído |
| [casos-de-uso.md](casos-de-uso.md) | Quem pode fazer o quê: os módulos, a matriz e um diagrama para o militar comum e cada nível de acesso (auxiliar, gestor, coordenador, administrador) | DOCUMENTAÇÃO | vigente (conferido em 31/12/2026) |
| [superpowers/specs/2026-11-20-sintese-design-e-roadmap-design.md](superpowers/specs/2026-11-20-sintese-design-e-roadmap-design.md) | Intervenção para sintetizar o design e o roadmap | DOCUMENTAÇÃO (desenho); PLANEJAMENTO (execução) | vigente |
| [superpowers/specs/2026-11-20-limpeza-da-fase-3-design.md](superpowers/specs/2026-11-20-limpeza-da-fase-3-design.md) | Limpeza das pendências da fase 3 | PLANEJAMENTO | vigente |
| [superpowers/specs/2026-11-20-peculio-design.md](superpowers/specs/2026-11-20-peculio-design.md) | Pecúlio do 2º GB (fase 5): estrutura da ficha, histórico funcional (rastreio) e interface com a escala | PLANEJAMENTO | vigente |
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
| [superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md](superpowers/specs/2026-12-01-heranca-de-configuracoes-design.md) | Herança de configurações e travas (6.98): o desenho, dividido em dez partes | PLANEJAMENTO | concluído (6.98.1 a 6.98.7); o modelo que vale hoje é o de 22/12, abaixo |
| [superpowers/specs/2026-11-25-unidade-pelo-caminho-de-siglas-design.md](superpowers/specs/2026-11-25-unidade-pelo-caminho-de-siglas-design.md) | Desenho curto: a unidade pelo caminho de siglas nas planilhas | PLANEJAMENTO | aprovado |
| [superpowers/specs/2026-11-30-estrutura-e-competencias-design.md](superpowers/specs/2026-11-30-estrutura-e-competencias-design.md) | Estrutura organizacional e competências: a árvore como linha de comando, a competência na unidade (assunto e alcance), o rótulo da lotação pelas marcas do tipo e os acoplamentos a eliminar | DOMÍNIO | aprovado |
| [superpowers/specs/2026-12-02-tela-inicial-v4-design.md](superpowers/specs/2026-12-02-tela-inicial-v4-design.md) | Tela inicial, versão 4 (proposta F, aprovada em 02/12/2026): tema escuro, a foto do login com a saudação e a busca, avisos ao lado, links úteis, módulos pelo uso, missões, publicações, rodapé com o mapa das unidades e o game feel; mockup em `telas/refatoracao/inicio-v4/index.html` | DESIGN | concluído (6.102.1 a 6.102.10); a versão 5 (6.183) mudou a tela depois |
| [superpowers/specs/2026-12-05-enquete-destaques-design.md](superpowers/specs/2026-12-05-enquete-destaques-design.md) | Enquete dos destaques do 2º GB: a experiência (a votação em duas missões, o cartão com a chama em volta na tela inicial e o acompanhamento dos oficiais); regras em `ideias/enquete-destaques.md`; mockups em `telas/refatoracao/enquete/index.html` | DESIGN | concluído (6.122 e 6.123) |
| [superpowers/specs/2026-12-18-remessa-e-escala-executada-design.md](superpowers/specs/2026-12-18-remessa-e-escala-executada-design.md) | Remessa e escala executada: o chefe da SB remessa a escala, e o que foi executado fica guardado (entregas 6.273 e 6.274) | PLANEJAMENTO | concluído (#795, #798) |
| [superpowers/specs/2026-12-22-heranca-especializacao-generalizacao-design.md](superpowers/specs/2026-12-22-heranca-especializacao-generalizacao-design.md) | Herança, especialização e generalização: o modelo geral dos cadastros (modelagem da DOMÍNIO, aprovada pelo usuário em 22/12/2026; base da 6.299 à 6.307.3) | DOMÍNIO | vigente |
| [superpowers/specs/2026-12-27-escala-dos-oficiais-papel-e-cotas-design.md](superpowers/specs/2026-12-27-escala-dos-oficiais-papel-e-cotas-design.md) | Escala dos oficiais: o papel de cada serviço, as cotas que ela gasta e os oficiais de outras unidades (modelagem da DOMÍNIO, aprovada pelo usuário em 27/12/2026) | DOMÍNIO | vigente (6.313.1 e 6.313.2 em produção; falta a tela refeita) |

## Controle da documentação

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [artefatos.md](artefatos.md) | Catálogo dos artefatos do claude.ai que documentam o projeto (roadmap, pools, manual, DER, glossário, mockups e os superados): quem cuida, se ainda vale e o arquivo que vale no lugar | DOCUMENTAÇÃO | vigente |
| [relatorio-documentacao.md](relatorio-documentacao.md) | Último relatório da checagem, feita quando o usuário pede (sobrescrito a cada vez; o histórico está no git) | DOCUMENTAÇÃO | vigente |
| [ferramentas/checar-documentacao.mjs](ferramentas/checar-documentacao.mjs) | Script que mede a régua abaixo e imprime o relatório, em uns 20 segundos; [checar-documentacao.sh](ferramentas/checar-documentacao.sh) só o chama | DOCUMENTAÇÃO | vigente |
| [ferramentas/gerar-pagina-glossario.py](ferramentas/gerar-pagina-glossario.py) | Gera a página publicada do glossário a partir do `glossario.md` (modelo em `pagina-glossario.tpl.html`) | DOMÍNIO | vigente |
| [ferramentas/pagina-glossario.tpl.html](ferramentas/pagina-glossario.tpl.html) | Modelo da página publicada do glossário, usado pelo gerador acima | DOMÍNIO | vigente |
| [ferramentas/der/gerar-der.mjs](ferramentas/der/gerar-der.mjs) | Gera o DER (`der/*.md`) e a página publicada dele a partir das migrações; o agrupamento das tabelas fica em [blocos.json](ferramentas/der/blocos.json) e o modelo da página em [pagina-der.tpl.html](ferramentas/der/pagina-der.tpl.html) | DOCUMENTAÇÃO | vigente |
| [ferramentas/mapa/gerar-mapa.mjs](ferramentas/mapa/gerar-mapa.mjs) | Gera a página publicada "Mapa dos documentos" (`index.html` e `dados.json`) a partir dos documentos, dos índices e dos links entre eles; o modelo da página fica em [pagina-mapa.tpl.html](ferramentas/mapa/pagina-mapa.tpl.html) | DOCUMENTAÇÃO | vigente |
| [ferramentas/artefatos/gerar-catalogo.py](ferramentas/artefatos/gerar-catalogo.py) | Gera o [catálogo dos artefatos](artefatos.md) e a página dele a partir de [artefatos.json](ferramentas/artefatos/artefatos.json) (a lista que se edita); o modelo da página fica em [pagina-catalogo.tpl.html](ferramentas/artefatos/pagina-catalogo.tpl.html) | DOCUMENTAÇÃO | vigente |
| [ferramentas/regras/gerar-pagina-regras.py](ferramentas/regras/gerar-pagina-regras.py) | Gera a página publicada "Catálogo de regras" a partir dos arquivos de [negocio/regras/](negocio/regras/LEIAME.md); o modelo da página fica em [pagina-regras.tpl.html](ferramentas/regras/pagina-regras.tpl.html) | DOCUMENTAÇÃO | vigente |

## Planos

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [superpowers/plans/2026-11-16-roadmap-migracao.md](superpowers/plans/2026-11-16-roadmap-migracao.md) | Roadmap: a ordem das fases, a situação de cada entrega e as pendências conhecidas | PLANEJAMENTO | vigente |
| [mapa-do-google-passo-a-passo.md](mapa-do-google-passo-a-passo.md) | Como criar a conta do Google Cloud, a chave restrita, o limite diário e as variáveis na Vercel para ligar o mapa das Ocorrências (6.210.3); a chave nunca entra no repositório | DESENVOLVIMENTO | vigente |
| [medidor-de-trafego.md](medidor-de-trafego.md) | O medidor de tráfego do banco (6.214): o que mede, onde ver (Configurações › Tráfego do banco) e a consulta SQL pronta para rodar direto no banco | DESENVOLVIMENTO | vigente |
| [pendencias.md](pendencias.md) | Pendências conhecidas, achadas nas revisões e validações, ainda sem entrega | PLANEJAMENTO | vigente |
| [superpowers/plans/LEIAME.md](superpowers/plans/LEIAME.md) | Índice dos planos: um por entrega ou lote, com a situação de cada um | DOCUMENTAÇÃO | vigente |

## Ideias

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [ideias/LEIAME.md](ideias/LEIAME.md) | Ideias novas de domínio ou escopo, antes do roadmap: uma por arquivo, com perguntas em aberto e esboço da estrutura | CONCEPÇÃO | vigente |

## Telas e mockups

| Documento | Para que serve | Quem cuida | Situação |
|---|---|---|---|
| [telas/LEIAME.md](telas/LEIAME.md) | Índice da pasta das telas: os esboços, os mockups aprovados, o Manual de Identidade Visual e os passos a passo (exportar para o ESE, remessar a escala) | DOCUMENTAÇÃO | vigente |

## Páginas publicadas

| Página | Vista de | Para que serve | Quem cuida | Situação |
|---|---|---|---|---|
| [Glossário do 2º GB](https://claude.ai/artifact/G1Sshh5FDAZ4RpNRXPSu7g) | [negocio/glossario.md](negocio/glossario.md) | Consulta do glossário: busca sem acento, filtro pela situação do termo, link para cada verbete e sugestões de nome e definição por verbete, guardadas na própria página (a DOMÍNIO as lê e leva as aceitas ao arquivo) | DOMÍNIO | vigente (a DOMÍNIO a gera de novo depois de cada mudança mesclada no glossário) |
| [Catálogo de regras](https://claude.ai/artifact/FzrNYpW61TydoWX981DJwy) | [negocio/regras/LEIAME.md](negocio/regras/LEIAME.md) e os arquivos da pasta | As regras (RN) e os requisitos (RS) numa página: busca pelo número ou pelo texto, filtros por assunto, situação, ponto no sistema novo e barreira, e as regras que cada uma cita | DOCUMENTAÇÃO | vigente (gerada em 31/12/2026; gerar de novo a cada mudança mesclada nas regras) |
| [DER do banco](https://claude.ai/artifact/Gr9VQDcdAbYbqvuCrbm8Mx) | [der/LEIAME.md](der/LEIAME.md) | Os mesmos diagramas do DER, desenhados na página, com "Tamanho real" e "Copiar Mermaid" | PLANEJAMENTO (a página, a cada migração aplicada) e DOCUMENTAÇÃO (`der/`) | vigente (gerada de novo a cada migração; a última foi a 0136, em 30/12/2026) |
| [Catálogo dos artefatos](https://claude.ai/artifact/66Pzj5YrAnCCAveZLowR3U) | [artefatos.md](artefatos.md) | Os artefatos de documentação do projeto em cartões, por grupo, com busca e filtro pela situação | DOCUMENTAÇÃO | vigente (gerada em 31/12/2026) |
| [Mapa dos documentos](https://claude.ai/artifact/KGpA4h5Ko1Sww5q5frEmpm) | este índice e os LEIAME das pastas | Todos os documentos do repositório numa página: assunto, quem cuida, situação, tamanho, última mudança e as ligações de cada um (para quem aponta e quem o cita), com busca e filtros | DOCUMENTAÇÃO | vigente (gerada em 31/12/2026; gerar de novo a cada atualização geral) |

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
| Índice × arquivos | todo `.md` e `.html` de `docs/` aparece aqui ou no LEIAME de uma pasta acima dele | arquivo fora do índice |

## Como checar

Da raiz do repositório: `node docs/ferramentas/checar-documentacao.mjs > docs/relatorio-documentacao.md` (ou, no Git Bash, `bash docs/ferramentas/checar-documentacao.sh`, que chama o mesmo script).

O script mede tamanho, parágrafos longos, adendos, o `CLAUDE.md` (nota: bom, regular ou insatisfatório), o esquema do banco contra as migrações, o índice contra os arquivos e os links, e as branches `docs-*` e `documentacao-*` sem merge.

A nota do `CLAUDE.md` é "bom" sem falhas, "regular" com uma e "insatisfatório" com duas ou mais.

Para decidir o que fazer com cada alerta, a DOCUMENTAÇÃO traz alternativas e uma recomendação.
