# 6.108: o descanso depois do PJES (RN-24 refeita)

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** depois de um PJES, o militar só entra no Pronto, no Saldo ou em outro serviço ordinário depois de 12h de descanso. Outro PJES pode vir colado, formando um bloco de no máximo 24h, ou então só depois de 12h. A Diária e o Expediente podem vir logo em seguida. Fora disso, o sistema trava. O parâmetro "Permitir PJES antes do Pronto ou do Saldo?" sai: a regra é fixa.

**Origem:** item 89 do pool da VALIDAÇÃO (grupo N). O raio-x é da PLANEJAMENTO, de 3/12, e a regra foi decidida pelo usuário em 10/12. Sem mockup.

**Branch:** `fase6-108-descanso-depois-do-pjes`. **Sem migração:** o parâmetro deixa de ser oferecido e lido, como o `PERMUTA_PRECISA_ACEITE` (6.140.1). A definição dele fica, para os valores já gravados.

## Decisões do usuário (10/12)

1. A regra vale para **todo serviço do tipo PJES** (JES, CPRH, Defensoria…), pelo tipo e não pelo nome, como na RN-24 de hoje.
2. **Depois de um PJES:**
   - **outro PJES colado** (começa na hora em que o primeiro termina) é permitido, desde que o bloco de PJES colados some **no máximo 24h**;
   - **uma Diária ou o Expediente** podem vir colados ou a qualquer hora;
   - **o Pronto, o Saldo e os outros ordinários** (menos o Expediente) só começam **12h ou mais** depois do fim do PJES, e colado também não pode;
   - **outro PJES não colado** só começa 12h ou mais depois do fim do primeiro.
3. **Trava:** recusa ao escalar, como a emenda de hoje, e o dado já gravado que fere a regra fica em vermelho na Grade, sem apagar nada.
4. **O parâmetro sai:** a regra é fixa, em toda unidade. Com isso, a decisão de 09/12 (o parâmetro do serviço lançado primeiro) deixa de valer.

Exemplos confirmados pelo usuário, que viram os testes da Task 1:
- JES 08h–20h e, colado, JES 20h–08h: **permitido** (bloco de 24h).
- JES 08h–20h e, colado, CPRH 20h–08h: **permitido**.
- JES 08h–20h e, colada, Diária 20h–00h: **permitida**.
- JES 08h–20h e Pronto às 02h do dia seguinte (6h de descanso): **recusado**.

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. O inverso continua livre.** O ordinário antes do PJES não muda: a regra só olha o que vem **depois** do PJES.
- **B. Os números ficam no domínio**, como constantes com nome: `DESCANSO_DEPOIS_DO_PJES_MIN = 720` e `BLOCO_MAXIMO_DE_PJES_MIN = 1440`. São os da Portaria 314: 12h de descanso depois da jornada extraordinária (RN-58) e no máximo 24h seguidas (RN-57). Se um dia variarem por unidade, viram parâmetro.
- **C. Os tipos de choque:**
  - o sistema novo passa a dar `descanso` (menos de 12h depois do PJES, inclusive colado no ordinário) e `bloco` (PJES colados passando de 24h);
  - o tipo `emenda` fica só na regra do protótipo (`op.emenda` ausente: JES → PRONTO pelo nome), que tem casos gravados e não muda.
- **D. As frases:**
  - motivo do descanso: `'Menos de 12h de descanso depois do PJES'`;
  - motivo do bloco: `'PJES seguidos passam de 24h'`;
  - na frase corrida de "fora da lista" (`apps/web/src/lib/escala.ts`): "com menos de 12h de descanso depois do PJES" e "com mais de 24h de PJES seguidas".

## Review Focus

1. **Bloco com três pedaços:** JES 08h–20h, JES 20h–08h e JES 08h–20h colados. O terceiro é recusado (36h), mesmo que cada par sozinho tenha 24h. O bloco se conta desde o primeiro PJES colado, e não só pelo par.
2. **Militar em duas unidades:** o PJES numa unidade e o Pronto na outra. O choque já olha todas as unidades (RN-23); a regra nova também tem de olhar, inclusive os serviços que entram com a sigla (`somar`, `nomeNoMotor`).
3. **Escala dos oficiais:** o mesmo choque vale lá. Os testes `oficiais-choque` e `oficiais-dias-vermelhos` usam o parâmetro e têm de passar pela regra nova.
4. **Virada do mês:** PJES em 31/12, das 20h às 08h, e Pronto em 1/1 às 08h. Recusado, e o vermelho aparece nos dois meses (`op.mes` relata o choque se uma das duas for do mês).
5. **Lote e pré-escala:** o lote da Grade e a pré-escala passam pela mesma elegibilidade. Quem tirou PJES na véspera até 20h não entra no Pronto às 08h? Entra, porque são 12h. Testar o limite: às 08h vale, às 07h não.

