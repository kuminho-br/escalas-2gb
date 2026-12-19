# Esquema do banco: estrutura, pessoas e acesso

Parte do [esquema do banco](../2026-11-16-esquema-banco.md). Unidades, militares, afastamentos, contas, níveis de acesso, competências e o que o militar pede sobre a própria ficha.

## Estrutura e pessoas

### tipo_unidade
Tipos de unidade: um cadastro de nomes (grupamento, divisão, seção, pelotão…), que o administrador mantém na tela "Tipos de unidade". O tipo é só um nome: nenhuma regra do sistema depende dele (migração 0035).

| Coluna | Tipo | Regra |
|---|---|---|
| codigo | text PK | sai do nome (minúsculas, sem acento, `_`): `corporacao`, `diretoria_geral`, `diretoria_integrada`, `grupamento`, `divisao`, `secao`… |
| id | uuid único | o que as rotas de alterar e excluir usam; a auditoria exige um `id` |
| nome | text not null | "Grupamento" |
| ordem | int not null | só ordena listas; pode repetir (era `nivel`, único, até a 0035) |

Qualquer tipo fica abaixo de qualquer tipo. Só se exclui o tipo que nenhuma unidade usa, nem extinta. A auditoria dos tipos está ligada.

### unidade
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| tipo | text FK → tipo_unidade | |
| sigla | text not null | "2º GB", "1ª SB" |
| nome | text not null | "2º Grupamento de Bombeiros" |
| mae_id | uuid FK → unidade null | null só na raiz (CBMPE); uma única raiz |
| caminho | ltree not null, único | mantido por gatilho a partir de `mae_id`; índice gist |
| desde | date not null | mês de criação |
| ate | date null | mês de extinção |

Regras: a unidade nunca fica abaixo de si mesma (o gatilho `unidade_caminho` recusa o ciclo, com extintas no meio também); a **sigla não se repete entre irmãs ativas** (mesma `mae_id`, `ate` nulo), sem diferenciar maiúsculas — índice `unidade_sigla_entre_irmas` (0035). Entre unidades de unidades de cima diferentes a sigla repete, e as listas a mostram com a de cima ("1ª SB (2º GB)"). Quem muda a árvore: o administrador, tudo; o gestor, da sua unidade para baixo.

### posto_grad
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| sigla | text único | "SD", "3º SGT", "ST" (sem "BM" desde a 0034) |
| nome | text | "Soldado" |
| ordem | int único | ordena por hierarquia (RN-101) |

### quadro
Fixo na migração (0026), como a hierarquia de CNH: QOC (ordem 1), QOA (2) e QBMG (3). O cadastro deles nas Configurações fica para quando o QOD for modelado.
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| sigla | text único | QOC, QOA, QBMG |
| nome | text | "Quadro de Oficiais Combatentes", "Quadro de Oficiais da Administração", "Qualificação Bombeiro Militar Geral" |
| ordem | int único | |
| oficial | boolean not null default false | quem está hoje neste quadro tem a camada de visão do oficial; QOC e QOA nascem `true` (migração 0032). O administrador marca e desmarca nas Configurações, e a mudança entra na auditoria |

### visao_bloco
A borda das camadas de visão (entrega 6.11, migração 0032): quais blocos de dados cada camada vê de um militar. Quem EDITA continua pela hierarquia (`papel_usuario`); aqui é só quem VÊ, e as camadas se somam. Uma linha por bloco e camada, com a borda inicial da spec das camadas de visão (a `0062_sem_coordenador` tirou a camada do coordenador); o administrador ajusta nas Configurações ("Quem vê o quê").
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid único | só serve à auditoria (a chave é a natural) |
| bloco | text | `identificacao`, `contato`, `situacao`, `afastamentos`, `dados_da_escala`, `comportamento`, `escala_em_montagem` |
| camada | text | `todos` ou `oficial` |
| ve | boolean not null | a camada vê o bloco? |

PK `(bloco, camada)`. O banco recusa `identificacao`/`todos` com `ve = false` (sem a identificação a consulta não mostra nada). CPF, nascimento e endereço não são bloco: ficam de fora da borda, com regra fixa (quem tem nível de acesso acima da lotação do militar, o administrador e o próprio militar).

