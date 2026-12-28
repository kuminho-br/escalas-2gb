# 6.313.1: o papel de cada serviço na escala dos oficiais e o JES Oficiais — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** na escala dos oficiais, o cadastro passa a dizer o que cada serviço faz: "Serviço do saldo" (exatamente um) ou "Serviço lançado antes" (um ou mais). O nome e a ordem deixam de decidir. A cota de JES dos oficiais passa a ser a do serviço próprio "JES Oficiais", e a cota do JES das praças não é tocada.

**Spec:** [docs/superpowers/specs/2026-12-27-escala-dos-oficiais-papel-e-cotas-design.md](../specs/2026-12-27-escala-dos-oficiais-papel-e-cotas-design.md), seções 2.1, 2.2, 2.3 e 3, aprovada pelo usuário em 27/12/2026 (acoplamento A24), com as respostas do item 192 da VALIDAÇÃO (commit 361ccdf da spec). A 6.313.2 faz os oficiais externos e a regra única de oficial e praça (seções 2.4 e 2.5).

**Base:** a `main` depois do #881 (6.310) e da 6.312, se ela já estiver mesclada. Os arquivos não se cruzam com os dela. **Migração 0134**, aplicada DEPOIS do deploy, e um **script de dados**, rodado só com a autorização do usuário (regra 6).

## Regras (fixas)

1. **A coluna `escala_servico.papel`** (migração 0134): texto, nulo, com `check (papel in ('saldo', 'lancado_antes'))`. Só a escala com `distribuicao = 'rodada_de_cotas'` usa a coluna; nas outras, ela fica nula.
   - A 0134 preenche as escalas de rodada que já existem com a regra que o código decide hoje:
     - o serviço de nome "JES" (sem caixa nem acento) é `lancado_antes`;
     - o primeiro dos outros, na ordem, é `saldo`;
     - os demais são `lancado_antes`.
   - Depois disso, nada lê o nome nem a ordem.
2. **`servicosDaRodada`** (`apps/api/src/oficiais/leitura.ts`) passa a devolver `{ saldo: Servico | null; lancadosAntes: Servico[] }`, pela coluna `papel`, na ordem da escala.
   - Sai o "primeiro do tipo PJES" que a 6.307.1 pôs.
   - Os chamadores são `lerEscala`, `lugaresDeSaldo` (`oficiais/cotas.ts`) e o que mais o `grep` achar.
3. **A conta do mês (RN-127)** não muda de forma. Os lugares são os do serviço do saldo, sempre 1 oficial por turno, todos os dias. Deles saem os lançamentos de **todos** os serviços lançados antes (`lugaresDeSaldo`): todo serviço que não é o do saldo vem por cota, ocupa um lugar do turno e reduz o rateio.
   - **O saldo acumulado** de cada oficial passa de mês a mês e só é mostrado (`saldoAnterior`). O rateio do mês não muda por causa dele: quem compensa é o escalante, ao escalar. Se o código de hoje usar o saldo acumulado no rateio (`calcularCotas`), pare e me avise.
4. **A cota dos lançados antes:** `jesDoMes` passa a ser `cotasLancadasAntes(c, unidadeId, servicos, mes)`, com uma conta por serviço lançado antes (cota, usados e usadaPeloSeguinte), pela chave da cota como hoje.
   - No contrato `EscalaDosOficiais`, o campo `jes` vira `lancadosAntes: { servico; cota; usados; usadaPeloSeguinte }[]`.
   - A tela da escala dos oficiais mostra cada um onde hoje mostra o JES (o nome vem do cadastro).
   - Se isso passar de ~40 linhas na tela, mostre só o primeiro, liste o caso no resumo e pare. A refatoração da tela é outra entrega.
5. **O cadastro da escala** (`cadastros/escalas.ts` e a ficha da escala no site): numa escala de rodada de cotas, cada serviço da lista ganha a escolha "Papel na rodada": *Serviço do saldo* ou *Serviço lançado antes*. Quem escolhe o serviço do saldo é o usuário; o código não fixa (decisão do usuário, item 192). A spec põe a escolha na tela da escala dos oficiais: até a refatoração dela, a escolha fica na ficha da escala, e a refatoração a leva para lá. Ao gravar, a API recusa com 400 e textos exatos:
   - um serviço sem papel: `Na escala dos oficiais, escolha o papel de cada serviço: o do saldo ou lançado antes.`
   - mais de um do saldo: `Na escala dos oficiais, só um serviço é o do saldo.`
   - A falta do serviço do saldo continua só ao abrir o mês, com `MSG_SEM_SALDO`, como hoje. Uma escala nova pode ser gravada sem ele.
   - Nas outras distribuições, a escolha não aparece e a API ignora o campo.
   - A importação da planilha de escalas não ganha coluna: a linha que põe um serviço numa escala de rodada de cotas é recusada com `Na escala dos oficiais, o papel dos serviços se escolhe na tela.`
