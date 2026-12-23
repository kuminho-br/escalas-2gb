# 6.301 — Herança, etapas 3 e 4: as fusões e os nomes únicos — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um script que cumpre a revisão do usuário de 23/12 (etapa 2).
- Ele junta no CBMPE as cópias dos serviços fixos e os itens de nome repetido (etapa 3).
- Ele renomeia o que fica, com nome próprio (etapa 4).
- Antes de gravar, ele mostra uma prévia. Só grava com `--aplicar`.

**Architecture:** o mesmo padrão da 6.299 (`apps/api/src/heranca/`, `scripts/levantar-heranca.ts`).
- Uma função testável monta o plano das fusões a partir do banco e das decisões. Outra executa esse plano numa transação. Uma terceira escreve o relatório em Markdown.
- Sem `--aplicar`, a transação termina em `rollback`: é a prévia.
- No fim da transação, o script roda o `levantarHeranca` da 6.299. Se ainda houver cópia de fixo ou nome repetido na linha, ele desfaz tudo.

**Tech Stack:** TypeScript, `pg` e Vitest com o banco de teste.

**Spec:** `docs/superpowers/specs/2026-12-22-heranca-especializacao-generalizacao-design.md`. Valem as seções 5.3 (nomes únicos), 5.5 (tomada de posse), 5.8 (fundir no original) e 9 (etapas 2, 3 e 4).

## As decisões do usuário (23/12)

- **Cópias dos fixos:** as 8 cópias se juntam às do CBMPE. Estão na DInter/1, na 1ª SB e na 6ª SB, e todas têm o horário do CBMPE.
- **Nomes repetidos:** tudo se junta e sobe até o CBMPE.
  - O item que sobra fica com o CBMPE como dono (tomada de posse).
  - "Socorrista" e "SOCORRISTA" são o mesmo item.
- **Ficam como próprios:**
  - a guarnição Apoio Aquartelado da 1ª SB, com o nome "Apoio Aquartelado 1ªSB/2ºGB";
  - a adaptação Apoio Aquartelado da 2ª SB;
  - a escala Ordinário da 1ª SB, com o nome "Ordinário 1ªSB/2ºGB" e com o Apoio Aquartelado dela. Foi a resposta "Escala própria".
- **P7, as partes sobem junto:** a escala que sobe ao CBMPE leva junto os serviços e as guarnições dela que são de unidades de baixo. Se o CBMPE já tem um item com o mesmo nome, os dois se juntam.

## Global Constraints

- **Não há migração nesta entrega.** O script só muda dados, e só com `--aplicar`.
- **O banco real espera o usuário.** A entrega termina com o script testado no banco de teste e com a prévia rodada no espelho do Laboratório (`--esquema laboratorio`). Quem roda no banco real é a PLANEJAMENTO. Antes, ela precisa da autorização do usuário e de uma cópia de segurança.
- **As decisões entram por arquivo**, com `--decisoes <arquivo.json>`. O código não cita nenhuma unidade real. O arquivo deste mês, com os itens acima, fica fora do repositório. O formato vai na Task 1.
- **A comparação de nomes** usa o `lower(btrim())` da herança de hoje.
- **O item que sobra** numa fusão é o da unidade mais alta. No empate, fica o mais antigo. Ele mantém os campos dele, e o nome também, inclusive a grafia.
- **A fusão nunca adivinha.**
  - Se mudar o apontamento esbarra numa regra de valor único, ela segue a regra da Task 2 escrita para aquela tabela.
  - Se a tabela não tem regra, a fusão recusa. O relatório diz qual item, qual tabela e qual registro. Com qualquer recusa, `--aplicar` não grava nada.
- **A auditoria** vem dos gatilhos `registrar_auditoria` que já existem. O relatório da prévia também é o registro do que vai mudar.
- Os textos do relatório seguem a linguagem do escalante, sem `adapta_id` nem nomes de tabela. Para os nomes de tabela, use o `TABELA` de `relatorio.ts`.

## Review Focus