---

### Task 1: a regra no domínio

**Arquivos:**
- Modificar: `pacotes/dominio/src/choques.ts`.
- Criar: `pacotes/dominio/test/descanso-do-pjes.test.ts`.

**Interfaces:**
- `detectarChoques(..., op)` troca a opção `emenda?: { de; para } | null` por `descansoDoPjes?: { pjes: string[]; ordinarios: string[] } | null` (os nomes dos serviços; `ordinarios` sem o Expediente).
  - Com `descansoDoPjes` dado, vale a regra nova.
  - Com `null`, nenhuma.
  - Sem a opção, a regra do protótipo (JES → PRONTO pelo nome, tipo `emenda`), sem mudança.
- `Choque['tipo']` ganha `'descanso' | 'bloco'`. `minutos` é o descanso que houve (no `descanso`) ou o tamanho do bloco (no `bloco`).
- Exportar `DESCANSO_DEPOIS_DO_PJES_MIN` e `BLOCO_MAXIMO_DE_PJES_MIN`.

- [ ] **Step 1: os testes falhando.** Os horários vêm de `montarHorarios`, como nos testes de choque que já existem. Cada caso, com o tipo esperado:
  - JES 08–20 e Pronto 20–08 colado: um `descanso`, com `minutos` 0;
  - JES 08–20 e Pronto no dia seguinte às 02h: um `descanso`, com `minutos` 360;
  - JES 08–20 e Pronto no dia seguinte às 08h: nenhum choque;
  - JES 08–20 e JES 20–08 colado: nenhum;
  - JES 08–20 e CPRH 20–08 colado: nenhum;
  - JES 08–20, JES 20–08 e JES 08–20 colados: um `bloco` (`minutos` 2160) entre o 2º e o 3º;
  - JES 08–20 e JES no dia seguinte às 02h: um `descanso`;
  - JES 08–20 e Diária 20–00 colada: nenhum;
  - JES 20–08 e o Expediente implícito das 08h: nenhum;
  - Pronto 08–08 e JES colado depois: nenhum (decisão A);
  - sem `descansoDoPjes`: o JES → PRONTO do protótipo continua dando `emenda` (os testes que já existem passam sem mudar).
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3: implementar no laço que hoje acha a emenda.**
  - O alcance do `j` passa a ser `l[j].ini < l[i].fim + DESCANSO_DEPOIS_DO_PJES_MIN`.
  - Com `x` PJES:
    - se `y` é ordinário e `y.ini - x.fim` está em `[0, 720)`, é `descanso`;
    - se `y` é PJES e `y.ini - x.fim` está em `(0, 720)`, também é `descanso`;
    - se `y` é PJES colado, soma-se o bloco desde o primeiro PJES colado antes de `x`; passando de 1440, é `bloco`.
  - A sobreposição continua como está. O filtro `op.mes` vale igual.
- [ ] **Step 4:** rodar e ver passar; depois `pnpm --filter dominio test` inteiro, porque os casos gravados não podem mudar.
- [ ] **Step 5:** commit `6.108: o descanso depois do PJES no motor de choques`.

### Task 2: a API sem o parâmetro

**Arquivos:**
- `apps/api/src/escala/horarios.ts`:
  - `HorariosDeChoque.emenda` passa a `descansoDoPjes: { pjes: string[]; ordinarios: string[] }`, montado pelo tipo como hoje, também em `somar`;
  - saem `emendaPermitida`, `lerEmendas`, `emendaJaLida`, `emendasLiberadas`, `ParDeEmenda` e `RefDaAlocacao`, se nada mais os usar.
- `apps/api/src/escala/elegibilidade.ts`:
  - `choqueDoTurno` perde o `emendaPermitida`; o sufixo `NOVA` vale para as duas listas;
  - o motivo: com só `descanso` ou `bloco` (sem sobreposição e sem expediente), as frases da decisão D; com sobreposição junto, continua "Choque de horário";
  - `Conflito.emenda` passa a `descanso`;
  - `emendas` sai do mês carregado.