### quadro_posto_grad
Os postos-graduações de cada quadro (PK `quadro_id, posto_grad_id`); o mesmo posto pode estar em mais de um quadro. QOC: ASP OF, 2º TEN, 1º TEN, CAP, MAJ, TEN CEL e CEL. QOA: 2º TEN, 1º TEN, CAP e MAJ. QBMG: SD, CB, 3º SGT, 2º SGT, 1º SGT e ST. O ASP OF não aparece no QOD e entra no QOC (decisão de implementação).

### militar
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| matricula | text único | `^\d{6}-\d$` |
| posto_grad_id | uuid FK | |
| nome_completo | text null | obrigatório para militar novo (a API); vazio para quem já existia, e a ficha mostra a pendência "Nome completo em falta" (0024) |
| nome_guerra | text not null | |
| sexo | text null | `M` ou `F` (check; 0024) |
| nascimento_dia / nascimento_mes | smallint null | os dois juntos ou nenhum; o dia precisa existir no mês, e 29/02 vale sem o ano (check; 0024) |
| nascimento_ano | smallint null | opcional (D7 revista, 0029); só com dia e mês, de 1900 a 2100, e a data inteira precisa existir (check `militar_nascimento_ano_valido`) |
| cpf | text null | 11 dígitos (check) e único (índice `militar_cpf_unico`); os dígitos verificadores são conferidos pela API (0029) |
| cep | text null | 8 dígitos (check; 0029) |
| logradouro / numero / complemento / bairro / cidade | text null | texto livre, até 120 caracteres cada (0029) |
| uf | text null | uma das 27 siglas (check; 0029) |
| telefone | text null | texto livre curto (0024) |
| email | text null | institucional: só `@bombeiros.pe.gov.br`, sem distinção de maiúsculas (check) e único entre os militares (índice `militar_email_unico`, sobre `lower(email)`); pode ficar vazio (0024) |
| comportamento | text null | Excepcional, Ótimo, Bom, Insuficiente ou Mau (check; 0024) |
| comportamento_boletim | text null | boletim em que o comportamento foi publicado; texto livre curto (0024) |
| antiguidade | int null | ordem dentro do posto (RN-101); vazia vai por último |
| motorista | boolean not null default false | está no quadro de motoristas |
| cnh | text[] not null default '{}' | subconjunto de {A,B,C,D,E}, só as que constam na carteira. É do militar: pode estar gravada com `motorista = false`; para a escala só vale com `motorista = true` (regra do motor, `cnhParaEscala`). Até a 0022 havia um check que a exigia vazia fora do quadro; a 0023 o tirou |
| voluntario_jes | boolean not null default false | RN-46 |

O quadro e o "ativo" saíram do militar na 0029: valem por período, no `rastreio` (`quadro_id` e `situacao_id`). Nos testes e no CI, só CPF fictício com dígitos verificadores válidos.

A hierarquia de CNH (decisão de 18/11/2026, regra do CTB): A é uma categoria isolada: não habilita nenhuma outra e nenhuma outra a habilita. As demais seguem a cadeia B, C, D, E (regra do CTB): B habilita B; C habilita C e B; D habilita D e C (e, pela cadeia, B); E habilita E e D (e, pela cadeia, C e B). É regra de domínio, no código (RN-12; `CNH_HABILITA` em `pacotes/dominio/src/cnh.ts`). Não vai para tabela. TELEFONE não existe (D7).

### equipe
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| unidade_id | uuid FK | em geral uma seção |
| nome | text | "Alfa"; único por unidade |
| tipo | text | `pronto`, `adm` ou `externa` (`0054_equipes_como_cadastro`) |
| posicao_ciclo | int null | a posição no ciclo do Pronto, de 1 a 8; só as do Pronto a têm (`0064_ciclo_do_pronto`) |
| ativa | boolean | a equipe desativada sai da escolha |

