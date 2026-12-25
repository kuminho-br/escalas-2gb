# 6.268.1: o bloco "No ESE" de cada unidade na guarnição — plano

> **Para quem executa:** use superpowers:executing-plans (ou subagent-driven-development). Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura). A Tarefa 3 é de tela: ative a skill frontend-design:frontend-design.

**Objetivo:** as marcas do ESE de uma guarnição passam a ser **de cada unidade**:
- o lançamento;
- a função do ESE de cada função da composição;
- a função do ESE de cada **combinação** (a função principal mais as acumuladas).

Cada unidade tem duas exportações: a **normal** e a **acumulada**. O que a unidade não marca vem da unidade de cima mais próxima que marcou. As marcas de hoje passam a ser da unidade dona da guarnição, que é quem as fez.

**Por quê:** item 267 do Pool da VALIDAÇÃO, decisões do usuário de 25/12/2026 sobre a 6.268 (item 237). Não há padrão geral de lançamento: cada seção diz, nas próprias guarnições, como a sua exportação acontece. Os serviços e as guarnições herdados não mudam. Só a parte do ESE é de cada unidade.

**Esta parte não muda o que a exportação manda ao ESE.** A exportação passa a ler o bloco **normal** da unidade e as marcas simples (sem acumuladas). Quando a unidade não marcou nada, o resultado é igual ao de hoje. As combinações e a acumulada só começam a valer na exportação na **6.268.2**.

**Base:** a `main`.

**Migração:**
- Número: o próximo livre (hoje, **0131**). Se a 6.307.3, que reservou a 0131, ainda não tiver ido, esta fica com o número, e a PLANEJAMENTO passa a 6.307.3 para o seguinte.
- **Aplicada ANTES do deploy**, com autorização do usuário. Ela só cria e copia, e o código antigo ignora as tabelas novas.
- `guarnicao.ese_lancamento_id` e `guarnicao_funcao_ese` **ficam** no banco nesta entrega, mas o código novo não os lê nem grava mais. Saem numa limpeza futura, registrada como débito.

## Modelo (fixo)

```sql
-- o bloco "No ESE" de uma guarnição numa unidade: a exportação normal ou a acumulada
create table guarnicao_ese (
  id uuid primary key default gen_random_uuid(),
  guarnicao_id uuid not null references guarnicao (id),
  unidade_id uuid not null references unidade (id),
  modo text not null check (modo in ('normal', 'acumulada')),
  lancamento_id uuid references ese_item (id),          -- tipo 'lancamento' (gatilho, como o ese_na_guarnicao da 0117)
  unique (guarnicao_id, unidade_id, modo)
);
-- a função do ESE de uma função da composição, sozinha (acumuladas = '{}') ou numa combinação
create table guarnicao_ese_funcao (
  id uuid primary key default gen_random_uuid(),
  guarnicao_ese_id uuid not null references guarnicao_ese (id) on delete cascade,
  funcao_id uuid not null references funcao (id),        -- a função da vaga principal
  acumuladas uuid[] not null default '{}',               -- as funções acumuladas, sem repetição, em ordem crescente (check)
  ese_funcao_id uuid not null references ese_item (id),  -- tipo 'funcao', filha do lançamento do bloco (gatilho, como o guarnicao_funcao_ese_confere)
  unique (guarnicao_ese_id, funcao_id, acumuladas)
);
```

- As duas tabelas têm auditoria, como `guarnicao_funcao_ese`.
- O check de `acumuladas` (sem repetir, em ordem) fica numa função `ese_acumuladas_em_ordem(uuid[])`.
- As funções acumuladas podem ser de outra guarnição. Qualquer função visível à unidade serve; não é preciso que esteja na composição desta guarnição.
- **A cópia:** para cada guarnição com `ese_lancamento_id`, uma linha `guarnicao_ese` com a unidade dona da guarnição e `modo = 'normal'`. Para cada linha de `guarnicao_funcao_ese` cuja função do ESE é filha desse lançamento, uma linha com `acumuladas = '{}'`. As linhas guardadas de outro lançamento não são copiadas. A cópia é idempotente (`on conflict do nothing`).

## Regras (fixas)

1. **O que vale para a unidade U, por guarnição e modo:**
   - O **lançamento** é o do bloco `(G, modo)` da unidade mais próxima, entre U e as de cima (o maior `nlevel`), que tenha `lancamento_id` não nulo.
   - A **função do ESE de cada chave** `(funcao_id, acumuladas)` é a da unidade mais próxima que marcou essa chave **num bloco com o mesmo lançamento**. Uma marca de cima feita para outro lançamento não vale.
   - Toda marca resolvida traz `deUnidade`: a sigla de onde veio, ou `null` quando é da própria U.
