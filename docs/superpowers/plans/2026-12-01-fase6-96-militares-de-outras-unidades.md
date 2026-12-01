# Plano de implementação da 6.96: militares de outras unidades

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** três mudanças que saíram do teste real da escala da 1ª SB.
- Todos os militares trazidos de outra unidade aparecem na Grade.
- O serviço de um militar aparece na Grade de qualquer unidade em que ele aparece, com a marca de "escalado em outra unidade".
- O escalante gerencia os militares de outras unidades na tela Militares.

**Arquitetura:**
- **A Grade (`grade/grade.ts`):** o grupo "Outras seções" passa a incluir os vínculos externos vigentes. Os serviços de outras unidades, que a Grade já lê para conferir choques (`deOutras`), passam a entrar nos blocos do dia, como só leitura.
- **Trazer e tirar** passam do gestor para quem escala na unidade.
- **O gerenciamento** muda de tela: sai das Configurações e entra em Militares.
- Sem migração.

**Tecnologia:** API Hono + Postgres (PGlite nos testes), contratos zod, React 19, Vitest + Testing Library.

**Spec:** as linhas de 01/12/2026 em `docs/decisoes.md` sobre os militares de outras unidades, e a linha 6.96 do roadmap.

## Restrições gerais

- Branch `fase6-96-militares-de-outras-unidades`, a partir da main depois da 6.93.1. Uma entrega e um PR.
- **Quem traz e tira:** quem escala na unidade, ou acima dela (`CADASTRO`). Hoje é só o gestor (`apps/api/src/cadastros/externos.ts:43`, a frase "Trazer e tirar militar externo é do gestor da unidade."). Vale também para o botão da ficha de consulta (`apps/api/src/visao/consulta.ts:92`).
- **O serviço de outra unidade na Grade é só leitura:** sem clique para remover nem trocar, e sem entrar no lote nem nas permutas. O nome acessível e a dica dizem "Escalado em outra unidade: {serviço} ({sigla})".
- **Textos fixos:**
  - a aba: "De outras unidades";
  - a marca: "escalado em outra unidade";
  - no painel do dia: "Unidade de origem: {rótulo}";
  - a frase nova de quem não pode trazer: "Trazer e tirar militar de outra unidade é de quem escala nesta unidade.".
- **A 6.95 virá depois.** Ela tira o efetivo da escala pelas competências, e "trazer" vai continuar valendo para quem vem de fora do alcance. Nada aqui pode depender do jeito de hoje de achar o efetivo.
- **Testes:** nada de dado pessoal real. Nomes fictícios e matrículas `100xxx-x`.
- **Telas:** ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px.
- **Antes de entregar:** `pnpm test && pnpm typecheck && pnpm build:vercel`.
- **Modelos:** execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Trazido sem serviço no mês.** Aparece em "Outras seções" com a linha vazia, pronta para escalar, enquanto o vínculo estiver vigente em algum dia do mês.
2. **Vínculo que termina no meio do mês.** A linha aparece, e os dias fora do vínculo ficam travados como os dias fora de um período de rastreio.
3. **Serviço de outra unidade no mesmo dia de um serviço daqui.** Os dois aparecem na célula. O de fora tem a marca e não abre ações, e o choque continua marcado como hoje.
4. **Militar trazido para duas unidades.** Na Grade de cada uma, o serviço da outra aparece com a marca. Na de origem, os dois aparecem com a marca.
5. **Tirar o militar com serviço no mês.** A recusa ou o aviso de hoje continuam. Esta entrega não muda o que acontece com as alocações.

---

### Tarefa 1: a Grade mostra todos os trazidos e o serviço de outra unidade

**Arquivos:**
- Modificar: `apps/api/src/grade/grade.ts`.
  - **Os de fora (l.85):** `idsDeFora` passa a juntar quem foi escalado aqui sem estar lotado (como hoje) com quem tem `vinculo_externo` vigente nesta unidade em algum dia do mês. Os dias fora do vínculo entram como dias fora do período (`ativo` falso naquele dia).
  - **Os blocos do dia:** passam a incluir as alocações de `deOutras` (`alocacoesDaJanela`, `outra = true`) do mês, cada uma com `deOutraUnidade: { unidadeSigla: string }`.
- Modificar: `pacotes/contratos/src/grade.ts`. `ServicoNoDia` ganha `deOutraUnidade?: { unidadeSigla: string }`. O painel do dia (`PainelDoDia`) ganha `unidadeDeOrigem: string`, com o rótulo da lotação do militar (`rotuloDaLotacao`, da 6.92).
- Modificar: a célula da tabela da Grade e o painel do dia (`apps/web/src/componentes/grade/`).
  - O serviço com `deOutraUnidade` tem a marca, é só leitura e mostra a dica fixa.
  - O painel da direita mostra o serviço (qual, horário e onde) e a linha "Unidade de origem: {rótulo}".
  - A ficha continua abrindo pelo clique no nome.
- Teste: `apps/api/test/grade.test.ts` (ou o teste da leitura da Grade) e `apps/web/src/__testes__/grade-outras-unidades.test.tsx`

- [ ] **Passo 1: os testes que falham**
  - `it('os oito trazidos aparecem em "Outras seções", mesmo sem serviço')`
  - `it('o serviço do militar em outra unidade aparece na Grade da unidade de origem com a marca')`
  - `it('o serviço de fora é só leitura: sem remover, sem trocar, fora do lote e das permutas')`
  - `it('o painel do dia mostra "Unidade de origem: 6ª SB / 2º GB"')`
  - `it('o vínculo que termina no meio do mês trava os dias de depois')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar `pnpm --filter api test grade` e `pnpm --filter web test grade`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.96: a Grade mostra os trazidos e o serviço de outra unidade`.

### Tarefa 2: trazer e tirar ficam com quem escala, e a tela vai para Militares

**Arquivos:**
- Modificar: `apps/api/src/cadastros/externos.ts:41-43`. `POST` e `DELETE` passam de `GESTAO` para `CADASTRO`, com a frase nova.
- Modificar: `apps/api/src/visao/consulta.ts:92`. O botão "trazer" da ficha de consulta passa a aparecer para quem tem `CADASTRO` na unidade de trabalho.
- Modificar: `apps/web/src/routes/_app/militares.tsx`. A lista passa a ter duas abas, "Da unidade" (a de hoje) e "De outras unidades". A segunda mostra o componente `MilitaresDeOutrasUnidades`, que já tem a lista, a busca, trazer e tirar.
- Modificar: `apps/web/src/routes/_app/configuracoes-da-escala.tsx:66`. O bloco "Militares de outras unidades" sai da aba Voluntariado.
- Modificar: `apps/web/src/componentes/configuracoes/MilitaresDeOutrasUnidades.tsx`. `podeMudar` passa a ser quem escala (`!ehMilitarComum(eu)` na unidade de trabalho).
- Teste: `apps/api/test/externos.test.ts` e `apps/web/src/__testes__/militares.test.tsx`

- [ ] **Passo 1: os testes que falham**
  - `it('o escalante traz e tira um militar de outra unidade')`
  - `it('o militar comum recebe 403 com a frase nova')`
  - `it('Militares tem a aba "De outras unidades" com a lista e a busca')`
  - `it('as Configurações da escala não têm mais o bloco')`
  - `it('o botão trazer da ficha de consulta aparece para o escalante')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir nas três larguras.
- [ ] **Passo 5:** commit `6.96: trazer e tirar com quem escala, na aba De outras unidades`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