- `apps/api/src/escala/choque-do-lancamento.ts`, `apps/api/src/grade/grade.ts` e `apps/api/src/grade/dia.ts`: sem a leitura do parâmetro. Todo `descanso` e todo `bloco` contam como choque, e ficam em vermelho na Grade e no painel do dia.
- `apps/api/src/cadastros/configuracoes.ts`: `PERMITIR_PJES_ANTES_DO_PRONTO` sai de `CHAVES_SISTEMA`. No comentário de cima, ele entra na lista dos que saíram (6.108: a regra é fixa).
- `pacotes/dominio/src/parametros-sistema-novo.ts`: a definição fica, com o comentário "6.108: não é mais oferecido nem lido; fica a definição para os valores já gravados".
- `pacotes/contratos/src/escala-do-mes.ts`:
  - `MSG_EMENDA_PROIBIDA` sai;
  - entram `MSG_DESCANSO_DO_PJES` e `MSG_BLOCO_DE_PJES`, com os textos da decisão D;
  - no choque `tipo: 'alocacao'`, `emenda?: boolean` passa a `descanso?: boolean`.
- Testes:
  - `apps/api/test/emenda-pjes.test.ts` vira `descanso-do-pjes.test.ts`, com os casos de baixo;
  - `emenda-pelo-servico-lancado.test.ts` sai, porque testava o parâmetro pelo serviço lançado, que não existe mais;
  - `oficiais-choque.test.ts` e `oficiais-dias-vermelhos.test.ts` deixam de gravar o parâmetro e passam a esperar a regra nova;
  - `configuracoes.test.ts:74`: a lista sem a chave.

- [ ] **Step 1: os testes da API falhando** (`descanso-do-pjes.test.ts`, militares fictícios com a marca `de_teste`):
  - escalar no Pronto às 02h quem tem JES até as 20h da véspera: recusa com `MSG_DESCANSO_DO_PJES`;
  - o mesmo às 08h: aceita;
  - escalar num JES colado a outro JES (bloco de 24h): aceita; o terceiro colado: recusa com `MSG_BLOCO_DE_PJES`;
  - a lista "Escolher militar" do Pronto põe o militar fora, com o motivo;
  - o dado já gravado que fere a regra (gravado direto no banco do teste) aparece como choque na Grade do mês, nos dois lados;
  - `GET .../parametros` não traz mais `PERMITIR_PJES_ANTES_DO_PRONTO`, e `POST` com essa chave é recusado como chave desconhecida;
  - Review Focus 2: o PJES lançado em outra unidade também conta;
  - Review Focus 4: o PJES em 31/12, das 20h às 08h, e o Pronto em 1/1 às 08h: recusa.
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar. Depois `pnpm --filter api test` inteiro.
- [ ] **Step 3:** commit `6.108: a API aplica o descanso depois do PJES e o parâmetro sai`.

### Task 3: o site e as regras

**Arquivos:**
- `apps/web/src/lib/escala.ts`: as duas frases corridas da decisão D no lugar da de `MSG_EMENDA_PROIBIDA`.
- `apps/web/src/__testes__/frases-de-fora.test.tsx`: as frases novas.
- `docs/negocio/regras/carga-expediente-choques.md`:
  - a RN-24 é reescrita com as decisões 1 a 4 e a A, sem o parâmetro e sem a decisão de 09/12. Na coluna "No sistema novo": "Funciona (6.108)";
  - a RN-26 ganha a nota de que o descanso depois do PJES já vale (RN-24).
- `docs/negocio/regras/normativo-a-validar.md`, RN-58: "No sistema novo" passa a "Em parte: o PJES (RN-24, 6.108)".
- Conferir com `grep -rn "Permitir PJES antes" apps docs` se alguma tela, ajuda ou documento ainda cita o parâmetro, e tirar.

- [ ] **Step 1:** o teste das frases falhando; implementar; ver passar.
- [ ] **Step 2:** os textos das regras.
- [ ] **Step 3:** commit `6.108: as frases do descanso e a RN-24 refeita`.

---

**Para a VALIDAÇÃO (o roteiro sai depois do deploy):**
- os quatro exemplos das decisões do usuário, na Escala do mês e na Grade;
- o vermelho num dado antigo que fere a regra;
- o parâmetro sumido de Configurações › Regras do processo.