2. **Quem altera:** quem altera a escala da unidade U, isto é, nível de cadastro em U (`exigirPapel(c, U, CADASTRO)`), sem trava do assunto `escalas` em U (`exigirSemTrava(c, U, 'escalas')`). A guarnição precisa estar na árvore de U (`naArvore(..., 'guarnicao', U, [G])`); se não estiver, 404 com `MSG_ITEM_FORA`. **Não** importa se U é a dona: a seção de baixo marca o bloco dela na guarnição herdada.
3. **Recusas,** com os mesmos textos de hoje (`recusaDaEscolha`, `MSG_GUARNICAO_SEM_LANCAMENTO`):
   - item que não existe, de outro tipo ou desativado (manter o desativado já marcado continua permitido);
   - função do ESE que não é filha do lançamento resolvido para U;
   - marcar função sem lançamento resolvido.
   - Para uma combinação, mais duas recusas: `acumuladas` vazia (use a marca simples) e a função principal dentro de `acumuladas`. Texto: `Escolha ao menos uma função acumulada diferente da principal.`
4. **Voltar a seguir a de cima:** apagar o lançamento de U no modo apaga o bloco inteiro de U naquele modo, com as funções. Apagar uma chave só apaga a linha de U.
5. **A adaptação** (`adaptacao.ts:48` e `:60`) passa a copiar o que vale para U, pela regra 1: os dois modos, com as combinações, para a guarnição nova, com a unidade U.
6. **As fusões** (`heranca/fusoes.ts`) não mudam, porque o script foi de uso único (6.305.1). Elas continuam compilando, já que as colunas antigas ficam.

## API

- `GET /guarnicoes/:id/ese?unidade=<U>`: devolve `{ normal: BlocoDoEse, acumulada: BlocoDoEse }`. O formato é `BlocoDoEse = { lancamentoId: string | null; lancamentoDe: string | null; funcoes: { funcaoId: string; acumuladas: string[]; eseFuncaoId: string; de: string | null }[] }`. Sem `unidade`, vale a dona.
- `PUT /guarnicoes/:id/ese/:modo?unidade=<U>`, com `{ lancamentoId: string | null }`.
- `PUT /guarnicoes/:id/ese/:modo/funcoes?unidade=<U>`, com `{ itens: { funcaoId: string; acumuladas: string[]; eseFuncaoId: string | null }[] }`. `null` apaga a linha de U.
- Os contratos ficam em `pacotes/contratos/src/ese.ts`. As rotas antigas `PUT /guarnicoes/:id/ese` e `PUT /guarnicoes/:id/funcoes-ese` saem, e a ficha (`carregarFicha`) deixa de trazer `eseLancamentoId` e `funcoesEse`.
- Uma função só, `blocosDoEse(c, unidadeId, guarnicaoIds[])`, em `apps/api/src/ese/blocos.ts` (novo). Ela resolve a regra 1 para várias guarnições numa consulta, e a 6.268.2 vai usá-la.
- **A exportação** (`lerAlocacoesParaOEse`, `exportacao.ts:57-77`) troca a junção com `guarnicao.ese_lancamento_id` e `guarnicao_funcao_ese` pelo bloco **normal** resolvido para a unidade do mês, com a marca simples. O resto não muda, e o teste `ese-exportacao.test.ts` continua passando sem ser alterado, a não ser pela forma de semear as marcas.

## Tarefas

### Tarefa 1: a migração

- [ ] Teste `migracao-0131.test.ts` (ou o número que ficar):
  - (a) a guarnição com lançamento e duas funções marcadas vira um bloco normal da dona, com duas linhas simples;
  - (b) a marca guardada de outro lançamento não é copiada;
  - (c) rodar duas vezes não duplica;
  - (d) o gatilho recusa uma função do ESE de outro lançamento e um lançamento de outro tipo;
  - (e) o check recusa `acumuladas` fora de ordem ou repetida;
  - (f) vale no esquema do Laboratório, como os testes de espelho da 0130.
- [ ] Ver falhar; escrever a migração; ver passar. Commit.

### Tarefa 2: a API e a resolução

- [ ] Testes em `apps/api/test/ese-por-unidade.test.ts`, com a fixture CBMPE > 2º GB > 1ª SB e a guarnição "ABT" do 2º GB:
  - `secaoHerdaOBlocoDeCima`: o 2º GB marca o lançamento X e MOTORISTA. O GET na 1ª SB devolve X e a marca, com `de: '2º GB'`.
  - `secaoMarcaOProprio`: a 1ª SB marca o lançamento Y. O GET devolve Y, e as funções de cima feitas para X **não** aparecem.
  - `mesmoLancamentoHerdaAsFuncoes`: a 1ª SB marca o mesmo lançamento X e só CHEFE. MOTORISTA continua vindo do 2º GB.
  - `combinacao`: a 1ª SB grava CHEFE + [MOTORISTA] → "CHEFE / MOTORISTA". O GET devolve a combinação, e a ordem de `acumuladas` é a do banco.
  - `combinacaoRecusada`: `acumuladas` vazia e a principal dentro de `acumuladas`. Os dois dão 400 com o texto exato.
  - `acumuladaSeparada`: o bloco acumulado da 1ª SB com o lançamento Z não muda o normal.
  - `voltarASeguir`: `lancamentoId: null` apaga o bloco da 1ª SB naquele modo, e o GET volta a mostrar o de cima.
  - `quemAltera`: o escalante da 1ª SB grava o bloco da 1ª SB numa guarnição do 2º GB (200). O escalante de outra seção dá 403. A trava `escalas` da 1ª SB dá 409. A guarnição de outro ramo dá 404.
  - `adaptacaoCopiaOQueVale`: adaptar "ABT" na 1ª SB leva para a cópia os dois modos resolvidos para a 1ª SB.
  - `exportacaoUsaOBlocoDaUnidade`: o 2º GB marca X e a 1ª SB marca Y. A exportação da escala da 1ª SB sai com o lançamento Y. Se a 1ª SB não marcar nada, sai com X, como hoje.