1. **Item que não repete na linha, mas colide depois da subida.** Exemplo: "Incêndio" só na 5ª SB, sem repetição, e outro "Incêndio" que sobe ao CBMPE. O CBMPE fica acima de todos, então os dois se juntam (decisão da PLANEJAMENTO, pela regra 5.3). A prévia lista esse caso em separado, com a frase "junta por causa da subida".
2. **Cota repetida.** A seção tem cota no mesmo mês na cópia e no serviço do CBMPE. A fusão recusa e mostra os dois números, sem somar.
   - O levantamento não encontrou nenhum caso assim. Se aparecer, a decisão volta ao usuário.
3. **Turno de letra que o CBMPE não tem, ou com outro horário.** A fusão recusa e não mexe no passado. O levantamento diz que hoje todos batem.
4. **A linha da `servico_do_papel` (0128), se a 6.300 já estiver no ar.** Depois da fusão, a linha da 1ª SB passa a apontar para o mesmo serviço da unidade de cima. Por isso ela é apagada: a 0128 só guarda linha onde o resultado difere do de cima.
   - Sem a tabela, o script segue sem esse passo.
   - O gatilho `servico_registra_papel` não pode criar linha quando a fusão muda o dono de um serviço. Confira, e desligue o gatilho na transação, se for preciso.
5. **O que muda nas telas.** Depois da troca de nome, a 1ª SB passa a ver o Ordinário do CBMPE ao lado do "Ordinário 1ªSB/2ºGB", e as duas guarnições Apoio Aquartelado no cadastro. O usuário aceitou isso.
   - Um teste confere que a escala do mês já lançada da 1ª SB continua na escala dela, pelo id.
   - Outro confere que a lista de guarnições do "Ordinário 1ªSB/2ºGB" não muda.

---

### Task 1: o plano das fusões (`planejarFusoes`)

**Files:**
- Create: `apps/api/src/heranca/fusoes.ts`
- Test: `apps/api/test/fusoes-heranca.test.ts`

**Interfaces:**
- Consumes: `Consulta`, `emLeitura` e `levantarHeranca` de `levantamento.ts` (6.299), e `rotuloDaLotacao` de `cadastros/rotulo-da-lotacao.ts`.
- Produces:
  - `type Decisoes = { mantem: { cadastro: 'servico' | 'escala' | 'guarnicao' | 'funcao'; unidade: string; nome: string; novoNome?: string }[] }`. A `unidade` é o rótulo do relatório da 6.299. Sem `novoNome`, o item fica como está: é o caso da adaptação da 2ª SB.
  - `type Fusao = { cadastro: 'servico' | 'escala' | 'guarnicao' | 'funcao'; de: { id: string; unidade: string; nome: string }; para: { id: string; unidade: string; nome: string }; motivo: 'copia_do_fixo' | 'nome_repetido' | 'subida' | 'parte_da_escala' }`
  - `type Posse = { cadastro: Fusao['cadastro']; id: string; nome: string; de: string; para: string }`. É a tomada de posse pelo CBMPE, a raiz.
  - `type Renomeio = { cadastro: Fusao['cadastro']; id: string; unidade: string; de: string; para: string }`
  - `planejarFusoes(c: Consulta, decisoes: Decisoes): Promise<{ fusoes: Fusao[]; posses: Posse[]; renomeios: Renomeio[]; naoAchados: Decisoes['mantem'] }>`

As regras, nesta ordem:
1. Cada cópia de fixo fora da raiz se junta ao fixo de mesmo nome da raiz (`copia_do_fixo`).
2. Em cada cadastro, juntam-se num item só todos os itens com um nome que se repete na linha de alguma unidade, fora os de `mantem`. O grupo inclui os itens de mesmo nome em qualquer unidade, porque o item que sobra fica na raiz, e a raiz está acima de todos (`nome_repetido`; os que não repetiam na linha vêm como `subida`).
   - O item que sobra é o da Global Constraint.
   - Se ele não é da raiz, gera uma `Posse`.
3. Para cada escala que vai parar na raiz por posse, cada serviço e cada guarnição dos vínculos dela que é de uma unidade abaixo da raiz também sobe. Isso vale para os vínculos que a escala mantém, ou seja, os do item que sobra.
   - Se a raiz tem um item com o mesmo nome, os dois se juntam (`parte_da_escala`).
   - Se não tem, a peça vira `Posse`.
