# 6.306: o nome único na linha da árvore, em toda gravação

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** toda gravação de serviço, escala, guarnição, função e equipe recusa um nome que já exista **na mesma linha da árvore**. Isso fecha a etapa 4 da herança.

**Origem:** a spec da herança, [seção 5.3 e etapa 4](../specs/2026-12-22-heranca-especializacao-generalizacao-design.md). O usuário mandou planejar em 24/12, depois de gravadas as fusões da 6.301 e o acerto delas (6.304, 6.305). Com essa gravação, o banco real não tem mais nenhum nome repetido na mesma linha: o relatório da 6.305 deu "0 nomes repetidos".

**Arquitetura:** uma função e uma regra no banco (migração **0130**), para valer em toda porta de entrada sem conferir rota por rota: as rotas, a importação, o Laboratório (o espelho tem esquema próprio e as mesmas regras) e os scripts.
- A função `nome_na_linha(tabela text, unidade uuid, nome text, exceto uuid)` devolve o primeiro item da mesma linha que já tem esse nome, com o nome dele e o nome da unidade dona; sem conflito, não devolve nada.
- A regra `nome_unico_na_linha` (before insert or update of nome, unidade_id) chama a função e recusa com `raise exception`. `respostaDoErroDoBanco` já devolve P0001 como 409 com o texto da regra (`apps/api/src/erros.ts:50`).
- A API usa a mesma função **antes** de gravar onde precisa dar a resposta com o campo (as telas) ou apontar a linha (a importação).

**Plano anterior:** [6.301](2026-12-23-fase6-301-fusoes-e-nomes-unicos.md).

## Restrições gerais

- **Mesma linha (spec 5.3):** a unidade é a mesma, ou uma das duas está acima da outra: `a.caminho @> b.caminho or a.caminho <@ b.caminho`, sobre `unidade.caminho`. Unidades irmãs e outros ramos podem repetir o nome.
- **Comparação:** `lower(btrim(nome))`, que ignora a caixa e os espaços nas pontas. É a da spec, a do índice 0038 e a do levantamento da 6.301. **Decisão da PLANEJAMENTO:** não usar o `normalizar` das rotas, que tira acentos e sinais ("1ª SB" = "1SB"). Com ele, a regra recusaria nomes que o relatório da 6.301 deu como únicos. As conferências por unidade que já existem nas rotas continuam como estão.
- **Contam todos os itens:** ativos, desativados e guardados.
- **Cadastros:** `servico`, `escala`, `guarnicao`, `funcao` e `equipe`. O turno não tem nome: é a letra, já única por serviço.
- **Concorrência:** a regra pega `pg_advisory_xact_lock(hashtext('nome_unico_' || tg_table_name))` antes de procurar. Dois pedidos ao mesmo tempo com o mesmo nome em unidades da mesma linha dão um 201 e um 409.
- **Texto da recusa (exato):** `Já existe "<nome encontrado>" em <nome da unidade dona>, na mesma linha da árvore. Escolha outro nome.`
- **O que já está no banco não é conferido de novo.** A migração só cria a função e a regra; um item antigo repetido (no espelho, por exemplo) só é recusado quando alguém gravar o nome ou a unidade dele. A migração não falha.
- **Subir de dona** (`update ... set unidade_id`) também é conferido: a unidade de cima não pode tomar um nome que alguma de baixo já usa.

## Foco da revisão

- Renomear um item para o mesmo nome com outra caixa ("pronto" → "Pronto") não é conflito com ele mesmo (`exceto`).
- A adaptação (`apps/api/src/cadastros/adaptacao.ts:181-189`) hoje copia o nome da origem, e a origem está sempre na mesma linha. Ver a Tarefa 2.
- A importação não pode responder 500. O conflito vira linha com problema, com a aba e a linha.
- Dois pedidos ao mesmo tempo, em unidades diferentes da mesma linha (a seção e a SB acima dela), dão um 201 e um 409.
- A função de uma guarnição de baixo com o nome de uma função do CBMPE é recusada. Hoje a rota só olha para cima (`funcoesVisiveis`) e deixaria passar o caso inverso.

---

