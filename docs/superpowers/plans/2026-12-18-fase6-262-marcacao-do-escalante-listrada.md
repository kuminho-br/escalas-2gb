# 6.262: a marcação do escalante aparece listrada no Voluntariado (item 232)

> **Para quem executa:** use superpowers:executing-plans e, na tela, frontend-design:frontend-design. Sonnet high executa; Opus medium revisa. Branch `fase6-262-marcacao-do-escalante-listrada`, a partir da `main`. Ao fim: push e resumo nas 8 partes à PLANEJAMENTO.

**Objetivo:** no calendário do Voluntariado (Confecção › Voluntariado, militar aberto; e o militar no próprio voluntariado), quem olha sabe o que o militar marcou e o que o escalante pôs por ele.

**Decidido pelo usuário (18/12):**
- A marcação do militar fica em vinho cheio. A do escalante fica no mesmo vinho, **listrada na diagonal**. A legenda ganha "Marcado pelo escalante". O cadeado (travado pelo serviço) vai por cima das duas.
- **O listrado é só do escalante.** Hoje o listrado quer dizer "bloco marcado em parte". Isso acaba: o bloco marcado em parte passa a ter **pintado só o pedaço do tamanho do tempo marcado**, na proporção dentro do bloco (ex.: no bloco das 08h às 20h, com 08h às 14h marcados, fica pintada a metade da esquerda). Esse pedaço sai cheio ou listrado, conforme quem marcou.

**Decisões da PLANEJAMENTO (pequenas):**
- Importado (`origem = 'importacao'`) e `manual` contam como do escalante (listrado). `militar` é cheio.
- Quando o militar salva o dia, o que o escalante pôs e ficou continua sendo do escalante (o militar não "assume" o listrado ao salvar).
- A dica ao parar o mouse (ou ao tocar) num horário do escalante diz "Marcado por Cb FONSECA em 18/12". Quando não se sabe quem foi (linhas antigas ou importadas), diz "Marcado pelo escalante".
- Bloco com o horário marcado parte pelo militar e parte pelo escalante: cada pedaço se pinta com o seu desenho, na proporção.

## Como está hoje (origin/main)

- `disponibilidade` (migração 0018) já guarda `origem` (`manual`, `importacao`, `militar`), mas não guarda quem marcou nem quando.
- `alterarDias` (`apps/api/src/voluntariado/lancamento.ts:66-79`) apaga o dia inteiro e regrava as faixas unidas com uma origem só. Se o militar marcou e o escalante acrescenta um horário, tudo vira do escalante.
- `faixasDoMes` (`apps/api/src/voluntariado/leitura.ts:183`) lê só a data, o início e o fim, e une as faixas. A tela não recebe a origem.
- `voluntariado_apagado_da_alocacao` (migração 0104) corta as faixas no horário de um serviço e devolve as sobras com a mesma origem.
- Na tela, `CalendarioDoVoluntariado.tsx:391-392`: o cheio é `bg-vinho`; o parcial é o listrado de 135°. A legenda fica em `:471-476`.

## Tarefa 1: banco e gravação (API)

**Migração `0116_quem_marcou_o_voluntariado.sql`** (ainda não há nenhuma 0116 na DESENVOLVIMENTO 2):
- `alter table disponibilidade add column marcado_por uuid references usuario (id), add column marcado_em timestamptz` (as duas podem ser nulas; as linhas antigas ficam nulas).
- `create or replace function voluntariado_apagado_da_alocacao(...)`: o mesmo corpo da 0104, só que as sobras dos dois lados voltam também com `marcado_por` e `marcado_em` da faixa original. Copie o corpo da 0104 e mude só os dois `insert` (e o `select` da faixa).
- A migração precisa poder rodar de novo (use `if not exists`).

**`alterarDias`** (`lancamento.ts`): grava a origem de cada horário.
- Para cada dia dado, leia as linhas do dia com origem, `marcado_por` e `marcado_em`. Seja `D` as faixas novas do dia, unidas.
- Cada linha antiga fica com o pedaço dela que está em `D` (a interseção, que pode virar mais de um pedaço), com os mesmos origem, `marcado_por` e `marcado_em`.
- O que está em `D` e não estava em nenhuma linha antiga é o que entra agora: une, origem `militar` (se é ele quem grava) ou `manual`, `marcado_por = usuarioId`, `marcado_em = now()`.
- Não una horários de origens ou de autores diferentes.
- Dia em que nada mudou não se apaga nem se regrava: a auditoria não ganha linhas à toa.
- O registro `voluntariado_corrigido` continua como está, comparando as faixas unidas de antes e de depois.

**Leitura** (`leitura.ts`): `faixasDoMes` continua como está; as travas, as recusas e o registro usam ela.
- Crie `marcacoesDoMes(c, militarId, mes): Promise<MarcacaoDoVoluntariado[]>`. Ela une só os pedaços vizinhos com a mesma origem vista (`militar` ou `escalante`) e o mesmo autor. Para cada marcação, traz o autor (`usuario → militar → posto_grad`) como "Cb FONSECA" e a data `marcado_em` em `YYYY-MM-DD`.
- No contrato (`pacotes/contratos/src/voluntariado.ts`):
  - `MarcacaoDoVoluntariado = { data, inicio, fim, por: 'militar' | 'escalante', quem: string | null, em: string | null }`;
  - `VoluntariadoDoMilitar` ganha `marcacoes: MarcacaoDoVoluntariado[]` (do mês aberto; o "Copiar do mês anterior" segue com `doMesAnterior`).

