# Esquema do banco — Sistema de Escalas 2º GB

16/11/2026 · v0.1 · parte do design (`2026-11-16-migracao-design.md`)

Toda tabela criada até a `0136_escala_desligada.sql` tem seção (31/12/2026). As migrações 0123 a 0127 só acrescentam colunas ou mudam checks: `escala.servico_no_pdf`, `quiz_sessao.primeira_pergunta_em`, `ese_exportacao.dia` e `militar.voluntario_pjes_saiu_em`; a 0127 muda os checks de `cota` e `cota_dia`. A 0128 cria `servico_do_papel`, e a 0129 acrescenta `ese_exportacao.ate`.

As de 0130 a 0136:

- **0130:** o nome de serviço, escala, guarnição, função e equipe passa a ser único na linha da árvore.
- **0131:** `guarnicao_ese` e `guarnicao_ese_funcao`, a equivalência da guarnição no ESE por unidade.
- **0132:** sai a coluna `servico.fixo`.
- **0133:** sai a tabela `funcao_do_adjunto`.
- **0134:** `escala_servico.papel`, o papel do serviço na escala dos oficiais.
- **0135:** `oficiais_externo`, o oficial de outra unidade na rodada.
- **0136:** `escala_desligada`, a escala herdada que a unidade de baixo desliga.

 Nas seções antigas, colunas acrescentadas, mudadas ou tiradas depois podem não estar descritas; o diagrama gerado mostra o que vale.

Ponto de partida: o "ER proposto" do documento *Modelo ER — Sistema de Escalas 2º GB* (v0.8). Acréscimos: unidades em árvore, rastreio (lotação, equipe e jornada com vigência), vínculo de militar externo, usuários e papéis, modelos de impressão, documentos gerados e auditoria. Também entram as mudanças vindas dos esboços de tela (versão 12), que ainda podem mudar.

## Convenções

- **Banco:** PostgreSQL 15 ou superior (Supabase no teste, servidor do Estado depois). Extensões: `ltree` (caminho das unidades), `btree_gist` (impedir períodos sobrepostos), `pgcrypto` (`gen_random_uuid()`).
- **Nomes:** tabelas e colunas em português, minúsculas, sem acento, com `_`.
- **Chave primária:** `id uuid default gen_random_uuid()`. Exceção: `auditoria.id bigint` gerado, por ser uma tabela só de acréscimo e de grande volume.
- **Mês de referência:** coluna `date` sempre no dia 1 (`check (extract(day from x) = 1)`). Nos nomes, aparece como `vigencia_desde`, `mes` ou `desde`.
- **Períodos:** `desde date not null`, `ate date null` (null = em aberto). Sem sobreposição para a mesma chave, via `exclude using gist (... with =, daterange(desde, ate, '[]') with &&)`.
- **Vigência sem retroagir (RN-93):** criar uma versão com `vigencia_desde` anterior ao mês corrente é recusado pela API. Versões passadas não se editam.
- **Herança por unidade:** onde a regra diz "vale para a unidade e as de baixo", a unidade mais próxima na árvore vence (`unidade.caminho @> alvo.caminho`, ordenado pela profundidade, decrescente).
- **Regras de domínio fora do banco:** choque de horário, elegibilidade de JES, CNH por hierarquia, mínimo e máximo por função. Ficam no motor de regras (`pacotes/dominio`), que a API chama antes de gravar. O banco garante só a integridade (chaves, unicidade, períodos, valores permitidos).

## Diagrama

O diagrama entidade-relacionamento fica em [docs/der/](../../der/LEIAME.md), gerado das migrações por `docs/ferramentas/der/gerar-der.mjs` e sempre em dia com a última delas: um desenho por bloco (estrutura, militar, cadastros, montagem, oficiais, comunicação, ocorrências e laboratório) e a visão geral. Este documento e os da pasta ao lado guardam o sentido de cada tabela.

## Onde está cada tabela

