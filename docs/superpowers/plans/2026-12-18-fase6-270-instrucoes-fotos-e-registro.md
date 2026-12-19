# 6.270: Instruções, as fotos guardadas e o registro do dia no Painel (itens 206 e 207)

> **Para quem executa:** use superpowers:executing-plans para cumprir este plano tarefa por tarefa, e frontend-design:frontend-design nas telas. Os passos têm caixas (`- [ ]`). O Sonnet (alto) executa e o Opus (médio) revisa.

**Objetivo:** são duas mudanças.
- Os auxiliares administrativos abrem o quadro "Fotos guardadas", onde veem e apagam as fotos de um mês, sem precisar do nível de gestor (item 206).
- No Painel das instruções, tocar num dia "Registrado" abre o registro daquele dia, com a presença e as fotos, só para ler (item 207).

**Arquitetura:**
- A permissão do zeramento ganha uma função própria, `podeZerarFotos`, que soma o nível de acesso da unidade (`CADASTRO`) à SICT de hoje.
- A tela Cronograma mostra só o quadro a quem não é gestor.
- O Painel ganha uma leitura nova: os registros de uma instrução num dia, na unidade e nas de baixo. Ela abre numa janela de leitura.
- **Sem migração.**

**Pilha:** Hono e Postgres na API, React com TanStack Router e Query no site, zod em `contratos` e vitest.

**Origem:**
- Pool da validação, itens 206 e 207 (decisão do usuário de 18/12).
- O código foi conferido em `origin/main` (ffd7b6b):
  - API: `apps/api/src/instrucoes/rotas.ts` (linhas 269-302) e `fotos.ts` (`ehSictDe`, `podeApagarFoto`);
  - site: `apps/web/src/routes/_app/instrucoes_.cronograma.tsx`, `apps/web/src/componentes/instrucoes/ZeramentoDasFotos.tsx`, `PainelDaSemana.tsx` e `apps/web/src/lib/modulos.ts:169`.

## Como está hoje

- **Auxiliar administrativo** é o nível de acesso `escalante`; o nome aparece em `apps/web/src/lib/papeis.ts:6`. `CADASTRO` reúne `escalante`, `gestor` e `administrador`. O `temPapel` vale na unidade e nas de cima dela.
- **Zeramento das fotos:** as rotas `GET /unidades/:u/instrucoes/fotos` e `POST /unidades/:u/instrucoes/fotos/apagar-mes` exigem `ehSictDe`, que é a competência Instrução ou o administrador.
- **Onde o quadro aparece:** só dentro do `CronogramaDaUnidade`. A rota e o item do menu são só do gestor (`ehGestorNaUnidade`).
- **Painel:** lê só quem tem o assunto Instrução (`podeNoAssunto`). Os dias são `{ data, registrado }` e o registro conta na unidade e nas de baixo. Nenhuma tela mostra o registro de um dia que já passou.
- **Ver uma foto:** a rota `GET /unidades/:u/aplicacao/fotos/:id` aceita três casos:
  - quem registra o dia;
  - `temPapel(CADASTRO)`;
  - SICT.

## Decisões

- **(206)** `podeZerarFotos(c, usuarioId, unidadeId)` = `temPapel(CADASTRO, unidade)` ou `ehSictDe`.
  - O alcance é o de hoje: a unidade e as de baixo.
  - Quem só consulta (`soConsulta`) não apaga.
  - A frase de recusa passa a ser: "Só o auxiliar administrativo, o gestor ou a SICT apaga as fotos do mês."
- **(206) No site:**
  - O item "Cronograma" do menu passa a aparecer também para quem tem algum nível de acesso na unidade, fora da consulta, ou para a SICT (`temAssunto(eu,'instrucao', eu.unidade.id)`).
  - Na rota:
    - o gestor vê como hoje;
    - os outros veem só o `ZeramentoDasFotos`, mais a frase "O cronograma é cadastrado pelos gestores da unidade.";
    - sem nenhuma foto, aparece só a frase.
  - O auxiliar não cadastra instrução: a API do cronograma não muda.