### rastreio
O rastreio do militar: a lotação (a unidade), a equipe, a jornada, o quadro e a situação em cada período. A escala de março continua mostrando a situação de março. "Lotação" é só a unidade; o conjunto no tempo é o rastreio. A tabela se chamava `lotacao` até a 0022 (renomeada na 0023, com as mesmas colunas, índices e regras).

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| militar_id | uuid FK | |
| unidade_id | uuid FK | |
| equipe_id | uuid FK null | equipe da mesma unidade (gatilho) |
| jornada | text not null | `pronto` ou `adm` |
| quadro_id | uuid FK null | o quadro no período (0029); nulo passa e a ficha mostra a pendência "Sem quadro". Que o posto pertence ao quadro é regra da API (o posto não tem histórico): ela escolhe o quadro quando ele não vem, o atual se contém o posto, senão o do posto se for um só |
| situacao_id | uuid FK not null | a situação no período, do catálogo `situacao_militar` (0029); sem valor na inclusão, o gatilho `rastreio_situacao_padrao` põe "Ativa" |
| desde | date not null | qualquer dia (o rastreio vale por dia, como os afastamentos; até a 0027 era o dia 1 do mês) |
| ate | date null | inclusive; o período seguinte começa no dia depois |

Regra: sem períodos sobrepostos por militar (exclude gist).

### situacao_militar
Catálogo do sistema, editado só pelo administrador (0029). Carga inicial: Ativa (pode ser escalado), Reserva, Agregado, Adido e Desativado (não podem). Com auditoria.

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| nome | text not null | único sem distinção de maiúsculas |
| escalavel | boolean not null | quem está nesta situação pode ser escalado (substitui o antigo `militar.ativo`) |
| ativo | boolean not null default true | desativada, sai da lista de escolha e fica nos registros antigos |
| padrao | boolean not null default false | a situação dos períodos novos ("Ativa" na carga); uma só (índice único parcial). Pode ser renomeada, mas a API não deixa desativá-la nem tirar o "pode ser escalado" |

### vinculo_externo
Militar de outra unidade autorizado a tirar serviço aqui.

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| militar_id | uuid FK | |
| unidade_id | uuid FK | unidade que aceita o militar |
| desde / ate | date | sem sobreposição por (militar, unidade) |
| observacao | text null | |

Elegibilidade (domínio): um militar pode ser alocado numa escala se, na data, tem lotação na unidade da escala **ou** um vínculo externo ativo com ela. Na lista "Escolher militar", os externos aparecem depois dos lotados e marcados como externos.

### afastamento
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| militar_id | uuid FK | |
| tipo_afastamento_id | uuid FK | tipo do catálogo do sistema (sem motivo de saúde; D7) |
| inicio / fim | date | `fim >= inicio`; sem sobreposição por militar; qualquer intervalo, inclusive férias em partes |
| motivo | text null | até 200 caracteres (check); a tela avisa "Não escreva diagnóstico." (D7; 0024) |
| boletim | text null | até 60 caracteres (check): o boletim que publicou o afastamento (0024) |

Regra (domínio): no período, o militar não aparece como opção em nenhuma vaga.

### tipo_afastamento
Catálogo do sistema todo (é institucional), editado pelo administrador na tela de Configurações (adendo de 17/11/2026, fase 3). Vem com Férias, LTS, Curso e Outro (0009) e Adido, Agregado, L.E e DTS (0024, criados sem duplicar).

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| nome | text | único |
| ativo | boolean | desativado não aparece para lançar, mas continua nos afastamentos antigos |

## Usuários e papéis

### usuario, sessao, conta e verificacao

As tabelas de login são do Better Auth (D3): `usuario`, `sessao`, `conta` e `verificacao`, com os nomes configurados em português. Acréscimos na tabela `usuario`:

| Coluna | Tipo | Regra |
|---|---|---|
| militar_id | uuid FK, único, not null | todo usuário é um militar |
| ativo | boolean default true | |
| senha_provisoria_ate | timestamptz null | `null` = senha definitiva; com data, é a senha provisória e vale até ela (7 dias; migração 0025) |