6. **O JES Oficiais e a mudança dos dados** (spec, seção 3) ficam num **script**, não na migração, porque mexem em dados reais e pedem prévia: `apps/api/scripts/oficiais-jes-proprio.ts`. Por padrão ele só mostra a prévia; com `--aplicar`, grava numa transação só. Para cada escala de rodada de cotas cujo serviço lançado antes é um serviço que também está numa escala que não é de rodada (o JES compartilhado com as praças):
   - cria na unidade da escala o serviço "JES Oficiais". É uma **cópia, não uma adaptação**, porque a adaptação esconderia o JES das praças da mesma unidade: mesmo tipo, turnos, cor, quem tira, "considera o voluntariado" e o resto do cadastro;
   - troca na `escala_servico` da escala de rodada o JES pelo JES Oficiais, com o mesmo papel e a mesma ordem;
   - **as cotas:** a cota da unidade da escala no JES, dos meses de `--desde` (padrão `2026-12`) em diante, passa para o JES Oficiais com a mesma quantidade (decisão do usuário: 6 em dezembro e 12 em janeiro, exatamente como estão);
   - **as alocações:** as da escala de rodada no JES, de `--desde` em diante, passam para o JES Oficiais, com o turno da mesma letra;
   - **o Saldo comum** (decisão do usuário: o serviço do saldo dos oficiais é o Saldo do Adm, sem um "Saldo oficiais"): se o serviço do saldo da escala não for o serviço do papel Operacional da unidade dela (`ehDoPapelSql('operacional', …)`), por exemplo uma cópia que as fusões da 6.301 deixaram, o script troca pelo comum em `escala_servico`. Ele leva junto as alocações dos meses abertos (rascunho e prévia) com o turno da mesma letra. Os meses publicados ou remessados não mudam. Se o comum já estiver ligado, a prévia diz "o Saldo já é o comum";
   - não toca nos meses antes de `--desde`, na cota do JES das outras unidades nem nas alocações das outras escalas.

   A prévia lista, por escala:
   - a unidade e a escala;
   - o serviço que vira JES Oficiais;
   - as cotas que mudam (mês e quantidade);
   - o serviço do saldo de hoje e se ele é o comum;
   - quantas alocações mudam, por mês;
   - **os militares das escalas de rodada que estão num quadro que não é QOC, QOA nem QBMG** (spec 2.5; serve à 6.313.2).

   O script recusa e não grava se:
   - o nome "JES Oficiais" já existir na linha da árvore (6.306);
   - um turno não tiver a mesma letra no serviço novo;
   - uma conferência do fim falhar (as contagens antes e depois).

   Ele roda no espelho primeiro. No banco real, só com o "pode gravar" do usuário e uma cópia de segurança da BACK-END. Ele é de uso único, como o das fusões.
7. **O que fica:** a trava provisória da 6.307.3, em que o serviço numa escala dos oficiais não se desativa nem muda de tipo, continua. Ela agora protege o serviço do saldo e os lançados antes pela coluna, e não pelo nome.
8. **Docs:**
   - RN-125, com o papel de cada serviço;
   - RN-127, que fala em "os serviços lançados antes" e não "o JES", com 1 oficial por turno e o saldo acumulado só mostrado;
   - RN-71 sai do catálogo (decisão do usuário: o oficial do Adm emprestado ao Pronto não existe na prática), e a pendência G7 do glossário perde a menção a ela;
   - glossário: "Serviço do saldo" e "Serviço lançado antes";
   - o artefato de acoplamento fica com a DOMÍNIO, e eu aviso;
   - DER regenerado.

## Arquivos

- Criar: `apps/api/banco/migracoes/0134_papel_na_escala_dos_oficiais.sql` e `apps/api/scripts/oficiais-jes-proprio.ts`.
- Alterar:
  - `apps/api/src/oficiais/{leitura,cotas,publicacao,rotas}.ts`, `apps/api/src/cadastros/escalas.ts` e `apps/api/src/importacao/servicos-escalas.ts`;
  - `pacotes/contratos` (`EscalaDosOficiais`, o contrato da escala com `papel`);
  - a tela da escala dos oficiais e a ficha da escala no site;
  - `apps/api/src/cadastros/protecao-do-servico.ts` (regra 7), se ele achar o serviço por algo que não seja `escala_servico`.