- **(207)** Leitura nova: `GET /unidades/:u/instrucoes/:id/registros?data=aaaa-mm-dd`.
  - Tem a mesma porta do Painel: `exigirPapel(CADASTRO)` e `podeNoAssunto('instrucao')`.
  - Devolve `RegistrosDoDia = { data, registros: RegistroDoDiaNoPainel[] }`. Cada registro tem:
    - `unidadeId`, `sigla`, `horario`, `quemMinistrou`, `adjunto` (nome ou null), `observacao`, `registradaPor`, `enviadaEm`;
    - `presentes: { nome }[]` e `ausentes: { nome, motivo }[]`, na ordem por posto, antiguidade e nome;
    - `fotos: FotoDaAplicacao[]`.
  - Os registros vêm na ordem da sigla. Em cada um, a presença é a lista gravada em `instrucao_participacao`; o "quem saiu por afastamento" do `lerAplicacao` não entra.
  - Só lê: nada se corrige por esta janela. Corrigir continua sendo pelo "Registrar".
- **(207)** A rota da foto passa a aceitar também quem tem `podeNoAssunto('instrucao', unidade da foto)`. Assim, quem olha o Painel da unidade de cima abre a foto de uma subunidade.
- **(207) No site:** no `PainelDaSemana`, o dia "Registrado" vira um botão com o rótulo "Ver o registro de <dia>".
  - O botão abre um `Dialog` com o título "<Instrução>: <dia da semana, dd/mm>".
  - Há um bloco por registro, com a sigla quando há mais de um. Em cada bloco:
    - horário e quem ministrou;
    - adjunto;
    - "Presentes (n)" e "Não participaram (n)", com o motivo;
    - observação;
    - fotos em miniatura. Reaproveite `apps/web/src/componentes/instrucoes/Fotos.tsx` no modo só de leitura e não mostre o botão de apagar nesta janela.
  - A foto com o conteúdo apagado mostra "Foto apagada em dd/mm".
  - O dia "sem registro" e o "A vir" continuam como texto, sem botão.

## Restrições globais

- A leitura nova entra nas varreduras `isolamento-entre-unidades` e `so-consulta`, em `registros-alheios.ts` e na lista de leituras. É um GET, então não precisa de `SO_LE_OU_CONTA`.
- Nada preso ao tipo da unidade.
- Os testes usam nomes fictícios e não tocam o banco real.
- Uma linha em `docs/decisoes.md` (3 colunas, conferir se o arquivo foi dividido por data): "18/12, itens 206/207: o auxiliar administrativo zera as fotos do mês; o Painel abre o registro do dia".

## O que a revisão deve olhar

- **O auxiliar de uma subunidade:** ao zerar, apaga só as fotos da subunidade dele e das de baixo, nunca as da unidade de cima. Teste com o auxiliar da 1ª SB e uma foto do 2º GB.
- **Quem só consulta a unidade:** não vê o botão e recebe 403 no POST.
- **Dia com dois registros (duas subunidades):** a janela mostra os dois, cada um com a sua sigla.
- **Registro cujas fotos foram todas zeradas:** a janela abre e mostra "Foto apagada".
- **Militar que saiu da unidade depois do dia:** continua na presença gravada, porque a janela não recalcula nada.

---

### Tarefa 1: a permissão do zeramento (API)

**Arquivos:**
- Alterar: `apps/api/src/instrucoes/fotos.ts`, `apps/api/src/instrucoes/rotas.ts` (linhas 290-302 e 269-278).
- Teste: o arquivo de teste das fotos da instrução em `apps/api/test/` (procure `apagar-mes`).

**Interfaces:**
- Produz: `podeZerarFotos(c: Consulta, usuarioId: string, unidadeId: string): Promise<boolean>`.

- [ ] Escreva os testes:
  - `o auxiliar administrativo da unidade lista e apaga as fotos do mês` (200, e as fotos apagadas);
  - `o auxiliar da 1ª SB não apaga as fotos do 2º GB` (403);
  - `quem só consulta não apaga` (403);
  - `a SICT continua apagando` (200);
  - `quem cuida da Instrução da unidade de cima vê a foto de uma subunidade` (GET da foto, 200).