| Assunto | Tabelas |
|---|---|
| [Estrutura, pessoas e acesso](2026-11-16-esquema-banco/estrutura-e-pessoas.md) | unidade, militar, equipe, rastreio, afastamento, usuario, papel_usuario, competencia, pedido de atualização, código de acesso, situação dos módulos… |
| [Serviços, guarnições e escalas](2026-11-16-esquema-banco/cadastros-e-escalas.md) | servico, turno, funcao, guarnicao, escala, ciclo do Pronto, trava, mudança de cima, catálogo do ESE |
| [A montagem do mês](2026-11-16-esquema-banco/mes.md) | cota, alocacao, remocao, permuta e mural, voluntariado, disponibilidade, meta, estado da escala, funções padrão, remessa, exportação para o ESE |
| [A escala dos oficiais](2026-11-16-esquema-banco/oficiais.md) | oficiais_* e dia_vermelho |
| [Avisos, missões, publicações e outros](2026-11-16-esquema-banco/comunicacao.md) | aviso, publicacao, arquivo, links, missao, nota do militar, ajuda, enquete |
| [Instrução, quiz e Laboratório](2026-11-16-esquema-banco/instrucao-e-laboratorio.md) | instrucao_*, acervo_*, quiz_*, ferramenta em teste; o espelho `laboratorio` |
| [Ocorrências](2026-11-16-esquema-banco/ocorrencias.md) | ocorrencia_*, municipio, despacho, guarnição baixada |
| Aqui embaixo | parametro, feriado, modelo_impressao, documento_gerado, auditoria e as tabelas que saíram |

## Configurações e documentos

### parametro
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| chave | text | catálogo fixo no código: `CARGA_MENSAL_HORAS`, `SALDOS_ADM_POR_MILITAR`, `ADM_CUMPRE_CARGA` (`LINHAS_POR_MILITAR` era da planilha e não vem para o sistema novo) |
| unidade_id | uuid FK | vale para a unidade e as de baixo |
| vigencia_desde | date | dia 1 |
| valor | jsonb | validado por chave na API |
| norma_referencia | text null | ex.: portaria ou PCG |

Único por (chave, unidade_id, vigencia_desde). Valor para (chave, unidade U, mês M): a unidade mais próxima de U na árvore que tenha a chave, na maior vigência `<= M`. `SECAO_PADRAO` sai: o seletor de unidade substitui.

### feriado
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| unidade_id | uuid FK | nacional e estadual no CBMPE; municipal na unidade da cidade |
| data | date | única por unidade |
| descricao | text | |
| fixo | boolean default true | cai no mesmo dia todo ano; "Copiar feriados fixos" copia só estes (Carnaval e Paixão ficam `false`) |

Um dia é feriado para U se houver feriado em U ou em qualquer unidade acima.

### modelo_impressao
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| unidade_id | uuid FK | herdado pelas de baixo |
| documento | text | `escala_publicada`, `efetivo_dia`, `escala_executada` |
| versao | int | sequencial por (unidade, documento) |
| arquivo | bytea | o .xlsx enviado |
| marcadores | jsonb | marcadores encontrados na conferência do envio |
| enviado_por / enviado_em | | |

O modelo vigente é a maior versão. Na escala, o modelo usado é o do documento `escala_publicada` herdado pela unidade da escala.

### documento_gerado
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| documento | text | como em `modelo_impressao` |
| unidade_id | uuid FK | |
| escala_id | uuid FK null | |
| referencia | date | mês (escala) ou dia (efetivo) |
| modelo_id | uuid FK | versão do modelo usada |
| xlsx | bytea | |
| pdf | bytea null | null se o serviço de PDF falhou ou ainda não existe |
| gerado_por / gerado_em | | |

Cada publicação e cada retificação ficam guardadas.

## Auditoria

### auditoria
| Coluna | Tipo | Regra |
|---|---|---|
| id | bigint gerado PK | |
| em | timestamptz default now() | |
| usuario_id | uuid null | lido de `current_setting('app.usuario_id', true)`; null = carga ou manutenção |
| unidade_id | uuid null | unidade do registro alterado (direta ou pela escala/militar) |
| tabela | text | |
| registro_id | text | |
| acao | text | `insert`, `update`, `delete` |
| antes / depois | jsonb null | |

