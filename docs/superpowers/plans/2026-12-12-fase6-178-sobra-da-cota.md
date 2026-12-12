# 6.178: a sobra da cota passa para o mês seguinte

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefa 3):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga o padrão da tela Cotas de hoje.

**Objetivo:** a cota disponível num mês passa a ser a cota recebida no mês mais o que faltou escalar no mês anterior. Só passa a sobra a cota que tem ligada a opção nova "Acumula para o mês seguinte".

**Origem:** item 187 do pool da VALIDAÇÃO, decidido pelo usuário em 12/12/2026. O usuário também respondeu à PLANEJAMENTO, no mesmo dia, as duas perguntas que faltavam (o valor inicial da opção e o mês sem cota).

**Como é hoje:**
- cada cota é de um serviço, uma unidade e um mês (RN-35);
- a restante é a quantidade do mês menos as alocações do mês (RN-114);
- a sobra se perde no fim do mês;
- a cota acabada trava escalar mais (RN-126);
- sem cota no mês, vale zero.

**Spec (as decisões do usuário, exatas):**
- **A. Não encadeia.** Entra só a sobra do mês imediatamente anterior, sem o que esse mês trouxe de antes. A conta, com piso zero:
  - disponível = recebida no mês + sobra;
  - sobra = recebida no mês anterior − alocações do mês anterior.
- **B. Sem limite de calendário:** a sobra não zera na virada do ano. Dezembro passa para janeiro.
- **C. A opção "Acumula para o mês seguinte"** vai no cadastro da cota. Só a cota com a opção ligada passa a sobra adiante.
  - **O valor inicial:** começam ligadas as cotas de dezembro de 2026 em diante e toda cota nova. As de meses anteriores ficam desligadas, porque esses meses não foram escalados no sistema e a sobra seria a cota inteira.
- **D. A sobra nunca fica negativa.** A cota estourada não desconta do mês seguinte.
- **E. A sobra vale mesmo sem cota no mês.** Exemplo: dezembro deixou 6 de JES e janeiro não tem cota de JES. Então janeiro aceita escalar até 6 de JES, e a tela Cotas mostra uma linha `0 do mês + 6 de dezembro`.
- **As telas:**
  - a tela Cotas mostra a separação, por exemplo `40 do mês + 6 de novembro`;
  - a Escala do mês e o Efetivo por dia mostram só o total, por exemplo `JES: restam 32 de 46`;
  - a trava da RN-126 usa o total disponível.
- **A estrutura** (proposta da VALIDAÇÃO, conferida pela PLANEJAMENTO): nenhuma tabela nova. A sobra é calculada da cota e das alocações do mês anterior. Só entra a coluna booleana da opção.

**Branch:** `fase6-178-sobra-da-cota`. **Migração:** `0097_cota_acumula.sql`.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **F. "Recebida" é a quantidade da cota cadastrada**, e não o disponível. É o que faz a decisão A valer: a sobra de novembro não passa por dezembro até janeiro.
- **G. O serviço casa pelo serviço em vigor de cada mês** (6.98.6, `servico_em_vigor`):
  - a sobra da cota de novembro conta as alocações de novembro pelo serviço que valia em novembro;
  - ela entra em dezembro no serviço que vale em dezembro.
- **H. A linha só da sobra (decisão E)** tem a prioridade da cota do mês anterior. Ela não tem editar, remover nem dias.
  - Cadastrar a cota do mesmo serviço no mês junta as duas numa linha, por exemplo `40 do mês + 6 de dezembro`.
  - Serviço desativado não ganha linha de sobra, porque a cota de serviço desativado é recusada (RN-35).
- **I. As metas dos dias (RN-125) continuam medidas pela quantidade recebida.** A soma das metas não passa da quantidade cadastrada, e a sobra vale nos dias sem meta. A sobra muda se o mês anterior ganhar ou perder alocações, e uma meta medida pelo total poderia ficar impossível.
- **J. A sobra é calculada na hora.** Se o mês anterior ganha ou perde alocações (numa retificação, por exemplo), a sobra muda junto.
- **K. "Copiar do mês anterior" copia a opção.** A importação de cotas não ganha coluna nova: a planilha é o contrato, e a cota importada nasce com a opção ligada, como toda cota nova.
- **L. O "JES restam" da escala dos oficiais soma a sobra.** O Painel do mês não muda: continua com a cota recebida.

