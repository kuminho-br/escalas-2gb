# 6.306.1: a importação liga o nome ao item herdado — plano

> **Para quem executa:** use superpowers:executing-plans (ou subagent-driven-development). Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** na importação de serviços, escalas e guarnições, quando a planilha traz o nome de um item que a unidade **herda de cima**, a linha liga a esse item herdado em vez de virar problema. Nada é criado. A linha conta como "igual" e a escala da planilha pode pedir o serviço herdado.

**Por quê:** desde a 6.306 (#849), o nome repetido na linha da árvore é recusado. A planilha padrão traz Pronto, Saldo e JES, que as seções herdam do CBMPE. Por isso, hoje, toda importação de serviços e escalas numa seção que herda vira problema, e a escala que pede esses serviços cai junto. Decisão do usuário, 25/12/2026: "ligar ao herdado".

**Base:** a `main` depois do #849. **Sem migração.**

## Regras (fixas)

1. **O que é "herdado":** é o item que a unidade da importação enxerga de cima, pela mesma regra das listas. Ele vem de `encobrir(await candidatos(tx, <tipo>, unidadeId))`, com `herdadoDe !== null`. A comparação do nome é a do importador, `normalizar`, a mesma usada hoje para achar o item da própria unidade.
   - Se a unidade tem uma **adaptação** do herdado, quem ela enxerga é a adaptação, que é dela, com outro nome. Nesse caso o nome da origem não está à vista e cai na recusa da 6.306. É o comportamento esperado: a seção usa o nome da adaptação.
2. **Item próprio vem primeiro.** Um nome que a própria unidade já tem continua como hoje (igual ou alterado). Herdado só entra quando a unidade não tem o item.
3. **Herdado nunca é gravado.** A planilha não muda o tipo, os turnos, o rótulo, a origem, a composição nem as versões de um item de cima.
   - Se a planilha bate com o herdado: a linha conta em `iguais`.
   - Se difere em algo que o importador compararia num item próprio: conta em `iguais` também, e entra um aviso. O texto exato:
     - serviço: `Serviço <nome>: é herdado de <sigla da dona>; os turnos e o tipo da planilha não mudam o cadastro de lá.`
     - escala: `Escala <nome>: é herdada de <sigla da dona>; os dados e os serviços da planilha não mudam o cadastro de lá.`
     - guarnição: `Guarnição <nome>: é herdada de <sigla da dona>; a composição da planilha não muda o cadastro de lá.`
   - Na dúvida sobre "difere", basta avisar sempre que a planilha trouxer dados para um herdado. Não precisa de diff fino.
4. **A escala da planilha pode pedir o serviço herdado.** O id do herdado entra nos serviços da escala, como a rota já aceita (`naArvore`, `escalas.ts:405`).
5. **O nome que bate com um item de BAIXO** (de uma unidade abaixo, que a unidade não enxerga) continua recusado como na 6.306, com o mesmo texto e a mesma solução.
6. As funções da aba de guarnições já usam as visíveis (`funcoesVisiveis`) e não mudam.

## Arquivos

- `apps/api/src/importacao/servicos-escalas.ts`:
  - carregar os herdados visíveis de serviço e de escala, uma consulta cada, por `candidatos`;
  - montar `herdadoPorChave` (chave `normalizar(nome)`, com id, nome e `herdadoDe`);
  - no laço dos serviços, antes da recusa da 6.306: se `!ex` e existe herdado, conta como igual e avisa, sem entrar no plano;
  - pôr o herdado em `nomeDoServico` e na resolução de id que `executar` usa para gravar os serviços da escala, para a escala nova ou alterada achar o id;
  - escala com nome herdado: mesma regra 3. Ela não entra no plano, e as versões dessa escala (a parte das linhas 540 a 560) também ficam de fora.
- `apps/api/src/importacao/guarnicoes.ts`: guarnição com nome herdado conta em `iguais`, com aviso, e fica fora do plano.
- `nomesNaLinha` continua a mesma. Chame-a só para os nomes que não são da unidade **nem herdados**.
- Testes: `apps/api/test/importacao-liga-ao-herdado.test.ts` (novo), no banco de teste com a regra da linha **ligada** (`ligarNomeUnicoNaLinha` de `test/banco-teste.ts`).
- Docs:
  - `docs/negocio/regras/servicos-e-guarnicoes.md` (RN-111, ao lado da frase da importação que a 6.306 escreveu): uma frase com as regras 1 a 5;
  - linha na `docs/decisoes.md` (25/12, decisão do usuário, "Onde está" = esta RN);
  - LEIAME dos planos.

## Tarefas

### Tarefa 1: serviços e escalas herdados

- [ ] Teste `ligaServicoHerdado`:
  - fixture: CBMPE > 2º GB > 1ª SB. O CBMPE tem o serviço "Pronto" com turnos A e B. A planilha importada na 1ª SB traz "Pronto" na aba TURNOS e a escala "Ordinário" pedindo "Pronto".
  - prévia: `problemas` vazio, "Pronto" não está em `novos`, `iguais >= 1` e "Escala Ordinário" em `novos`;
  - confirmar: nenhum serviço novo na 1ª SB (`select count(*) from servico where unidade_id = <1ª SB> and lower(nome) = 'pronto'` = 0), e `escala_servico` da escala nova aponta para o id do Pronto do CBMPE.
- [ ] Teste `avisaHerdadoComTurnosDiferentes`: a planilha traz "Pronto" com horário diferente. O aviso tem o texto exato da regra 3. O turno do CBMPE não muda.
- [ ] Teste `escalaHerdada`: o 2º GB tem a escala "Ordinário". A planilha da 1ª SB traz "Ordinário". Ela entra em `iguais` com o aviso exato, e nada é gravado na 1ª SB.
- [ ] Teste `nomeDeBaixoContinuaRecusado`: a 1ª SB tem o serviço "Rotina AD". A planilha importada no 2º GB traz "Rotina AD". Continua o problema da 6.306, com o texto exato.
- [ ] Teste `proprioVemPrimeiro`: a 1ª SB e o CBMPE têm "Saldo", o da 1ª SB vindo de antes da 0130 (semear direto no banco). A planilha "Saldo" bate com o da 1ª SB, sem o aviso de herdado.
- [ ] Rodar e ver falhar; implementar; rodar e ver passar. Rodar também os testes de importação de serviços e escalas já existentes (`importacao-servicos*`, `nome-unico-na-linha.test.ts`).
- [ ] Commit.

### Tarefa 2: guarnições herdadas

- [ ] Teste `ligaGuarnicaoHerdada`: o 2º GB tem a guarnição "ABT 1". A planilha de guarnições da 1ª SB traz "ABT 1" com a mesma composição. Entra em `iguais`, sem problema, e nada é gravado na 1ª SB.
- [ ] Teste `guarnicaoHerdadaComposicaoDiferente`: o aviso exato da regra 3. Nenhuma versão nova é gravada.
- [ ] Rodar, implementar, ver passar. Rodar também os testes de importação de guarnições existentes.
- [ ] Commit.

### Tarefa 3: docs e verificação

- [ ] RN, `decisoes.md` e LEIAME, como na lista de arquivos.
- [ ] `pnpm typecheck` e `pnpm build:vercel` com exit 0. Testes por arquivo dos assuntos tocados.
- [ ] Revisão Opus medium (só leitura). Commit e push. Resumo à PLANEJAMENTO.

## Foco da revisão

1. Herdado **travado** por cima, com o próprio guardado: `encobrir` já decide quem está à vista. Usar o resultado dele, sem regra nova.
2. Herdado **inativo**: `encobrir` só põe o herdado à vista se ele estiver apto. Herdado inativo não é ligado e cai na recusa da 6.306, com o texto de sempre. Teste `herdadoInativoNaoLiga`.
3. Planilha com o mesmo nome duas vezes (TURNOS em várias linhas): o aviso sai uma vez só por serviço.
4. Tráfego: uma consulta por cadastro, não uma por linha. O teste de contagem de consultas da importação continua passando.
5. A confirmação depois da prévia (`executar`) não pode tentar inserir o herdado. Se tentar, o banco recusa com P0001 e a importação inteira volta com 409.