- **Gravada pelo banco:** um gatilho genérico nas tabelas que guardam o que alguém decidiu. Ficam de fora as de sessão do Better Auth, o registro das exceções e as de uso e de passagem (arquivos, atalhos pessoais, leituras, contagens de acesso, códigos de acesso, Laboratório).
- **Só acréscimos:** o papel da aplicação não tem `update` nem `delete` na tabela, e um gatilho recusa as duas operações mesmo para quem tiver.
- **Usuário:** a API abre cada transação com `set local app.usuario_id = '<id>'`.
- **Índices:** (unidade_id, em) e (tabela, registro_id).

## Tabelas que saíram

### convite, lotacao, oficiais_turno, quiz_tema, instrucao_config e funcao_do_adjunto

- **`convite`:** o convite de acesso por link; apagada na `0025_contas_e_papeis` (hoje o acesso é por código ou senha provisória).
- **`lotacao`:** virou [`rastreio`](2026-11-16-esquema-banco/estrutura-e-pessoas.md) na `0023_rastreio_e_cnh`.
- **`instrucao_config`:** saiu na `0122_funcao_do_adjunto_na_escala`; a função do adjunto foi para `funcao_do_adjunto`, que também saiu.
- **`funcao_do_adjunto`:** qual função de guarnição era a do adjunto de dia, por unidade; criada na `0122_funcao_do_adjunto_na_escala` e apagada na `0133_funcao_do_adjunto_sai` (6.312), quando o adjunto de dia saiu do sistema.
- **`quiz_tema`:** saiu na `0115_acervo`; o baralho passou a ficar numa pasta do [acervo](2026-11-16-esquema-banco/instrucao-e-laboratorio.md).
- **`oficiais_turno`:** os lugares da escala dos oficiais viraram alocações comuns na `0036_oficiais_escala_comum`.

## Mudanças em relação ao ER proposto (v0.8)

**Entram**
- Unidades em árvore (`tipo_unidade`, `unidade`).
- `rastreio` (antes `lotacao`) com vigência, `equipe` e jornada por período.
- `vinculo_externo`.
- Usuários, `papel_usuario`, `convite`.
- Na escala: `escala_vinculo_versao` e `escala_guarnicao`.
- No serviço: `cor` e `rotulo_impressao`.
- No militar: `motorista` separado de `cnh` em conjunto.
- Na alocação: presença, origem, guarnição e função.
- `permuta_item` com o militar original.
- `remocao` (adendo de 17/11/2026).
- `tipo_afastamento` e `atividade`, catálogos do sistema; `guarnicao.atividade_id`; `feriado.fixo` (adendo de 17/11/2026, fase 3).
- No parâmetro: `norma_referencia` e unidade.
- No feriado: unidade.
- `modelo_impressao`, `documento_gerado`, `auditoria`.

**Mudam**
- `afastamento` com tipo genérico.
- `voluntariado` por dia e turno padrão (A ou B), sem serviço, com origem (depois trocado por `disponibilidade`, migração 0018).
- `cota` sem operação, apontando para unidade e serviço.
- `funcao` como catálogo por unidade.

**Saem**
- `TURNOS.ID` e `SERVIÇO_FK` (resolve Q3).
- A lista em texto `ESCALAS.SERVIÇOS`.
- `COTAS.OPERAÇÃO` (resolve Q14).
- `SECAO_PADRAO`.
- `TELEFONE`.
- A questão das abas-Tabela do Sheets (Q16) deixa de existir.

**Ficam para depois (sem tabela agora)**
- `SITUACAO` (RN-42/RN-43, depende de decisão).
- `META_ATIVACAO` / `ATIVACAO` e causas de não ativação.
- `REGRA_DESCANSO` (RN-26).

## Pendências que tocam o esquema

- Voluntariado: formato do formulário e da importação (fase 6). O que se marca está decidido: dia e turno padrão A e/ou B.
- Q6: o que eram as marcações antigas de permuta (PERMUTA, ENTROU, SÓ 1ºT, SÓ 2ºT). Pode exigir permuta de meio turno (fase 5).

Resolvidas em 17/11/2026:
- Q5: tipos de afastamento viram catálogo do sistema (`tipo_afastamento`).
- Q17: sem agrupamento de cards; a unidade tática vira a **atividade** da guarnição.
- RN-94: funções num catálogo por unidade; as de cada serviço saem das guarnições.
- Ligação do turno do serviço com o turno padrão: pelo horário (ver `turno`).