**Testes (API, PGlite)**, num arquivo novo `apps/api/src/voluntariado/voluntariado-quem-marcou.test.ts`, com militares fictícios e a marca `de_teste`:
- O militar marca 08:00–12:00. O escalante salva o dia com 08:00–12:00 e 14:00–18:00. A linha das 08h continua `militar`; a das 14h é `manual`, com `marcado_por` do escalante.
- O escalante tira 10:00–12:00 de uma marcação do militar (08–12). Fica 08–10 `militar`, e o registro `voluntariado_corrigido` é gravado.
- Horários vizinhos de origens diferentes (militar 08–12, escalante 12–16) não se unem; na leitura, `marcacoes` traz dois itens, e `faixas` traz um só (08–16).
- O militar salva o dia com o horário que o escalante pôs. O horário continua `manual`.
- Uma linha `importacao`, ou com `marcado_por` nulo, aparece com `por: 'escalante'` e `quem: null`.
- O gatilho do serviço corta a faixa do escalante, e as sobras ficam com `marcado_por` e `marcado_em`.
- Salvar sem mudar o dia não toca a tabela: não aparece linha nova de auditoria.

Se algum teste de tráfego (`trafego-*`) medir a resposta do voluntariado, regrave o gabarito com `GRAVAR_GABARITO=1` e diga no resumo quantos bytes subiram.

## Tarefa 2: a tela

**`CalendarioDoVoluntariado.tsx`** (e os componentes de bloco dele):
- O desenho de cada bloco vem de `dados.marcacoes`, não de `dados.faixas`, nos pedaços marcados.
- A marcação do militar é `bg-vinho` cheio. A do escalante é o listrado de 135° de hoje (o `repeating-linear-gradient` de vinho e superfície), que deixa de servir ao parcial.
- **Bloco marcado em parte:** pinte só o pedaço do tamanho do tempo marcado, na posição e na proporção dentro do bloco. O resto do bloco fica como bloco não marcado. Se houver mais de um pedaço, pinte cada um.
- O que o escalante acabou de marcar e ainda não salvou já aparece listrado (e, para o militar no próprio voluntariado, cheio). Quem desenha a marca nova é quem está com a tela aberta.
- Cadeado: continua por cima, igual nos dois desenhos.
- Dica (o `title` / nome acessível do bloco e o toque do celular): no pedaço do escalante, acrescente "marcado por Cb FONSECA em 18/12", ou "marcado pelo escalante" sem o nome. No do militar, nada muda.
- Legenda: depois de "Marcado", entra "Marcado pelo escalante" com a amostra listrada. A amostra de "Marcado e travado pelo serviço" continua como está.
- O militar, no próprio voluntariado, vê o mesmo desenho.

**Testes (web)**, em `apps/web/src/__testes__/voluntariado-quem-marcou.test.tsx`:
- Um bloco do militar tem a classe do cheio; um do escalante, a do listrado.
- O bloco das 08h às 20h, com 08h às 14h marcados, pinta um pedaço de 50% de largura (ou altura, conforme o eixo do bloco).
- O nome acessível do bloco do escalante contém "marcado por Cb FONSECA em 18/12".
- A legenda mostra "Marcado pelo escalante".
- A marca nova do escalante, ainda não salva, sai listrada.
- Ajuste os testes de hoje que procuram o listrado para dizer "marcado em parte" (`voluntariado.test.tsx`, `voluntariado-travas.test.tsx`).

## Documentação (no mesmo PR)

- Regra nova **RN-171** em `docs/negocio/regras/cotas-voluntariado-permutas.md` (e, em `docs/negocio/regras/LEIAME.md`, a próxima passa a ser a RN-172): cada horário do voluntariado guarda quem marcou; o que o escalante põe aparece listrado e não apaga o que o militar marcou.
- Uma linha em `docs/decisoes.md` (com as 3 colunas, data 18/12/2026): "marcação do escalante listrada; o bloco em parte pinta só o tempo marcado", com "Onde está" apontando a RN-171 e o calendário do Voluntariado.

## Antes de enviar

`pnpm test && pnpm typecheck && pnpm build:vercel`. **Não aplique a migração no banco real**: quem aplica é a PLANEJAMENTO, depois do deploy.

## Para a revisão (Opus)

- O dia que mistura militar e escalante, depois de várias gravações alternadas, não pode virar só de um nem perder minutos.
- Um bloco que passa da meia-noite (20h às 08h), marcado em parte: a proporção tem que bater com os dois dias.
- A trava `travarMes` continua antes de ler as linhas.
- O tamanho da resposta: `marcacoes` não pode duplicar o mês anterior.
