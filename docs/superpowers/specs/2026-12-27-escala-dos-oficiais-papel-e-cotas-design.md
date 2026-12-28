# Escala dos oficiais: o papel de cada serviço, as cotas que ela gasta e os oficiais externos

**Situação:** modelagem da DOMÍNIO com o usuário, aprovada pelo usuário em 27/12/2026. Pedida pela PLANEJAMENTO, por ordem do usuário ("é um caso grave de acoplamento de código"). Catálogo de acoplamentos: A24.

**Ordem do trabalho** (decisão do usuário): primeiro, o motor de regras e a migração do banco, como está aqui; depois, a refatoração da tela da escala dos oficiais, em outra entrega.

## 1. Do que se trata

A escala dos oficiais (distribuição "rodada de cotas", RN-125) não diz no cadastro qual serviço faz o quê:
- O **JES** é achado pelo nome "JES", e o **Saldo** é "o primeiro dos outros", pela ordem dos serviços na escala (`oficiais/leitura.ts`, `servicosDaRodada`).
- A 6.307.1 (PR #870) troca isso pelo "primeiro serviço do tipo PJES". Com dois PJES na escala (CPRH e JES), o CPRH vira o JES.
- O JES lançado pelos oficiais gasta a **mesma cota de JES das praças**, pela mesma chave (`cadastros/chave-da-cota.ts`, `cota-do-servico.ts`). Para o usuário isso está errado: a cota de JES dos oficiais é outra.
- Oficiais de **outras unidades** tiram serviço na escala dos oficiais do 2º GB. Hoje a escala só enxerga os oficiais lotados na unidade dela ou abaixo.

## 2. O que fica decidido

### 2.1 O papel de cada serviço na escala dos oficiais

No cadastro da escala dos oficiais, cada serviço tem um papel:

| Papel | Quantos | Hoje | O que faz na conta |
|---|---|---|---|
| **Serviço do saldo** | exatamente um | o Saldo | Os lugares que sobram vão para ele, rateados entre os oficiais (RN-127). Sempre 1 oficial por turno, todos os dias. |
| **Serviço lançado antes** | um ou mais | o JES Oficiais | Todo serviço que não é o do saldo. Vem por cota e é lançado à mão, primeiro. Cada lançamento ocupa um lugar do turno e reduz o rateio do saldo, e o serviço gasta a cota ligada a ele (2.2). |

- **Estrutura** **(proposta)**: o papel é uma coluna nova no vínculo entre a escala e o serviço (`escala_servico.papel`), que só a escala com distribuição "rodada de cotas" usa. O mesmo serviço pode ter papéis diferentes em escalas diferentes. Nas outras escalas, a coluna fica vazia.
- **Quem escolhe** (decisão do usuário, item 192 da VALIDAÇÃO): o usuário, na tela da escala dos oficiais. O código não fixa qual serviço é o do saldo.
- **O serviço do saldo é o Saldo comum** (decisão do usuário): em turnos, o saldo dos oficiais é o mesmo Saldo do Adm. A escala dos oficiais usa o serviço comum de Saldo, sem um "Saldo oficiais" à parte. Só o JES ganha um serviço próprio, por causa da cota (2.2).
- Nem o nome nem a ordem do serviço decidem mais nada. A troca pelo "primeiro PJES" da 6.307.1 não entra.

### 2.2 As cotas que a escala dos oficiais gasta

- **A cota de JES dos oficiais é outra cota.** Ela é cadastrada na tela Cotas como qualquer outra, sem marca nenhuma.
- **Nomes não se repetem** (regra da herança). A cota pertence a um serviço, e o serviço já tem o nome "JES". Por isso, a cota dos oficiais é a de outro serviço, o **"JES Oficiais"**: criado a partir do JES ("criar a partir de"), com o mesmo tipo PJES e os mesmos turnos, e com a cota dele.
- **A ligação.** Na tela da escala dos oficiais, diz-se quais cotas a escala usa para deduzir os serviços antes de calcular os saldos. No modelo, a ligação já sai do 2.1: os serviços lançados antes gastam a cota deles, mês a mês, pela conta de sempre (RN-114 e RN-143). Só a escala dos oficiais faz essa ligação.
- O JES das praças continua gastando a cota do JES. Os lançamentos dos oficiais no JES Oficiais não tocam nessa cota.
- **Débito técnico aceito pelo usuário:** o ideal seria a cota ter nome próprio, para um serviço ter mais de uma cota no mês (a cota "JES" e a cota "JES Oficiais", do mesmo serviço JES). Ficou para depois, porque mexe na conta da cota restante, na sobra e na pergunta "que cota este lançamento gasta". A Grade e o PDF mostram "JES Oficiais", e não "JES".

### 2.3 A conta do mês (sem mudança)

Como na RN-127:
1. **Os lugares do mês:** os dias do mês vezes os turnos do serviço do saldo (hoje 2 por dia: 31 × 2 = 62).
2. **Menos** os serviços lançados antes.
3. **A sobra** é rateada pela presença de cada oficial: presença = dias de participação sem afastamento ÷ dias do mês. Exemplo: quem tira 15 dias de férias pega metade.

**O saldo acumulado** (decisão do usuário): os débitos e créditos de cada oficial passam de mês a mês. Quem compensa é o escalante, ao escalar; o sistema só mostra os débitos e créditos. O rateio do mês não muda por causa deles.

O saldo da praça é outra coisa: um número fixo por militar (hoje 6 Saldos no mês, no parâmetro "Saldos do Adm por militar"), que as exceções reduzem.

### 2.4 Os oficiais externos

- **O que acontece:** a escala dos oficiais é do 2º GB, mas oficiais de outras unidades tiram serviço nela. A ideia de uma competência "escala dos oficiais" foi abandonada.
- **Um vínculo próprio da escala dos oficiais** (decisão do usuário):
  - O gestor traz um oficial de outra unidade, com data de início e, se quiser, de fim.
  - O oficial aparece só na escala dos oficiais. Não entra nas outras escalas da unidade nem nas operações.
  - A lotação dele não muda.
- **Estrutura** **(proposta)**: `oficiais_externo` (id, escala_id, militar_id, desde, ate, observação), com a auditoria padrão. Os períodos do mesmo oficial na mesma escala não se sobrepõem, como no `vinculo_externo`.
- **Na rodada:**
  - O gestor escolhe se o externo participa, como faz com os oficiais da casa (RN-126).
  - A presença dele são os dias do vínculo dentro do mês, menos os dias de afastamento, e entra no rateio como a de qualquer oficial.
  - O saldo acumulado dele fica guardado na unidade da escala, o 2º GB (`oficiais_saldo.unidade_id`), como o dos outros.
- **Elegíveis** (RN-126 passa a dizer): os oficiais lotados na unidade da escala ou nas de baixo, **mais os trazidos pelo vínculo de oficial externo**.
- **RN-32:** o vínculo de militar externo (o das praças e das operações) continua como está. O oficial externo da escala dos oficiais é outro vínculo.
- **Débito técnico aceito pelo usuário:** são dois vínculos de externo diferentes. Unificar obrigaria a remodelar a exportação geral.

### 2.5 Quem é oficial e quem é praça

Decisão do usuário: uma regra só, fixa no código, como a hierarquia da CNH.
- **Oficial:** está no QOC ou no QOA.
- **Praça:** está no QBMG.
- **Sem quadro:** continua nas escalas das praças, como hoje, com a pendência na ficha (RN-137).

**Como está hoje:** a escala dos oficiais usa QOC ou QOA. As escalas das praças (`escala/quadros-da-escala.ts`, `ehOficial`) e a enquete (`enquete/quem.ts`) tratam como oficial "tudo o que não é QBMG". Passa a ser uma definição só, num lugar só, usada por todos. A marca "de oficiais" do quadro existe (coluna `quadro.oficial`, migração 0032, ligada e desligada em Configurações › "Quem vê o quê") e continua valendo só para a camada de visão; a escala e a enquete passam à regra fixa. Correção de 28/12, na 6.313.2.

### 2.6 O que se aproveita da escala comum (sem mudança)

Os estados do mês (rascunho, prévia, publicada, retificada), as alocações, o choque, o dia vermelho (RN-117), as coberturas (RN-129), o saldo acumulado e o memorial de cálculo (RN-131).

## 3. Migração

Hoje só a DInter/1 tem escala dos oficiais (informação do usuário, 27/12).

- **O papel dos serviços.** Na escala dos oficiais da DInter/1, o serviço "JES" vira o JES Oficiais (abaixo), "lançado antes", e o outro vira "serviço do saldo", como o código já decide hoje.
- **A cota** (decisão do usuário):
  - Cria-se o serviço "JES Oficiais" a partir do JES, na DInter/1, e ele passa a ser o serviço lançado antes da escala dos oficiais.
  - **Meses que migram:** dezembro de 2026 e janeiro de 2027.
  - **As cotas dos oficiais passam para o JES Oficiais exatamente como estão:** 6 JES em dezembro de 2026 e 12 JES em janeiro de 2027.
  - Os JES lançados pelos oficiais nesses meses passam para o JES Oficiais.
  - A cota do JES das praças não é tocada.
  - Os meses publicados antes de dezembro não mudam. Os PDFs guardados são cópias.
- **O Saldo da escala.** A escala dos oficiais da DInter/1 passa a usar o Saldo comum. Quem planeja confere no banco se ela já está ligada a ele (as fusões da 6.301 levaram as cópias do Saldo para o CBMPE) e, se ainda estiver ligada a uma cópia, a troca pelo comum, com os lançamentos dos meses abertos.
- **Os oficiais externos.** Não há dado a migrar: o vínculo é novo.
- **Quem é oficial.** A regra única só muda o resultado para quem está num quadro que não é QOC, QOA nem QBMG. O levantamento lista esses militares antes de a regra entrar.

## 4. O que muda nos textos quando a entrega entrar

- **RN-125:** o papel de cada serviço (2.1).
- **RN-126:** os elegíveis, com os externos (2.4).
- **RN-127:** "os serviços lançados antes", e não "o JES".
- **RN-32:** a linha sobre o outro vínculo.
- **RN-133 e RN-137:** oficial, praça e sem quadro (2.5).
- **RN-71** (o oficial do Adm emprestado ao Pronto, 50% em dias úteis): sai. Não existe na prática (decisão do usuário, item 192 da VALIDAÇÃO).
- **Glossário:**
  - novos: "Serviço do saldo", "Serviço lançado antes", "Oficial externo";
  - atualizado: "Cobertura" (sem mudança de sentido).
- **Artefato de acoplamento:** o A24 vira resolvido, e entram os débitos D12 (a cota sem nome próprio) e D13 (os dois vínculos de externo).

## 5. Fica para quem vai planejar

- Como a escala dos oficiais pede o papel dos serviços na tela de hoje, até a refatoração.
- A ordem com a 6.307.1: o trecho de `servicosDaRodada` sai dela e entra nesta entrega.
- A tela do vínculo de oficial externo, que fica para a refatoração da tela. Até lá, pode ser uma lista simples na própria escala dos oficiais.
