# 6.264.1: o catálogo do ESE e as equivalências nos cadastros

> **Para quem executa:** use superpowers:executing-plans e, nas telas, frontend-design:frontend-design. Sonnet high executa; Opus medium revisa (com o model explícito). Branch `fase6-264-1-catalogo-e-equivalencias-do-ese`, a partir da `main`. Ao fim: push e resumo nas 8 partes à PLANEJAMENTO.

**Objetivo:** guardar no sistema as listas do ESE e deixar cada cadastro marcar a sua equivalência. É a primeira metade da exportação da escala para o ESE (a 6.264.2 usa estes campos).

**Fonte:** `docs/ideias/ese.md`, modelado pela CONCEPÇÃO com o usuário em 18/12/2026. Leia o documento inteiro antes de começar: a carga inicial do catálogo está nele.

## Decisões (do usuário, no documento)

- O catálogo (`ese_item`) é do sistema e só o **administrador** o altera. Os campos de equivalência são escolhas desse catálogo, sem texto livre.
- Os rótulos dos campos são "OME (ESE)", "Ponto-base (ESE)", "Grupo e lançamento (ESE)", "Categoria (ESE)", "Turno (ESE)" e "Função (ESE)".
- **Quem já altera o cadastro marca a equivalência nele.** Não há permissão nova.
- A função do ESE é marcada **em cada guarnição**, para cada função dela.
- Campo vazio quer dizer "não vai ao ESE". Isso é normal e não é erro.

## Decisões da PLANEJAMENTO (pequenas, a conferir pelo usuário)

- As equivalências **têm rotas próprias** (PUT `.../ese`), separadas do PATCH de cada cadastro. Assim, marcar a equivalência não passa pela adaptação nem pela checagem de nome e tipo do cadastro. As rotas pedem a mesma permissão do PATCH do cadastro e respeitam a mesma trava (`exigirSemTrava`).
- **OME só na unidade de tipo `grupamento`, e Ponto-base só na unidade de tipo `secao`.** O banco recusa nas outras.
- O item do catálogo **não se apaga**: desativa-se (`ativo = false`). O item inativo continua valendo onde já está marcado, mas não aparece para escolher.

## Tarefa 1: migração `0117_catalogo_do_ese.sql`

Antes, confira que a última migração em `apps/api/banco/migracoes` é a `0116_quem_marcou_o_voluntariado.sql`.

**`ese_item`**
- Colunas: `id uuid pk`, `tipo text not null check (tipo in ('ome','ponto_base','grupo','lancamento','categoria','turno','funcao'))`, `nome text not null`, `codigo_ese text`, `pai_id uuid references ese_item(id)`, `so_no_editar boolean not null default false`, `ativo boolean not null default true`, `ordem int not null default 0`.
- Única por `(tipo, coalesce(pai_id, '00000000-0000-0000-0000-000000000000'::uuid), nome)`: use um índice único com essa expressão.
- Checks:
  - `so_no_editar` só vale com `tipo = 'funcao'`;
  - o `pai_id` é obrigatório em `lancamento` e `funcao` e proibido nos outros tipos.
- Gatilho `ese_item_pai_coerente`: o pai de `lancamento` é um `grupo`, e o pai de `funcao` é um `lancamento`.
- Auditoria: `create trigger auditoria_registro ... execute function registrar_auditoria()`, como nas outras tabelas.

**Os campos de equivalência**, todos `uuid references ese_item(id)` que podem ficar nulos:

| Tabela | Coluna | Tipo do item | Restrição a mais |
|---|---|---|---|
| `unidade` | `ese_ome_id` | `ome` | só em `tipo = 'grupamento'` |
| `unidade` | `ese_ponto_base_id` | `ponto_base` | só em `tipo = 'secao'` |
| `guarnicao` | `ese_lancamento_id` | `lancamento` | |
| `servico` | `ese_categoria_id` | `categoria` | |
| `turno` | `ese_turno_id` | `turno` | |

- Crie uma função `ese_item_do_tipo(item uuid, tipo text) returns boolean` e use um gatilho `before insert or update` em cada tabela para recusar o item do tipo errado. Não dá para usar `check` com subconsulta.
- Mensagem da recusa: `O item do ESE não é do tipo certo para este campo.`

**`guarnicao_funcao_ese`**
- Colunas: `guarnicao_id uuid not null references guarnicao(id)`, `funcao_id uuid not null references funcao(id)`, `ese_funcao_id uuid not null references ese_item(id)`, com `primary key (guarnicao_id, funcao_id)`.
- Gatilho: o `ese_funcao_id` é do tipo `funcao`, e o pai dele é o `ese_lancamento_id` atual da guarnição. Mensagem: `Esta função do ESE não pertence ao lançamento da guarnição.`
- **Trocar o lançamento da guarnição não apaga as marcações.** Elas ficam guardadas e deixam de valer: a 6.264.2 as conta como "faltando". O gatilho da tabela só confere no insert e no update da própria linha.
- Auditoria, como em `ese_item`.

