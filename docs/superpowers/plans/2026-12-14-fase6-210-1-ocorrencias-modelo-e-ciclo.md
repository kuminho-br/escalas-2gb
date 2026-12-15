# 6.210.1 Registro de ocorrências: o modelo, os cadastros e o ciclo na API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O banco e a API do registro de ocorrências: os catálogos, as marcas da escala, quem despacha e quem vê, a ocorrência com o andamento, o encerramento, o empenho da guarnição com os horários e a baixa, e o painel diário das guarnições. As telas vêm na 6.210.2; o endereço e o mapa na 6.210.3.

**Architecture:** Um módulo novo `apps/api/src/ocorrencias/` (rotas por assunto, como os outros), tabelas novas na migração 0109, o contrato em `pacotes/contratos/src/ocorrencias.ts`. A regra pura (o dia de serviço, o turno do Mapa, a ordem dos horários, a validação do encerramento) vai em `pacotes/dominio/src/ocorrencias.ts`, com testes em `pacotes/dominio/test`. Tempo real por consulta periódica (como o quiz e a enquete): a API dá a leitura do serviço com uma marca de versão, e a tela relê.

**Tech Stack:** Hono, Postgres (PGlite nos testes), zod, Vitest.

**Spec:** `docs/ideias/ocorrencias.md` (na main pelo PR da ideia), modelada com o usuário em 14/12 pela CONCEPÇÃO: as regras do sistema atual que continuam, as decisões 1 a 22, as propostas aceitas e "O modelo". O mockup da DESIGN, prancha 1, `docs/telas/refatoracao/ocorrencias/` (branch `docs-manual-visualizacao`, commit 7c73cfd), serve de conferência dos campos e estados.

## Global Constraints

- Migração **0109** (`0109_ocorrencias.sql`). A 0108 é da 6.208 (o tema); se a 6.208 ainda não tiver mesclado quando esta for ao PR, o número fica e a ordem de merge é 0108 antes.
- Nomes de tabela e coluna em português, no padrão do banco; todas com o gatilho `registrar_auditoria`.
- **Dia de serviço:** das 08h às 08h, Recife; a ocorrência pertence ao dia de serviço do acionamento. **Turno do Mapa:** 1º das 08h às 20h, 2º das 20h às 08h, pelo acionamento.
- **Estados:** `acionada` → `em_andamento` → `finalizada`, e `acionada` → `finalizada` direto; "Reabrir" volta a `em_andamento`. O estado só muda pelas ações (andamento, finalizar, reabrir).
- **Anulada** é um motivo de finalização que não conta em lugar nenhum e continua no histórico.
- **Quem vê** (decisão 4) vale em toda rota, inclusive as que vierem (exportação): nível de acesso na SB ou acima, ou a competência `ocorrencias` que alcance a SB; mais quem está despachando (vê as do GB) e o militar da guarnição empenhada (vê aquela). O estado das vítimas é dado de saúde (LGPD).
- **Quem despacha** (decisão 3), os três caminhos somados: escalado numa função com a marca "despacha ocorrências", na lista de habilitados da unidade, ou quem assumiu o despacho no dia de serviço (vale até as 08h).
- **Quem edita:** o acionamento é de quem despacha; o andamento e o encerramento também do militar escalado na guarnição empenhada, enquanto está de serviço nela (decisão 1). Depois de finalizada: até as 08h, quem despacha e a guarnição empenhada corrigem, reabrem e anulam; depois, só nível de acesso ou a competência (decisão 6).
- O andamento é uma linha do tempo: cada entrada é nova; nenhuma se edita nem se apaga (decisão 7).
- Os motivos de finalização nascem na migração com os 6 do AppSheet (Atendida: pela natureza, exige a classificação completa; Sem atuação, Cancelada, Trote, Destaque: linha própria; Anulada: não conta), editáveis pelo administrador (decisão leve da PLANEJAMENTO: o Espelho precisa deles desde o começo; continuam cadastro).
- A taxonomia e os municípios chegam por planilha (o modelo fixo do sistema, com prévia e erro linha a linha, como as outras importações em `apps/api/src/importacao/`). Nada de dado real do AppSheet no repositório; os testes usam nomes fictícios.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Quem não tem nível, nem competência, nem despacha, nem está na guarnição empenhada não lê nenhuma ocorrência (403 ou fora da lista), em nenhuma rota.
2. O militar da guarnição empenhada edita o andamento e o encerramento só enquanto está escalado nela; às 08h do fim do serviço, perde.
3. A guarnição empenhada e desviada para outra ocorrência: o primeiro empenho fica com a volta encerrada, a marca "desviada para…", sem "chegou no zero"; a guarnição só volta a Disponível com o "chegou no zero" do último empenho.
4. Finalizar como Atendida sem grupo e subgrupo (nem "Outro"): recusado; com subgrupo que pede área, sem a área: recusado; o encerramento antes do acionamento: recusado.
5. Quem estava na guarnição fica gravado no empenho: mudar a escala depois não muda a ocorrência; até as 08h, quem despacha ajusta a lista.