- Testes:
  - `apps/api/test/papel-na-escala-dos-oficiais.test.ts` (novo):
    - `doisPjesNaoConfundem`: uma escala com CPRH (lançado antes) e JES (lançado antes) e um Saldo: os lugares descontam os dois, e o saldo é o marcado;
    - `nomeNaoDecide`: renomear o JES para "Jornada Extra" não muda nada;
    - `ordemNaoDecide`: pôr o Saldo em primeiro na ordem não muda nada;
    - `semPapelRecusa` e `doisSaldosRecusa`, com os textos exatos;
    - `outraDistribuicaoIgnoraPapel`;
    - `importacaoRecusaNaRodada`, com o texto exato;
    - `cotaDosLancadosAntes`: cada lançado antes traz a cota e os usados dele;
    - `saldoAcumuladoNaoMudaORateio`: com um saldo anterior de +3 para um oficial, as cotas do mês são as mesmas que com 0.
  - `apps/api/test/migracao-0134.test.ts`: a escala de rodada antiga sai com o JES como lançado antes e o outro como saldo; nas outras escalas a coluna fica nula; a 0134 roda duas vezes sem erro.
  - `apps/api/test/script-oficiais-jes-proprio.test.ts`:
    - `previaNaoGrava`;
    - `aplicarMoveCotaEAlocacoes`: dezembro com 6 e janeiro com 12 passam ao JES Oficiais; a cota do JES das praças e as alocações das outras escalas ficam iguais;
    - `antesDeDesdeNaoMuda`;
    - `nomeJaExisteRecusa`;
    - `listaQuadrosFora`;
    - `saldoCopiaViraComum`: uma escala com uma cópia do Saldo tem os meses abertos levados ao Saldo comum, e os publicados ficam;
    - `saldoJaComum`: a prévia diz "o Saldo já é o comum" e não mexe.
  - Os testes de `oficiais*` que liam `jes` passam a ler `lancadosAntes`.

## Tarefas

### Tarefa 1: a coluna e a leitura pelo papel (regras 1 a 4 e 7)
- [ ] **Passo 1:** os testes de `papel-na-escala-dos-oficiais` (os da leitura e da conta) e `migracao-0134`, vistos falhar.
- [ ] **Passo 2:** a migração, `servicosDaRodada`, `lugaresDeSaldo`, `cotasLancadasAntes`, o contrato e a tela.
- [ ] **Passo 3:** passam `oficiais*`, `servico-pelo-papel` e `rodizio-pelo-papel`.
- [ ] **Passo 4: commit** `6.313.1: a escala dos oficiais lê o papel de cada serviço (migração 0134)`.

### Tarefa 2: o cadastro e a importação (regra 5)
- [ ] **Passo 1:** os testes de gravação e de importação, vistos falhar.
- [ ] **Passo 2:** a API, a ficha da escala e a importação.
- [ ] **Passo 3:** passam `escalas*` e `importacao-servicos-escalas`, mais os testes da ficha da escala no site.
- [ ] **Passo 4: commit** `6.313.1: o cadastro da escala dos oficiais escolhe o papel de cada serviço`.

### Tarefa 3: o script do JES Oficiais (regra 6) e os documentos (regra 8)
- [ ] **Passo 1:** os testes do script, vistos falhar.
- [ ] **Passo 2:** o script, os documentos e o DER.
- [ ] **Passo 3:** `pnpm test && pnpm typecheck && pnpm build:vercel` (por arquivo, se a suíte travar).
- [ ] **Passo 4: commit** `6.313.1: o script do JES Oficiais (prévia e gravação)`.

## Foco da revisão

- Um mês já publicado de dezembro: depois do script, a conta da rodada e o memorial continuam iguais, porque são as mesmas alocações em outro serviço com a mesma cota.
- A Grade e o PDF mostram "JES Oficiais" para os lançamentos dos oficiais e "JES" para os das praças.
- O "Desfazer" e o "Zerar" da escala dos oficiais tratam o JES Oficiais como tratavam o JES.
- Entre o deploy e a 0134, a coluna não existe: o código novo não pode quebrar a escala dos oficiais nesse intervalo. Se for preciso, a 0134 vai antes do deploy, e só com o OK do usuário. Diga isso no resumo.