## Global Constraints

- Nenhum dado real: testes só com nomes fictícios e a marca `de_teste` na API.
- **Os textos, exatos:**
  - na tela Cotas, embaixo de `34 de 46`, a linha `40 do mês + 6 de novembro`. Com sobra zero, essa linha não aparece;
  - o mês da sobra é só o nome do mês, com `nomeDoMes` de `contratos`: `de novembro`, `de dezembro`;
  - a caixa do diálogo da cota: `Acumula para o mês seguinte`. Ela vem marcada na cota nova;
  - abaixo da caixa: `O que faltar escalar neste mês entra no mês seguinte.`;
  - nas telas de escala, o texto de hoje com o total: `JES: restam 32 de 46` e `JES: 2 acima da cota de 46`;
  - as frases de recusa da RN-126 não mudam.
- A migração não leva o prefixo do esquema, para valer no real e no espelho do Laboratório, e roda duas vezes sem mudar nada.

## Review Focus

1. **A cota estourada no mês anterior não desconta.** Com 40 recebidas e 44 escaladas em novembro, dezembro tem só a cota dele: a sobra é zero, e não −4. Teste na Tarefa 1.
2. **Não encadeia.** Em novembro, 40 recebidas e 34 escaladas deixam sobra de 6, e dezembro fica com 46. Em dezembro, 40 recebidas e 44 escaladas: janeiro recebe sobra zero, e não 2. Teste na Tarefa 1.
3. **A virada do ano.** A sobra de dezembro de 2026 entra em janeiro de 2027. Teste na Tarefa 1.
4. **O mês sem cota com sobra.** Escalar o JES em janeiro sem cota de janeiro passa até a sobra. A próxima vez recusa com a frase de cota acabada (`A cota de JES em janeiro de 2027 acabou. …`), e não com a de "Não há cota". Teste na Tarefa 1.
5. **A opção desligada no mês anterior.** Ela não passa sobra, mesmo com cota sobrando. Uma cota de outubro (anterior a dezembro) fica desligada depois da migração. Teste na Tarefa 1, com o teste da migração.

---