---

### Task 1: O domínio (regras puras)

**Files:**
- Create: `pacotes/dominio/src/ocorrencias.ts`, `pacotes/dominio/test/ocorrencias.test.ts`

**Interfaces:**
- `diaDeServico(instante: Date): string` (aaaa-mm-dd, Recife, das 08h às 08h); `turnoDoMapa(instante: Date): 1 | 2`.
- `proximoHorario(empenho): 'saiu_do_quartel' | 'chegou_ao_local' | 'saiu_do_local' | 'chegou_ao_hospital' | 'saiu_do_hospital' | 'chegou_no_zero' | null` (o hospital é opcional: depois de "saiu do local", os dois próximos possíveis são "chegou ao hospital" e "chegou no zero").
- `validarEncerramento(o, motivo, subgrupo): string[]` (as frases das recusas do Review Focus 4).
- `situacaoDaGuarnicao(escalados, empenhos, baixa, agora): { tipo: 'disponivel' } | { tipo: 'empenhada'; ocorrenciaId; fase } | { tipo: 'indisponivel'; motivo }`.

- [ ] **Step 1:** os testes (as viradas das 08h e das 20h; a ordem dos horários com e sem hospital; o desvio; as recusas do encerramento; as três situações).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.210.1: as regras das ocorrências no domínio`).

### Task 2: A migração 0109

**Files:**
- Create: `apps/api/banco/migracoes/0109_ocorrencias.sql`, `apps/api/test/migracao-0109.test.ts`

O que a migração cria (os nomes seguem "O modelo" do documento da ideia):
1. Catálogos únicos do administrador: `ocorrencia_natureza (id, nome, ordem_no_mapa)`, `ocorrencia_grupo (id, natureza_id, nome)`, `ocorrencia_subgrupo (id, grupo_id, nome, pede_area boolean)`, `ocorrencia_motivo (id, nome, conta_no_mapa text check in ('pela_natureza','linha_propria','nao_conta'), linha_no_mapa text, exige_classificacao boolean)` com os 6 motivos, `municipio (codigo_ibge text primary key, nome)`.
2. Do GB: `ocorrencia_area_de_atendimento (codigo_ibge, unidade_id)` (um por município), `unidade.atua_em_qualquer_lugar boolean default false`, `despachante_habilitado (id, unidade_id, militar_id, incluido_por, incluido_em, tirado_por, tirado_em)`.
3. No que existe: `funcao.despacha_ocorrencias boolean default false`, `funcao.chefe_da_guarnicao boolean default false`, `guarnicao_versao.telefone_funcional text`, e o `check` do assunto da competência (0061) passa a aceitar `ocorrencias`.
4. O serviço do dia: `despacho_assumido (id, militar_id, dia_de_servico date, assumido_em)`, `guarnicao_baixa (id, guarnicao_id, desde, motivo, previsao_de_volta, marcada_por, voltou_em, voltou_por)`.
5. A ocorrência: `ocorrencia` (as colunas do acionamento e do encerramento de "O modelo", com `estado`, `dia_de_servico` e `turno_do_mapa` gravados no acionamento, e as `check` das regras), `ocorrencia_andamento` (sem update nem delete: um gatilho recusa), `ocorrencia_empenho` (com os horários e `desviada_para uuid references ocorrencia_empenho`, `unique (ocorrencia_id, guarnicao_id)`), `ocorrencia_empenho_militar (empenho_id, militar_id, funcao_id)`.

- [ ] **Step 1:** o teste (as tabelas, as `check`, os 6 motivos, o andamento que não se altera, o assunto novo na competência).
- [ ] **Step 2:** ver falhar; **Step 3:** escrever; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.210.1: as tabelas das ocorrências (migração 0109)`).

### Task 3: Quem despacha, quem vê, quem edita

**Files:**
- Create: `apps/api/src/ocorrencias/acesso.ts`
- Test: `apps/api/test/ocorrencias-acesso.test.ts`

**Interfaces:** `quemDespacha(c, usuarioId, agora): Promise<{ despacha: boolean; por: 'escala' | 'habilitado' | 'assumido' | null }>`, `podeVerOcorrencia(c, usuarioId, ocorrencia, agora)`, `podeEditar(c, usuarioId, ocorrencia, parte: 'acionamento' | 'andamento' | 'encerramento' | 'reabrir' | 'anular', agora)`, a partir de `podeNoAssunto(…, 'ocorrencias', …)`, da escala do dia e das marcas da função.