O e-mail do `usuario` é o da ficha do militar: o gatilho `militar_email_para_usuario` (0025) copia `lower(militar.email)` para `usuario.email` quando o e-mail da ficha muda, e barra apagar o e-mail de quem tem acesso ativo (`email_obrigatorio_com_acesso`).

### papel_usuario
| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| usuario_id | uuid FK | |
| unidade_id | uuid FK | o papel vale para a unidade e as de baixo |
| papel | text | `administrador` (só na unidade raiz; superusuário), `gestor` (antigo `chefe`) ou `escalante` (na tela, "auxiliar") |
| desde / ate | date | |

O quinto nível ("coordenador") deixou de existir na `0062_sem_coordenador`: quem o tinha virou gestor.

O **militar comum** não tem linha nesta tabela: é o usuário sem papel vigente. Ele vê os próprios serviços (com quem compõe cada guarnição) e as escalas publicadas da unidade da lotação dele, e não vê cadastros (adendo de 17/11/2026).

A tabela `convite`, que nunca teve uso, saiu na migração 0025: o acesso nasce da senha provisória gerada na ficha.

Não existe cadastro aberto. O primeiro administrador é criado por um comando de instalação.

## Competência, função e acesso

### competencia
O encargo de uma unidade (a **dona**, `unidade_id`) sobre um assunto de outra unidade (`alcance_unidade_id`), com vigência. Quem tem a competência age sobre aquela unidade naquele assunto, como se estivesse acima dela. Criada na `0061_competencias`; a `0063_acesso_somado` tirou o alcance "a própria árvore" (isso já vem da hierarquia) e criou `inclui_abaixo`.

| Coluna | Tipo | Regra |
|---|---|---|
| unidade_id | uuid FK → unidade | a dona do encargo |
| assunto | text | `peculio`, `escalas` ou `instrucao` |
| alcance_unidade_id | uuid FK → unidade | sobre quem vale |
| inclui_abaixo | boolean | padrão verdadeiro: vale também para as de baixo |
| desde, ate | date | `ate` nulo = em aberto; a mesma dona, assunto e alcance não se sobrepõem no tempo |

### funcao_militar
O catálogo das funções do militar na ficha (não confundir com a função na guarnição, a tabela `funcao`). Nome único sem diferenciar maiúsculas; desativar tira da escolha, mas a função fica nas fichas que já a têm. Só o administrador mantém. O militar aponta para ela em `militar.funcao_militar_id`. Migração `0033_abono_e_funcao`.

### codigo_de_acesso
O código mandado ao e-mail institucional da ficha, no primeiro acesso e no "Esqueci minha senha". Uma linha por pedido (a chave é `pedido_id`, e `militar_id` tem índice): vale 7 dias, contados do pedido, e um pedido novo não mata o anterior. Até 3 vivas por militar, e qualquer uma serve; o quarto pedido apaga a de menor `vale_ate`. Guarda-se só o resumo (`codigo_resumo`), a validade (`vale_ate`) e as `tentativas`. As `tentativas` são do militar e se repetem em todas as linhas vivas dele: o pedido novo nasce com o maior valor delas (ou 0 se não há nenhuma), e o contador só volta a zero quando todas as linhas somem (a quinta tentativa errada, o acerto, a troca de senha ou o vencimento de todas). O acerto apaga todas as linhas do militar e conclui só o pedido da que acertou. Migrações `0051_codigo_de_acesso` (um por militar) e `0096_codigo_de_acesso_por_pedido`.

### pedido_de_codigo
Cada vez que alguém pede um código, para limitar abusos: por e-mail, por origem e por dia. O e-mail e a origem ficam só como resumo. `situacao`: `enviado`, `nao_enviado`, `falhou` ou `concluido`; `concluido_em` só existe na situação `concluido`. Migração `0051_codigo_de_acesso`.

### acesso_a_modulo
Quantas vezes cada conta abriu cada cartão da tela inicial, por dia, para ordenar os cartões pelo uso. Chave: conta, `carta` e `dia`; `vezes` soma. A lista de cartas aceitas está no check (a `0079_cartas_da_inicial` a atualizou). Migração `0069_acesso_a_modulo`.