4. Todo item de `mantem` com `novoNome` gera um `Renomeio`.
   - Se ainda sobrar nome repetido na linha, o `Renomeio` usa "Nome + rótulo da lotação", sem espaço dentro do rótulo, como em "Saldo 6ªSB/2ºGB".
   - Item de `mantem` que não se acha no banco vai para `naoAchados`. Com qualquer um nessa lista, `--aplicar` recusa.

- [ ] **Step 1: os testes.** Use uma árvore fictícia: raiz "CBM-T", "GB-T", "SB-1T", "SB-2T" e "SB-3T". Ela tem:
  - o Saldo fixo na raiz, e uma cópia em SB-1T;
  - a guarnição "Resgate" em GB-T e em SB-1T;
  - a função "Socorrista" na raiz e "SOCORRISTA" em SB-2T;
  - a guarnição "Incêndio" só em SB-3T, e outra em GB-T;
  - a escala "PE" em SB-3T e em GB-T, e a de GB-T usa o serviço "Bioma-T", de GB-T;
  - a guarnição "Apoio" na raiz e em SB-1T, com `mantem` e `novoNome` "Apoio SB1T/GBT".

  Os testes conferem:
  - `copiasDoFixo`: Saldo de SB-1T para o Saldo da raiz;
  - `resgateSobe`: a fusão SB-1T → GB-T, com a posse da de GB-T pela raiz;
  - `grafiaDeCima`: o SOCORRISTA se junta ao "Socorrista" da raiz, e o nome que fica é "Socorrista";
  - `subidaJuntaOIsolado`: o "Incêndio" de SB-3T vem com o motivo `subida`;
  - `parteDaEscalaSobe`: o "Bioma-T" vira `Posse` para a raiz;
  - `mantemRenomeia`: o "Apoio" de SB-1T não se funde e é renomeado;
  - `naoAchado`: um `mantem` com nome inexistente.
- [ ] **Step 2:** ver os testes falharem. **Step 3:** implementar. **Step 4:** ver os testes passarem. **Step 5:** commit.

### Task 2: executar o plano (`executarFusoes`)

**Files:**
- Modify: `apps/api/src/heranca/fusoes.ts`
- Test: `apps/api/test/fusoes-heranca.test.ts`

**Interfaces:**
- Produces: `executarFusoes(c: Consulta, plano): Promise<{ reapontados: { cadastro: string; tabela: string; registros: number }[]; apagados: { cadastro: string; tabela: string; registros: number }[]; recusas: { item: string; tabela: string; motivo: string }[] }>`

Como cada passo funciona:
- **Reapontar.** As chaves estrangeiras de cada cadastro vêm do catálogo (`pg_constraint`), como na 6.299. Nenhuma lista é escrita à mão. Para cada chave: `update <tabela> set <coluna> = para where <coluna> = de`.
- **Regras para valor único, por tabela.** Sem regra, a fusão recusa.
  - **`turno` (serviço):** cada turno do item fundido corresponde ao turno de mesma letra do item que sobra.
    - Primeiro, reaponte o que aponta para o turno, com as chaves do catálogo para `turno`. Depois, apague os turnos do item fundido.
    - Se faltar a letra, ou se o horário for diferente, a fusão recusa.
  - **Vínculos repetidos:** `escala_servico`, `escala_guarnicao`, e a composição da guarnição e as vagas por função (na `funcao`).
    - A linha que viraria repetida é apagada, porque o vínculo já existe no item que sobra.
    - O relatório conta essas linhas em `apagados`.
  - **Escala:**
    - Os vínculos e as versões (`escala_vinculo_versao` e as linhas dela) do item fundido são apagados: vale a configuração do que sobra.
    - O relatório lista o que o item fundido tinha e o que sobra não tem, com a frase "deixa de estar na escala".
    - O que é do mês e da unidade é reapontado: alocações, estados, prévias, remessas, documentos, funções padrão e `oficiais_mes`.
    - `funcao_padrao` e `funcao_padrao_acumulo` mudam juntas, na mesma transação. Use a chave adiada ou recrie as linhas (spec, seção 9, etapa 3).
  - **`cota` (`cota_unica`):** a fusão recusa. Veja o item 2 do Review Focus.
  - **`servico_do_papel`:** apague a linha que ficou igual à da unidade de cima. Veja o item 4 do Review Focus.