- [ ] **Step 1:** os testes (Review Focus 1 e 2; os três caminhos de despachar; a virada das 08h).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.210.1: quem despacha, vê e edita as ocorrências`).

### Task 4: O contrato e as rotas do ciclo

**Files:**
- Create: `pacotes/contratos/src/ocorrencias.ts`, `apps/api/src/ocorrencias/rotas.ts`, `apps/api/src/ocorrencias/ciclo.ts`, `apps/api/src/ocorrencias/painel.ts`
- Modify: `apps/api/src/rotas-do-sistema.ts` (monta as rotas; o Laboratório também as tem, sobre o espelho), as varreduras de rota (`so-consulta`, `registros-alheios`, `travas-nas-rotas`, `laboratorio-isolamento`)
- Test: `apps/api/test/ocorrencias-ciclo.test.ts`, `apps/api/test/ocorrencias-painel.test.ts`

As rotas (todas com o "quem vê" e o "quem edita" da Task 3):
- `GET /ocorrencias/servico?dia=aaaa-mm-dd` — as do dia de serviço (abertas e finalizadas), os empenhos, as guarnições do dia com a situação, e `versao` (o maior `atualizado_em`), para a tela reler.
- `POST /ocorrencias` (acionar: SB, município, natureza, o resto opcional; a SB vem da escala de quem despacha e pode ser trocada), `PATCH /ocorrencias/:id` (corrigir o acionamento), `POST /ocorrencias/:id/andamentos`, `POST /ocorrencias/:id/finalizar`, `POST /ocorrencias/:id/reabrir`.
- `POST /ocorrencias/:id/empenhos` (empenha a guarnição e grava quem estava nela), `POST /empenhos/:id/horarios` (`{ horario, em }`; o `em` é a hora do aparelho, ajustável), `DELETE /empenhos/:id/horarios/:horario` (o "Desfazer" do último toque), `PUT /empenhos/:id/militares` (ajustar quem estava, até as 08h), o desvio no empenho novo (`desviarDe: empenhoId`).
- `POST /guarnicoes/:id/baixa`, `POST /guarnicoes/:id/voltou`.
- `POST /ocorrencias/despacho/assumir`.
- A mensagem do WhatsApp: `GET /ocorrencias/:id/mensagem` (o texto do estado atual, com os textos padrão "NÃO", "NÃO SE APLICA", "A DEFINIR" no campo em branco).

- [ ] **Step 1:** os testes (Review Focus 3, 4 e 5; o empenho que aparece no painel; a baixa e a volta; a mensagem dos três estados).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.210.1: o ciclo da ocorrência e o painel das guarnições`).

### Task 5: Os cadastros mínimos

**Files:**
- Create: `apps/api/src/ocorrencias/cadastros.ts` (a taxonomia, os motivos, os municípios, a área de atendimento, a marca "atua em qualquer lugar", os habilitados; as marcas das funções e o telefone funcional entram nas telas de cadastro que já existem, da função e da guarnição)
- Modify: `apps/api/src/importacao/` (as duas importações novas: a taxonomia, colunas `NATUREZA`, `GRUPO`, `SUBGRUPO`, `PEDE_AREA`; os municípios, colunas `CODIGO_IBGE`, `MUNICIPIO`), com prévia e erro linha a linha
- Modify: `apps/web/src/` (as telas desses cadastros pelo mockup da prancha 2, quase gabarito: `docs/telas/refatoracao/ocorrencias/gestao.html`, commit 4740fb3: "Quem despacha" com os três quadros (só os habilitados se alteram, pelo gestor), "Classificação" em três colunas com "Pede área atingida", a carga por planilha e os "Outro" com "Virar item da lista", "Motivos de finalização" e "Área de atendimento"; e as marcas na função e o telefone na guarnição, nas telas que já existem. Ative a skill frontend-design)
- Test: os testes das importações e dos cadastros

**Quem edita:** a taxonomia, os motivos e os municípios, o administrador; a área de atendimento, a marca "atua em qualquer lugar" e os habilitados, quem tem nível no GB ou a competência `ocorrencias`.

- [ ] **Step 1:** os testes (a importação com erro linha a linha; os "Outro" para revisar; a área com uma SB por município).
- [ ] **Step 2:** ver falhar; **Step 3:** implementar; **Step 4:** ver passar.
- [ ] **Step 5:** commit (`6.210.1: os cadastros das ocorrências`).

### Fim

- [ ] Regras novas em `docs/negocio/regras/` (um arquivo novo, `ocorrencias.md`, com as RN do ciclo, do acesso e do painel; o próximo número de RN livre), o glossário (ocorrência, empenho, despachante, baixa, dia de serviço) e `docs/ideias/ocorrencias.md` apontando para a 6.210.1.
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI. DER regenerado (um bloco novo "Ocorrências" em `docs/ferramentas/der/blocos.json`).
- [ ] Revisão do Opus medium, com foco no acesso (o estado das vítimas); push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO:** vai com a 6.210.2 (as telas).