### Tarefa 1: a função e a regra no banco (migração 0130)

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0130_nome_unico_na_linha.sql`
- Teste: `apps/api/test/nome-unico-na-linha.test.ts`, com o padrão de `montarApi` de `apps/api/test/nomes-simultaneos.test.ts`.

- [ ] **Passo 1: os testes que falham.** Para cada um dos 5 cadastros, pela API e com nomes fictícios:
  - `mesmaLinhaRecusa`: o item na unidade de cima (`api.ids` de cima) e um novo na seção com o mesmo nome em outra caixa dão 409, com o texto exato da restrição.
  - `abaixoRecusa`: o item na seção e um novo na unidade de cima com o mesmo nome dão 409.
  - `irmasPodem`: duas unidades irmãs com o mesmo nome dão 201. Se `montarApi` não tiver duas irmãs, criar uma pela carga do teste.
  - `renomearParaSiMesmo`: renomear trocando só a caixa dá 200.
  - `desativadoConta`: um item desativado na unidade de cima ainda recusa o nome.
  - `concorrencia`: dois POST ao mesmo tempo, um na seção e outro na unidade de cima, dão `[201, 409]`.
- [ ] **Passo 2:** rodar `pnpm --filter api test nome-unico-na-linha`. Os testes falham, porque hoje só a mesma unidade é conferida.
- [ ] **Passo 3:** escrever a migração 0130 com a função, a regra nas 5 tabelas e o texto exato.
- [ ] **Passo 4:** os testes passam. `nomes-simultaneos` continua passando.
- [ ] **Passo 5: commit** `6.306: o nome único na linha da árvore, no banco (migração 0130)`.

### Tarefa 2: as rotas, a adaptação e a importação respondem bem

**Arquivos:**
- Alterar: `apps/api/src/cadastros/{servicos,escalas,guarnicoes,equipes}.ts`. Onde a rota já confere o nome antes de gravar (`servicoComNome`, `escalaComNome`, `nomeJaUsado`, `funcoesVisiveis` e `nomeJaExiste`), acrescentar a conferência da linha pela função `nome_na_linha`, com a mesma resposta 409 e `campos: { nome }` (o modelo é `equipes.ts`). Toda gravação fica dentro de `respostaDoErroDoBanco`.
- Alterar: `apps/api/src/cadastros/adaptacao.ts`:
  - sem nome no corpo, o nome da cópia passa a ser `<nome da origem> <rótulo da lotação da unidade>`, o padrão da etapa 4 (ex.: "Ordinário 1ªSB/2ºGB");
  - a regra de que a cópia do serviço fixo leva o mesmo nome (`:184`) sai. No lugar dela, adaptar um serviço fixo é recusado com 409: `O serviço "<nome>" é fixo e não pode ser adaptado.` A 6.307.3 tira essa recusa junto com o fixo;
  - se a tela da adaptação preenche o campo do nome com o nome da origem, ela passa a preencher com o mesmo padrão (ler a tela antes; se não houver campo, nada muda nela).
- Alterar: `apps/api/src/importacao/servicos-escalas.ts` e `apps/api/src/importacao/guarnicoes.ts`. Antes de gravar, todo nome novo passa por `nome_na_linha`. O conflito vira linha com problema: aba, linha e o texto exato da restrição. Nada é gravado, como nos outros problemas.
- Teste: no mesmo arquivo da Tarefa 1, mais:
  - `adaptarGanhaNomeProprio`: adaptar sem nome dá 201, com o nome "origem + rótulo";
  - `adaptarFixoRecusa`: adaptar um serviço fixo dá 409, com o texto exato;
  - `importacaoApontaALinha`: uma planilha com um serviço novo de nome igual ao da unidade de cima volta com a linha com problema e não grava nada.

- [ ] **Passo 1:** os testes que falham.
- [ ] **Passo 2:** a mudança nas rotas, na adaptação e na importação.
- [ ] **Passo 3:** `pnpm --filter api test nome-unico-na-linha adaptacao importacao nomes-simultaneos` passam. Os testes de adaptação que esperavam o nome da origem passam a esperar o novo padrão.
- [ ] **Passo 4:** `pnpm test && pnpm typecheck && pnpm build:vercel` passam.
- [ ] **Passo 5: commit** `6.306: rotas, adaptação e importação respondem ao nome repetido na linha`.

**Ao fim:**
- no [LEIAME dos planos](LEIAME.md), a linha da 6.306 passa a "em produção (branch, sem PR ainda)";
- a regra RN-111 e o verbete "Adaptar o nome" do glossário passam a dizer que o nome é único na linha. O texto vai no mesmo PR;
- enviar a branch e o resumo à PLANEJAMENTO. A migração 0130 roda depois do deploy.