- [ ] Ver falhar; implementar `blocosDoEse`, as rotas, os contratos, a adaptação e a troca na exportação; ver passar. Rodar também `ese-catalogo`, `ese-exportacao`, `ese-script`, `adaptacao*` e `travas-nas-rotas`, ajustando só a forma de semear as marcas. Commit.

### Tarefa 3: a tela

A base é o esboço do item 267, aprovado pelo usuário com a modelagem.

- [ ] Na ficha da guarnição (`routes/_app/guarnicoes/$id.tsx`), a seção "ESE" vira **"No ESE · <sigla da unidade de quem lê>"** e fica **fora** do `AreaTravada`, editável também na guarnição herdada. Ela tem duas partes:
  ```
  ── No ESE · 1ª SB ──
  Normal
    Lançamento   [UNIDADE TÁTICA DE INCÊNDIO ▾]   (vem do 2º GB)
    Funções      MOTORISTA → [MOTORISTA ▾] · CHEFE → [CHEFE DE GRUPO ▾] …
    Quando acumula   CHEFE + MOTORISTA → [CHEFE / MOTORISTA ▾]   [+ Combinação]
  Acumulada (quando esta guarnição acumula outra guarnição inteira)
    Lançamento   [— ▾]
    …
  ```
  - O que vem de cima mostra "(vem do <sigla>)" em texto apagado, e o seletor fica preenchido com o valor de cima.
  - Mudar o valor grava a marca da unidade.
  - "Seguir a de cima" aparece ao lado do que é próprio e só quando há marca de cima.
  - "+ Combinação" abre: a função principal (das funções da composição), as acumuladas (multisseleção das funções visíveis à unidade) e a função do ESE do lançamento.
- [ ] A coluna "Função (ESE)" das versões e da composição (`Versoes.tsx`, `Composicao.tsx`, `EseDaComposicao`) sai, porque as funções do ESE passam a ficar só no bloco.
- [ ] Testes do site em `ese-equivalencias.test.tsx`, ajustando o da l.233 (a herdada desligada): na herdada, o bloco fica editável e mostra "(vem do 2º GB)"; "Seguir a de cima" apaga; "+ Combinação" grava a combinação.
- [ ] Commit.

### Tarefa 4: docs e verificação

- [ ] Docs:
  - **RN-172** (catálogo e equivalências): as marcas da guarnição passam a ser por unidade, com a regra 1.
  - **RN-173**: tirar o "provisório" do turno da noite e escrever "o dia em que o turno começa, inclusive o da noite", que era a parte "noite" do plano antigo e já é como o código faz.
  - **Glossário:** verbete "Exportação acumulada".
  - `docs/decisoes.md` e LEIAME dos planos (a 6.268 antiga fica como "substituída pelas 6.268.1 e 6.268.2").
  - O débito "tirar `guarnicao.ese_lancamento_id` e `guarnicao_funcao_ese`" vai para o artefato de acoplamento, pela DOMÍNIO, ou para a lista de débitos que o LEIAME indicar.
- [ ] `pnpm test` (por arquivo, se a suíte travar), `pnpm typecheck` e `pnpm build:vercel` com exit 0. Revisão Opus medium (só leitura). Push. Resumo à PLANEJAMENTO.

## Foco da revisão

1. A guarnição herdada de **duas** unidades acima: a mais próxima vence, inclusive quando ela só marcou o lançamento e a de mais acima marcou as funções para o mesmo lançamento.
2. A unidade troca o próprio lançamento depois de marcar as funções. As linhas dela ficam guardadas, como hoje, e deixam de valer; não podem aparecer como valendo.
3. O tráfego: a exportação e a ficha resolvem os blocos numa consulta só, nunca uma por guarnição.
4. A guarnição adaptada (que tem `adapta_id`) é outra guarnição. O bloco da origem não vale para a cópia depois da adaptação.
5. O laboratório: a migração e as consultas não usam o prefixo do esquema.