**A carga inicial** é a tabela da seção "Carga inicial do catálogo" do documento: a OME, o Ponto-base, as 3 categorias, os 2 turnos e os grupos › lançamentos › funções, com `so_no_editar` onde o documento marca "só no Editar" ou "vistas no Editar".
- Use `codigo_ese` onde o documento dá um código.
- Os dois lançamentos "UNIDADE TÁTICA DE SALVAMENTO" são itens diferentes, um sob SALVAMENTO e outro sob INCÊNDIO.
- Use `ordem` na ordem do documento.
- Use `on conflict do nothing`, para a migração poder rodar de novo.
- Não marque nenhuma equivalência nos cadastros: isso é dado, e o escalante marca na tela.

## Tarefa 2: a API

Os arquivos novos ficam em `apps/api/src/ese/`; registre as rotas em `apps/api/src/rotas-do-sistema.ts` (o Laboratório usa as mesmas, por `rotas-lab.ts`).

**Contratos**, em `pacotes/contratos/src/ese.ts` (exporte pelo índice):
- `ItemDoEse = { id, tipo, nome, codigoEse: string|null, paiId: string|null, soNoEditar: boolean, ativo: boolean, ordem: number }`
- `NovoItemDoEse` e `EdicaoItemDoEse`, em zod. O `tipo` só entra na criação; o `nome` é aparado e não pode ficar vazio.
- `EquivalenciaDoEse = { itemId: string | null }`
- `FuncoesDoEseDaGuarnicao = { funcoes: { funcaoId: string; eseFuncaoId: string | null }[] }`

**Rotas do catálogo** (`ese/catalogo.ts`):
- `GET /api/ese/itens`: qualquer pessoa com nível de acesso (`exigirAlgumPapel`). Devolve todos os itens, os inativos também, em ordem de `tipo`, `ordem` e `nome`.
- `POST /api/ese/itens` e `PATCH /api/ese/itens/:id`: só o administrador (`exigirAdministradorRaiz`).
  - Nome repetido no mesmo tipo e pai é 409: `Já existe "<nome>" nesta lista do ESE.`
  - Não se troca o tipo nem o pai de um item que já está marcado em algum cadastro: 409 `Este item já está marcado em algum cadastro.`

**Rotas das equivalências** (`ese/equivalencias.ts`). Cada uma devolve o cadastro atualizado, no formato que a tela já usa (ou `{ itemId }`, se for mais simples para a tela):
- `PUT /api/unidades/:id/ese` com `{ omeId?: string|null, pontoBaseId?: string|null }`. A permissão é a do `PATCH /unidades/:id` em `cadastros/estrutura.ts` (`temPapel(..., GESTAO)` na unidade).
- `PUT /api/servicos/:id/ese` com `EquivalenciaDoEse`. A permissão e a trava são as do `PATCH /servicos/:id` (`doRegistro(c,'servico',id)` e `exigirSemTrava(...,'servicos')`).
- `PUT /api/turnos/:id/ese`: as do `PATCH /turnos/:id`.
- `PUT /api/guarnicoes/:id/ese` com `EquivalenciaDoEse` (o lançamento): as do `PATCH /guarnicoes/:id`.
- `PUT /api/guarnicoes/:id/funcoes-ese` com `FuncoesDoEseDaGuarnicao`: a lista inteira substitui a da guarnição, e o `null` apaga.
  - Só entram funções que estão na composição de alguma versão da guarnição. Fora disso é 400: `A função não faz parte desta guarnição.`
  - Sem `ese_lancamento_id` na guarnição é 409: `Marque antes o grupo e o lançamento do ESE da guarnição.`
- Item inativo escolhido agora é 400: `Este item do ESE está desativado.` Manter o que já estava marcado não é recusa.
- O erro do gatilho vira 400 pela `respostaDoErroDoBanco` (confira o código SQLSTATE que o `raise` usa e mapeie).

**Leituras:** `carregarServico`, a ficha da guarnição e a da unidade passam a trazer os campos novos.
- Serviço: `eseCategoriaId`; cada turno com `eseTurnoId`.
- Guarnição: `eseLancamentoId` e `funcoesEse`.
- Unidade: `eseOmeId` e `esePontoBaseId`.
- Os contratos de leitura ganham os campos, que podem ficar nulos.

**Varredura de "só consulta"** (`apps/api/test/so-consulta.test.ts`): ponha `GET /api/ese/itens` na lista de leituras, se a varredura o pegar. As rotas PUT são gravações e continuam recusadas a quem só consulta. Nenhuma rota nova é leitura por POST.

**Testes da API**, em `apps/api/test/ese-catalogo.test.ts` (PGlite, unidades e militares fictícios, marca `de_teste`):
- A carga inicial tem 1 OME, 1 Ponto-base, 3 categorias, 2 turnos e os 5 lançamentos, e as funções "só no Editar" vêm marcadas.
- A migração roda duas vezes sem erro e sem repetir linhas.
- O escalante recebe 403 ao criar um item do catálogo; o administrador cria; o nome repetido no mesmo pai é 409.
- Marcar um item `turno` no campo da categoria do serviço é 400; o item certo grava; `null` limpa.
- OME numa seção é 400; numa unidade `grupamento`, grava.
- A função do ESE de outro lançamento é 400; a do lançamento certo grava. Depois de trocar o lançamento da guarnição, a marcação antiga continua na tabela.
- O PUT das funções sem lançamento na guarnição é 409.
- O escalante de outra seção recebe 403 no PUT da guarnição alheia, igual ao PATCH.
- A trava de serviços (`exigirSemTrava`) recusa o PUT do serviço e o do turno.
- Item inativo: escolher agora é 400; o que já estava marcado continua.