### Tarefa 1: a migração, o cadastro e a sobra na trava (API)

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0097_cota_acumula.sql`. Ela faz:
  - `alter table cota add column if not exists acumula boolean not null default true`;
  - `update cota set acumula = false where mes < date '2026-12-01' and acumula`.
- Contratos, em `pacotes/contratos/src/cotas-feriados.ts`:
  - `NovaCota` ganha `acumula: z.boolean().optional()`. Sem o campo, vale `true`;
  - `EdicaoCota` herda o campo, opcional;
  - `Cota` muda como descrito em Interfaces.
- API:
  - `apps/api/src/cadastros/cota-do-servico.ts`: a função nova `sobrasDoMesAnterior`, e `cotaDoServico` passa a somar a sobra;
  - `apps/api/src/cadastros/cotas.ts`: `cotasDoMes` com a sobra e a linha só da sobra; `POST` e `PATCH` gravam `acumula`; "Copiar do mês anterior" (linhas 218-232) copia `acumula`.
- Testes:
  - `apps/api/test/cotas.test.ts`;
  - `apps/api/test/cota-com-dias.test.ts`, com a trava e as metas;
  - o teste novo `apps/api/test/migracao-0097.test.ts`.

**Interfaces:**
- Produz:
  - `sobrasDoMesAnterior(c: Consulta, unidadeId: string, mes: string): Promise<Map<string, SobraDaCota>>`. A chave é o serviço em vigor no mês `mes`. A função:
    - lê as cotas do mês anterior com `acumula`;
    - conta as alocações do mês anterior com `escaladosDosServicos`, pelo serviço em vigor naquele mês;
    - devolve só as sobras maiores que zero;
  - `type SobraDaCota = { quantidade: number; mes: string; servicoId: string; servico: string; cor: string; prioridade: number }`. Aqui `mes` é o mês anterior, `aaaa-mm`, e `servicoId` é o da cota do mês anterior;
  - `CotaDoServico` passa a ser `{ id: string | null; quantidade: number; dias: DiaDaCota[] }`. `quantidade` é o disponível (recebida + sobra). Sem cota no mês e com sobra, vem `{ id: null, quantidade: sobra, dias: [] }`. Sem cota e sem sobra, continua `null`;
  - `Cota`, em contratos:
    - **muda:** `id: string | null`. É `null` na linha só da sobra, que tem `quantidade: 0`;
    - **campos novos:** `acumula: boolean`, `sobra: { quantidade: number; mes: string } | null` e `disponivel: number`. `disponivel` é `quantidade` mais a sobra;
    - **continua:** `distribuidas`, contada como hoje.

- [ ] **Passo 1: os testes que falham.** Cenário fictício: uma seção com o serviço JES, que é PJES.
  - **A sobra passa:** novembro tem 40 de JES, com `acumula`, e 34 alocações. A cota de dezembro (40) vem com `sobra: { quantidade: 6, mes: '2026-11' }` e `disponivel: 46`.
  - **Review Focus 1:** com 44 alocações em novembro, dezembro vem com `sobra: null` e `disponivel: 40`.
  - **Review Focus 2:** com dezembro em 46 de disponível e 44 alocações, janeiro vem com `sobra: null`.
  - **Review Focus 3:** dezembro de 2026, com sobra de 3, passa para janeiro de 2027.
  - **Review Focus 4:**
    - janeiro sem cota de JES, com sobra de 6 de dezembro: `cotasDoMes` traz a linha `{ id: null, quantidade: 0, sobra: { quantidade: 6, mes: '2026-12' }, disponivel: 6, acumula: false }`;
    - escalar o JES em janeiro passa 6 vezes. A 7ª recusa com `A cota de JES em janeiro de 2027 acabou. Para escalar mais, aumente a cota na tela Cotas.`;
    - um serviço sem cota e sem sobra continua recusando com `Não há cota de …`.
  - **Review Focus 5:** novembro com `acumula: false` não passa sobra.
  - **O cadastro:**
    - `POST` sem `acumula` grava `true`, e com `acumula: false` grava `false`;
    - `PATCH { acumula: false }` muda só a opção;
    - "Copiar do mês anterior" leva a opção de cada cota.
  - **A migração (`migracao-0097.test.ts`):**
    - uma cota de outubro de 2026 fica com `acumula = false`, e uma de dezembro de 2026 com `true`;
    - rodar a migração outra vez não muda nada.
  - **As metas (decisão I):** a soma das metas de dezembro continua limitada a 40, e não a 46.
- [ ] **Passo 2:** rode e veja falhar pelo motivo certo.
- [ ] **Passo 3: a implementação.**
  - **`sobrasDoMesAnterior`.** O mês anterior é `somarMeses(mes, -1)`, de `contratos`. Em janeiro, ele dá dezembro do ano anterior. A consulta devolve as duas chaves:
    ```sql
    select c.servico_id, c.quantidade, c.prioridade, s.nome as servico, s.cor,
           servico_em_vigor(c.servico_id, c.unidade_id, c.mes) as vale_antes,
           servico_em_vigor(c.servico_id, c.unidade_id, $3::date) as vale_agora
      from cota c join servico s on s.id = c.servico_id
     where c.unidade_id = $1 and c.mes = $2::date and c.acumula
    ```
    Aqui `$2` é o mês anterior e `$3` é o mês atual. A sobra é `max(0, quantidade − escalados do mês anterior em vale_antes)`. A chave do mapa é `vale_agora`. A linha só entra no mapa com sobra maior que zero e com o serviço de `vale_agora` ativo.
  - **`cotaDoServico`** soma a sobra do serviço pedido, pelo serviço em vigor, ao `quantidade` da cota. Sem cota e com sobra, devolve a cota sem id. Assim a trava, o lote (`escala/lote.ts`) e o "Adicionar serviço" da Grade (`grade/dia.ts`) ganham a sobra sem mudar a regra do motor (`conferirCota`).
  - **`cotasDoMes`:**
    - acrescenta a sobra e o `disponivel` em cada cota, pelo `valeId`;
    - acrescenta uma linha só da sobra para cada sobra sem cota no mês, com a prioridade e a cor da cota anterior;
    - continua ordenando por prioridade e serviço.
  - **A trava das metas** (`cotas.ts:148-151` e `:178-182`) continua comparando com `quantidade`.
- [ ] **Passo 4:** rode os testes de contratos e da api, um pacote por vez. Tudo verde.
- [ ] **Passo 5:** commit.
  `git commit -m "6.178: a sobra da cota passa para o mês seguinte (migração 0097, a opção Acumula)"`

### Tarefa 2: o total disponível nas outras leituras (API)

**Arquivos:**
- `apps/api/src/efetivo/efetivo-do-dia.ts:175-185`: `cotasRestantes` soma `disponivel`, e não `quantidade`. A linha só da sobra também entra.
- `apps/api/src/oficiais/leitura.ts:103-108`: `jesDoMes` soma a sobra do JES da unidade. Sem cota e com sobra, `cota` é a sobra, e não `null`.
- Testes: `apps/api/test/efetivo-do-dia.test.ts` (as cotas restantes) e o teste da leitura dos oficiais com o JES.

**Interfaces:**
- Usa: `sobrasDoMesAnterior`, `cotasDoMes` com `disponivel` (Tarefa 1).
- `CotaRestante` (em `contratos/src/efetivo-do-dia.ts`) não muda de forma: `quantidade` passa a ser o disponível.

- [ ] **Passo 1: os testes que falham.**
  - **Efetivo por dia:** dezembro com 40 recebidas e sobra de 6 traz `quantidade: 46`. Janeiro sem cota e com sobra de 6 traz o JES com `quantidade: 6`.
  - **Oficiais:** o `jesDoMes` de dezembro, com 10 recebidas e sobra de 2, dá `cota: 12`.
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3:** implemente com os mesmos helpers. Nenhuma conta nova fica fora de `cota-do-servico.ts`.
- [ ] **A exportação das cotas (6.179), se já estiver na main:** a janela lista também a linha só da sobra, e a rota aceita o serviço dela. Teste: janeiro sem cota e com sobra de dezembro exporta os serviços de janeiro daquele serviço.
- [ ] **Passo 4:** rode os testes da api. Tudo verde.
- [ ] **Passo 5:** commit.
  `git commit -m "6.178: o Efetivo por dia e o JES dos oficiais contam a sobra"`

### Tarefa 3: a tela Cotas e o total nas telas de escala (site), as regras e o DER

**Arquivos:**
- `apps/web/src/routes/_app/cotas.tsx`:
  - a coluna "Distribuídas" (linhas 152-180) usa `disponivel` na barra e em `34 de 46`, e mostra embaixo a linha da separação;
  - a linha só da sobra não tem botões nem o calendário dos dias;
  - o diálogo (linhas 212-260) ganha a caixa `Acumula para o mês seguinte`, com o texto de apoio.
- `apps/web/src/componentes/CotasRestantes.tsx:5-8`: usa `disponivel`. Assim, a Escala do mês e o Efetivo por dia mostram o total.
- `apps/web/src/componentes/cotas/CalendarioDaCota.tsx`: não abre na linha sem id.
- Regras, em `docs/negocio/regras/cotas-voluntariado-permutas.md`:
  - a **RN-35** ganha a opção;
  - a **RN-114** passa a dizer "cota restante = disponível − alocações do mês; disponível = recebida + sobra do mês anterior";
  - a **RN-126** passa a usar o total disponível, e a linha "sem cota no mês vale zero" passa a "sem cota e sem sobra no mês vale zero";
  - a **RN-143**, nova, traz a sobra: as decisões A a E e F a J, em uma frase cada, com o status "Funciona (6.178)". Atualize o contador de `docs/negocio/regras/LEIAME.md` para a RN-144.
- Glossário, `docs/negocio/glossario.md`:
  - "Cota" e "Cota restante" passam a citar a sobra;
  - verbete novo: "Sobra da cota", com o que faltou escalar no mês anterior, só da cota que acumula, sem encadear e nunca negativa (RN-143).
- O DER (`node docs/ferramentas/der/gerar-der.mjs`) e a seção `cota` da spec do esquema (`docs/superpowers/specs/2026-11-16-esquema-banco/`).
- Testes: `apps/web/src/__testes__/cotas.test.tsx` e `apps/web/src/__testes__/escala-do-mes.test.tsx` (as cotas restantes).

**Interfaces:**
- Usa: `Cota.disponivel`, `Cota.sobra`, `Cota.acumula`, `Cota.id: string | null` e `NovaCota.acumula` (Tarefa 1).

- [ ] **Passo 1: os testes que falham.**
  - **A tela Cotas:**
    - a cota com `quantidade: 40`, `sobra: { quantidade: 6, mes: '2026-11' }`, `disponivel: 46` e `distribuidas: 34` mostra `34 de 46` e `40 do mês + 6 de novembro`;
    - sem sobra, só `34 de 40`, sem a segunda linha;
    - a linha só da sobra (`id: null`) mostra `0 do mês + 6 de dezembro` e não tem os botões de editar e remover;
    - a barra usa `disponivel` no `aria-valuemax`.
  - **O diálogo:**
    - "Adicionar cota" vem com a caixa `Acumula para o mês seguinte` marcada e manda `acumula: true`;
    - desmarcada, manda `acumula: false`;
    - "Editar cota" de uma cota com `acumula: false` abre a caixa desmarcada.
  - **`CotasRestantes`:** com `disponivel: 46` e `distribuidas: 14`, o texto é `JES: restam 32 de 46`.
- [ ] **Passo 2:** rode e veja falhar.
- [ ] **Passo 3: a implementação.** A segunda linha segue o estilo do texto de apoio da tela (`text-apoio text-apagado`). A caixa usa o `Checkbox` que as outras telas já usam.
- [ ] **Passo 4:** rode os testes do web, depois `pnpm typecheck` e `pnpm build:vercel`.
- [ ] **Passo 5:** commit.
  `git commit -m "6.178: a tela Cotas mostra a sobra, e as telas de escala, o total"`

## Para a VALIDAÇÃO

**Antes de testar:** use o Laboratório ou uma seção de teste, com um serviço PJES fictício.

1. **A sobra passa.**
   - Em Cotas, no mês anterior, cadastre 10 do serviço e escale 7. No mês atual, cadastre 10.
   - A linha do mês atual mostra `0 de 13` e, embaixo, `10 do mês + 3 de <mês anterior>`.
2. **O total nas telas de escala.** Na Escala do mês e no Efetivo por dia aparece `<serviço>: restam 13 de 13`.
3. **A trava pelo total.** Dá para escalar 13 vezes no mês atual. Na 14ª, aparece a frase de cota acabada.
4. **A opção desligada.**
   - No mês anterior, edite a cota e desmarque `Acumula para o mês seguinte`.
   - No mês atual, a linha volta a `0 de 10`, sem a segunda linha.
5. **A cota estourada.** Escale 12 no mês anterior, com a opção ligada. O mês atual fica com 10, sem sobra.
6. **O mês sem cota.**
   - Remova a cota do mês atual.
   - Aparece a linha `0 do mês + 3 de <mês anterior>`, sem botões.
   - Dá para escalar 3 vezes.
7. **Os meses antes de dezembro.** Uma cota de novembro de 2026 abre com a caixa desmarcada.