- [ ] Rode os testes e veja que falham.
- [ ] Implemente `podeZerarFotos`, troque o `ehSictDe` das duas rotas do zeramento por ela e use a frase nova. Na rota GET da foto, acrescente `podeNoAssunto(dep.banco, usuarioId, 'instrucao', { unidadeId }, hojeRecife())`.
- [ ] Rode os testes e veja que passam.
- [ ] Faça o commit: `6.270: o auxiliar administrativo zera as fotos do mês`.

### Tarefa 2: o Cronograma para o auxiliar (site)

**Arquivos:**
- Alterar: `apps/web/src/lib/modulos.ts:169`, `apps/web/src/routes/_app/instrucoes_.cronograma.tsx`.
- Teste: `apps/web/src/__testes__/instrucoes.test.tsx`.

- [ ] Escreva os testes:
  - `o auxiliar administrativo vê "Fotos guardadas" no Cronograma, sem "Nova instrução"`;
  - `o item Cronograma aparece no menu para o auxiliar`;
  - `quem só consulta não vê o item`;
  - `o gestor vê o Cronograma como antes`.
- [ ] Implemente. Use os auxiliares que já existem em `modulos.ts` (`temPapel`, `foraDaConsulta`) e `temAssunto`.
- [ ] Rode `pnpm --filter web test instrucoes` e veja que passa.
- [ ] Faça o commit.

### Tarefa 3: a leitura dos registros do dia (contrato e API)

**Arquivos:**
- Alterar: `pacotes/contratos/src/instrucoes.ts`. Crie os tipos `RegistroDoDiaNoPainel` e `RegistrosDoDia`.
- Alterar: `apps/api/src/instrucoes/painel.ts`. Crie `registrosDoDia(c, unidadeId, instrucaoId, data): Promise<RegistrosDoDia>`.
- Alterar: `apps/api/src/instrucoes/rotas.ts`, com a rota nova ao lado do painel.
- Alterar: `apps/api/test/registros-alheios.ts`, com a rota nas varreduras.
- Teste: o arquivo de teste do painel em `apps/api/test/`.

- [ ] Escreva os testes:
  - `devolve o registro do dia com presentes, ausentes e fotos`;
  - `junta os registros das subunidades, em ordem de sigla`;
  - `dia sem registro devolve lista vazia`;
  - `data inválida é 400`;
  - `quem não cuida da Instrução é 403`.
- [ ] Implemente `registrosDoDia`. A aplicação deve ser da instrução e da data, numa unidade com `caminho` dentro da pedida. Leia as fotos com `fotosDaAplicacao`.
- [ ] Rode os testes, incluindo `isolamento-entre-unidades` e `so-consulta`, e veja que passam.
- [ ] Faça o commit.

### Tarefa 4: o dia "Registrado" abre o registro (site)

**Arquivos:**
- Alterar: `apps/web/src/api/instrucoes.ts`. Crie `consultaRegistrosDoDia(unidadeId, instrucaoId, data)`.
- Criar: `apps/web/src/componentes/instrucoes/RegistroDoDia.tsx` (a janela).
- Alterar: `PainelDaSemana.tsx` e `Fotos.tsx`, que ganha o modo só de leitura, se ainda não tiver.
- Teste: `apps/web/src/__testes__/instrucoes.test.tsx`.

- [ ] Escreva os testes:
  - `tocar no dia Registrado abre o registro com presença e fotos`;
  - `o dia sem registro não é botão`;
  - `a foto apagada aparece como "Foto apagada em dd/mm"`;
  - `a janela não tem botão de apagar foto`.
- [ ] Implemente. O botão do dia tem pelo menos 44 px no celular e mantém a cor `bg-passa`.
- [ ] Rode `pnpm test && pnpm typecheck && pnpm build:vercel`.
- [ ] Faça o commit. Na documentação:
  - em `docs/telas/`, a ficha da tela das Instruções;
  - a decisão em `docs/decisoes.md`.