- **Posse:** `update <cadastro> set unidade_id = <raiz>`.
- **Renomeio:** `update ... set nome`.
- **Fim:** o item fundido é apagado. Isso vale também para o item desativado.

- [ ] **Step 1: os testes**, sobre a árvore da Task 1:
  - `alocacoesReapontadas`: as alocações da cópia do Saldo passam ao Saldo da raiz, pelo turno de mesma letra, e a cópia some;
  - `vinculoRepetidoApagado`: duas escalas com o mesmo serviço depois da fusão ficam com uma linha só;
  - `escalaFundidaPerdeAConfiguracao`: o relatório lista o que deixa de estar na escala;
  - `cotaRepetidaRecusa`: a recusa e nada gravado;
  - `turnoDiferenteRecusa`;
  - `funcaoPadraoComAcumulo`: a fusão de uma escala com funções padrão em acúmulo passa;
  - `papelIgualAoDeCimaSai`: só quando a tabela existe.
- [ ] **Step 2:** ver os testes falharem. **Step 3:** implementar. **Step 4:** ver os testes passarem. **Step 5:** commit.

### Task 3: o script, a prévia e a conferência final

**Files:**
- Create: `apps/api/scripts/fundir-heranca.ts` e `apps/api/src/heranca/relatorio-das-fusoes.ts` (`relatorioDasFusoes(...)`, Markdown)
- Modify: `apps/api/src/heranca/executar.ts` (argumentos `--decisoes`, `--aplicar`, `--esquema` e `--saida`; a saída padrão é `fusoes-heranca.md`, que entra no `.gitignore`)
- Test: `apps/api/test/fusoes-heranca.test.ts`

Como o script trabalha:
- Uma transação: planejar, executar e rodar o `levantarHeranca` no fim.
- Ele grava (`commit`) só se houver `--aplicar`, nenhuma recusa, `naoAchados` vazio, zero cópias de fixo e zero nomes repetidos na linha. Em qualquer outro caso, desfaz tudo (`rollback`).
- O relatório começa por uma linha que diz se foi prévia ou gravação, e por quê.
- Depois vêm, nesta ordem: as fusões por cadastro (com o motivo), as tomadas de posse, os nomes trocados, o que deixa de estar em cada escala, as recusas e o levantamento final.

- [ ] **Step 1: os testes:**
  - `semAplicarNadaMuda`: as contagens são iguais antes e depois;
  - `aplicarGrava`;
  - `sobrouRepetidoDesfaz`: uma decisão que deixa um nome repetido;
  - `recusaDesfaz`;
  - `esquemaDoEspelho`: com `--esquema`.
- [ ] **Step 2:** ver os testes falharem. **Step 3:** implementar. **Step 4:** ver os testes passarem.
- [ ] **Step 5: a prévia no espelho.** Rode `npx tsx --env-file=<arquivo .env> scripts/fundir-heranca.ts --esquema laboratorio --decisoes <arquivo fora do repo> --saida <fora do repo>`, sem `--aplicar`.
  - O arquivo de decisões tem o formato da Task 1, com os três itens de "Ficam como próprios".
  - Não cole o relatório no resumo, porque ele tem nomes reais de unidades. Mande só as contagens e as recusas.
- [ ] **Step 6:** `pnpm test && pnpm typecheck && pnpm build:vercel`. Depois, commit.

## Fica para depois

- **A conferência de nome único em toda gravação** (5.3): criar, renomear e mudar de dono. É uma entrega própria, depois que esta rodar no banco real.
- **Etapa 5:**
  - a 2ª SB ganha o "Ordinário 2ªSB/2ºGB", feito a partir da escala em que usa a adaptação, valendo de janeiro de 2027;
  - a adaptação vira um item "criado a partir de";
  - sai o gatilho `servico_registra_papel` e o resto do nome no código.
  - Até lá, a adaptação da 2ª SB continua valendo como hoje (decisão da PLANEJAMENTO).