### trafego_por_rota
O medidor de tráfego do banco: por dia (de Recife), rota e método, quantas chamadas, consultas ao banco, linhas e bytes lidos e enviados. A rota é o padrão do Hono (`/api/militares/:id`), nunca o caminho; nenhuma coluna guarda usuário, militar ou parâmetro. É contador, não dado: sem auditoria. Chave: `dia`, `rota` e `metodo`. Migração `0110_trafego_por_rota`.

### pedido_da_fila
As chaves dos envios da fila sem sinal das ocorrências: cada gravação vem com uma chave (um uuid), reservada na mesma transação da gravação, para um envio repetido nunca gravar duas vezes. Guarda só a chave, a conta, a rota e a hora, nada do corpo (que traz as vítimas); as de mais de 7 dias são apagadas a cada reserva. Sem auditoria: é registro técnico. Migração `0111_pedido_da_fila`.

### secao_editavel
Que seções da própria ficha o militar pode pedir para mudar, por unidade: `identificacao`, `contato`, `dados_pessoais` e `habilitacoes`. Cada linha diz em `editavel` se a seção está liberada (sim ou não), com quem definiu e quando; uma por unidade e seção. Vale a linha da unidade mais próxima, subindo a árvore. Migração `0081_pedido_de_atualizacao`.

### pedido_de_atualizacao
O pedido do militar para corrigir a própria ficha. Só há um `aguardando` por militar. `concluido_em` marca quando todos os campos foram decididos, e `visto_em`, quando o militar viu o resultado. Migração `0081_pedido_de_atualizacao`.

### pedido_campo
Cada campo de um pedido: a seção, o campo, o valor de hoje e o pedido (`jsonb`), a situação (`pendente`, `aprovado`, `recusado`), o motivo da recusa e quem decidiu. Um campo por pedido. A `0083_pedido_em_analise` acrescentou quem está analisando (`analisando_por`, `analisando_desde`) e o "ciente" do militar (`ciente_em`). Migração `0081_pedido_de_atualizacao`.

### modulo_situacao e modulo_liberado
Os módulos publicados ou em desenvolvimento (6.244.1, migração `0114_situacao_dos_modulos`). O publicado aparece para todos; o em desenvolvimento, só para os administradores e as matrículas liberadas, com os dados de teste.

- **`modulo_situacao`:** uma linha por módulo, com a situação marcada em Configurações (`publicado` ou `em_desenvolvimento`), quem mudou e quando. Sem linha, vale o padrão do código. O Laboratório fica sempre em desenvolvimento (um check garante).
- **`modulo_liberado`:** a matrícula liberada a ver um módulo em desenvolvimento, módulo a módulo (PK `modulo, militar_id`). A liberação fica guardada mesmo com o módulo publicado, sem valer.

## Mudanças por entrega

### Fase 5, entrega 1: rastreio e CNH (migração 0023)

- **`lotacao` virou `rastreio`** (`alter table ... rename`): mesmas colunas, restrição de não sobrepor e gatilho de equipe da mesma unidade (índices, restrições e o gatilho `rastreio_equipe` ganharam o nome novo). A auditoria continua ligada à tabela, e `registrar_auditoria()` foi recriada para achar a unidade do militar pelo rastreio mais recente. Linhas de auditoria antigas continuam com `tabela = 'lotacao'`.
- **Sai o check `motorista or cardinality(cnh) = 0` de `militar`:** a CNH é do militar, esteja ou não no quadro de motoristas. Quem decide o que vale para a escala é o motor (`cnhParaEscala`: com `motorista = false`, a CNH não vale).
- **As sete seções do 2º GB:** a migração cria 2ª a 7ª SB (tipo `secao`, mãe o 2º GB, `desde` do 2º GB) quando ainda não existem, pela sigla. A 1ª SB já existia.
- A migração confere cada passo antes de mudar e pode rodar de novo (ambiente já migrado à mão).

### Fase 5, entrega 2: ficha do Pecúlio (migração 0024)