## Tarefa 3: as telas

**Catálogo, nas Configurações** (`apps/web/src/routes/_app/configuracoes.tsx` e `apps/web/src/lib/configuracoes.ts`):
- Uma aba nova, "Listas do ESE", só para o administrador, no mesmo padrão de "Situações do militar".
- Componente novo `apps/web/src/componentes/configuracoes/ListasDoEse.tsx`:
  - um bloco por tipo (OME, Ponto-base, Categoria, Turno, Grupos e lançamentos);
  - os grupos mostram os lançamentos dentro, e os lançamentos mostram as funções dentro;
  - cada linha mostra o nome, o código, a marca "só no Editar" (nas funções) e "ativo";
  - dá para incluir e editar.
- A cliente da API vai em `apps/web/src/api/ese.ts`.

**Campos nos cadastros.** Cada campo é uma lista de escolha (o `Selecao` do projeto) com os itens ativos do tipo, mais a opção "Não vai ao ESE" (vazio):
- **Serviço** (`routes/_app/servicos/$id.tsx`): "Categoria (ESE)".
- **Turno**: "Turno (ESE)" em cada linha de `componentes/servicos/Turnos.tsx`.
- **Guarnição** (`routes/_app/guarnicoes/$id.tsx`):
  - "Grupo e lançamento (ESE)": uma lista só, com o texto "GRUPO › LANÇAMENTO";
  - em `componentes/guarnicoes/Composicao.tsx`, uma coluna "Função (ESE)" por função, com as funções do lançamento escolhido, as "só no Editar" com a indicação "(só no Editar)";
  - sem lançamento, a coluna fica desligada e diz "Escolha antes o grupo e o lançamento";
  - a marcação que não vale mais (de outro lançamento) aparece como "Marcação antiga: escolha de novo".
- **Unidade** (`componentes/configuracoes/Estrutura.tsx`, a ficha da unidade): "OME (ESE)" só na unidade de tipo Grupamento, e "Ponto-base (ESE)" só na Seção.
- Grava ao escolher, como os outros campos de lista dessas telas (confira o padrão de cada uma; se a tela tiver um "Salvar", entra nele).
- Quem não pode alterar o cadastro vê o campo só para leitura, como os outros.
- O campo herdado (ficha só para leitura de outra unidade) também fica só para leitura.

**Testes do site**, em `apps/web/src/__testes__/ese-equivalencias.test.tsx`:
- O administrador vê a aba "Listas do ESE"; o escalante não vê.
- A ficha do serviço mostra "Categoria (ESE)" com PRONTO, SALDO e PJES, e escolher manda o PUT certo.
- A guarnição sem lançamento mostra a coluna desligada; com lançamento, oferece só as funções dele.
- A ficha do Grupamento mostra "OME (ESE)"; a da Seção mostra "Ponto-base (ESE)"; a da Divisão não mostra nenhum dos dois.

Nenhum GET novo usa POST, então a `SO_LE_OU_CONTA` de `apps/web/src/api/cliente.ts` não muda. Se você acabar criando alguma leitura por POST, ela entra na lista (a lição da 6.263).

## Documentação (no mesmo PR)

- **RN-172** em `docs/negocio/regras/sistema-e-interface.md` (ou no arquivo de regras que fala dos cadastros; escolha o mais próximo e diga no resumo qual foi): o catálogo do ESE, os campos de equivalência, quem marca cada um e o "vazio não vai ao ESE". Em `docs/negocio/regras/LEIAME.md`, a próxima regra passa a ser a RN-173.
- Uma linha em `docs/decisoes.md` (com as 3 colunas, de 18/12/2026) sobre o catálogo do ESE e as equivalências, com "Onde está" apontando a RN-172 e `docs/ideias/ese.md`.
- O glossário (`docs/negocio/glossario.md`) ganha "ESE" e "Equivalência do ESE".

## Antes de enviar

`pnpm test && pnpm typecheck && pnpm build:vercel`. **Não aplique a migração no banco real**: quem aplica é a PLANEJAMENTO, depois do deploy.

## Para a revisão (Opus)

- O índice único com `coalesce(pai_id, ...)` deixa existir os dois lançamentos "UNIDADE TÁTICA DE SALVAMENTO", um em cada grupo.
- Os gatilhos de tipo não disparam em updates que não tocam o campo (por exemplo, renomear o serviço): use `update of <coluna>` ou confira `new.x is distinct from old.x`.
- A mudança de lançamento da guarnição não apaga nem recusa as linhas de `guarnicao_funcao_ese`.
- As permissões dos PUT são exatamente as do PATCH de cada cadastro, inclusive a trava e a ficha herdada.
- A carga inicial bate com o documento, linha por linha.