- **`militar` ganha** `nome_completo`, `sexo`, `nascimento_dia` e `nascimento_mes` (sem o ano, D7), `telefone`, `email`, `comportamento` e `comportamento_boletim`, todos opcionais no banco, com as regras descritas na tabela da seção `militar` (checks de sexo, nascimento, e-mail institucional e comportamento; índice único do e-mail sem distinção de maiúsculas).
- **`afastamento` ganha** `motivo` (até 200) e `boletim` (até 60).
- **`tipo_afastamento`:** Adido, Agregado, L.E e DTS entram no catálogo, uma vez só (LTS já existia).
- **Dono por bloco** (regra da API, sem coluna nova): os blocos do Pecúlio (identificação, dados pessoais, contato, comportamento, afastamentos, criar militar e a mudança de **lotação**) são de quem tem papel de cadastro numa unidade **acima** da lotação atual do militar; equipe, jornada, quadro de motoristas, CNH e voluntário JES são de quem tem papel na lotação ou acima. A ficha devolve `podeEditar` com o resultado.
- A migração confere cada passo antes de mudar e pode rodar de novo.

### Fase 6, entrega 5: rastreio por dia (migração 0028)

- **`rastreio.desde` aceita qualquer dia:** a migração tira a regra "dia 1" do `rastreio` (acha a regra pelo que ela diz, em `pg_constraint`; a da `unidade` fica). Os períodos que já começam no dia 1 não mudam, e a regra de não sobrepor continua.
- **"Alterar situação"** (`POST /api/militares/:id/situacao`) recebe `desde` como data: no dia do período aberto, ele é substituído; depois, o período aberto termina no dia anterior; antes, 400 com "Use o dia do período aberto ou um dia depois.".
- **Um militar, uma situação por mês nas listas e na ficha:** com dois períodos no mesmo mês, valem o de hoje (mês de hoje), o do primeiro dia (mês futuro) ou o do último (mês passado). A Grade mostra duas linhas (uma por período, cada uma só nos dias dele), e a escolha de militar e a pré-escala usam o período de cada dia.

### Fase 6, entrega 9: cadastro no tempo (migração 0029)

- **Quadro e situação por período:** `rastreio` ganha `quadro_id` e `situacao_id`; a migração copia o quadro e o "ativo" de cada militar para todos os períodos dele ("ativo" vira Ativa; o resto, Desativado) e só então tira `militar.quadro_id`, `militar.ativo` e a FK composta `militar_posto_no_quadro`.
- **`situacao_militar`:** o catálogo das situações, com `escalavel`. As escalas, a Grade, o Voluntariado e a escala dos oficiais leem o quadro e a situação do período de cada dia.
- **"Alterar situação"** (`POST /api/militares/:id/situacao`) aceita `quadroId` e `situacaoId` (de quem cuida do Pecúlio); omitidos, o período novo repete os do atual. Trocar o posto ajusta o quadro do período aberto (no lugar, se começou hoje; senão fecha na véspera e abre outro).
- **Dados pessoais (D7 revista):** `militar` ganha `cpf`, `nascimento_ano` e o endereço (`cep`, `logradouro`, `numero`, `complemento`, `bairro`, `cidade`, `uf`).
- A migração confere cada passo antes de mudar e pode rodar de novo.

### Fase 6, entrega 15: abono, função e posto sem BM (migrações 0033 e 0034)

- **`funcao_militar`:** o catálogo das funções do militar (`id`, `nome` com índice único sem diferenciar maiúsculas, `ativo`); com auditoria. Só o administrador inclui, renomeia e desativa; desativar tira a função da escolha, mas ela continua nas fichas que já a têm.
- **`militar`** ganha `funcao_militar_id` (FK para `funcao_militar`, vazia para quem não tem função) e `abono_permanencia` (`boolean not null default false`). Só quem cuida do Pecúlio altera os dois, pela ficha e pelas colunas FUNÇÃO e ABONO DE PERMANÊNCIA da planilha.
- **`posto_grad.sigla` sem o sufixo " BM"** (0034): tira o " BM" de cada sigla, exceto quando já existe um posto com a sigla resultante. As migrações antigas (0007 e 0026) continuam como estavam, e o motor aceita as duas formas ao ordenar. A migração pode rodar de novo.
