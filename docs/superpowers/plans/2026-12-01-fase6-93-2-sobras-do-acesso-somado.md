# 6.93.2: sobras do acesso somado — plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou superpowers:subagent-driven-development) para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** corrigir as duas pendências que a DESENVOLVIMENTO deixou registradas ao entregar a 6.93.1.
1. A Seção de Pessoal escolhe, no "Novo militar", qualquer seção do 2º GB.
2. O bloco "Acesso ao sistema" da ficha some para quem não pode dar nível de acesso.

**Arquitetura:** só site, sem migração e sem mudança na API.
- A rota `GET /api/unidades-de-lotacao` já devolve só as unidades no alcance do Pecúlio da pessoa, pela soma da 6.93.1 (`apps/api/src/cadastros/militares.ts:403-424`). O filtro do site, que exige a unidade entre as de trabalho, é o que corta as seções.
- O bloco "Acesso ao sistema" mostra o 403 de `consultaAcesso` como erro. Para quem não tem nível na lotação, ele deve simplesmente não aparecer.

**Tecnologia:** React 19, TanStack Query, Vitest e Testing Library.

**Spec:** a linha 6.93.1 do roadmap (as pendências menores) e as decisões de 01/12/2026 sobre o acesso somado em `docs/decisoes.md`. A dona do assunto age em todo o alcance, e quem dá nível de acesso segue só pela hierarquia (escolha 2 da 6.93.1).

## Restrições gerais

- Branch `fase6-93-2-sobras-do-acesso-somado`, a partir da `origin/main`. Uma entrega, um PR.
- Nada de dado pessoal real em teste: nomes fictícios e matrículas `100xxx-x`. Testes que dependem do dia usam `fixarHoje()`.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Escalante de uma seção, sem competência:** o "Novo militar" continua oferecendo só a seção dele e as de baixo, porque é isso que a API devolve. Nada muda para ele.
2. **Seção de Pessoal com Pecúlio sobre o 2º GB:** a lista traz as seções do 2º GB. Com uma só unidade possível, ela já vem escolhida, como hoje.
3. **Erro que não é 403 no "Acesso ao sistema"**, como 500 ou falta de rede: o bloco continua aparecendo com a mensagem de erro. Só o 403 esconde o bloco.
4. **O 404 da ficha** continua com o tratamento de hoje e não esconde o bloco.

---

### Tarefa 1: o "Novo militar" usa a lista da API como ela vem

**Arquivos:**
- Modificar: `apps/web/src/api/peculio.ts`, onde fica `secoesDoCadastro`, nas linhas 40-46.
  - A lista de `consultaUnidadesDeLotacao` já vem filtrada pelo alcance.
  - `secoesDoCadastro` deixa de exigir que a unidade esteja em `eu.unidades`. Passa a devolver a lista recebida, ou é removida, e `NovoMilitar.tsx:44` usa `secoes.data` direto.
  - O comentário diz que o filtro é da API (6.93.1).
- Conferir: `podeCadastrarMilitar` continua como está, pelos alcances do `/api/eu`.
- Teste: `apps/web/src/__testes__/peculio.test.tsx` (os casos em 380-390) e o teste do "Novo militar", em `apps/web/src/__testes__/militares.test.tsx` ou onde o diálogo já é testado.

- [ ] **Passo 1: os testes que falham**
  - `it('a Seção de Pessoal escolhe no Novo militar as seções do 2º GB que a API devolve, mesmo sem nível nelas')`: com `eu` de nível só na SP e a competência Pecúlio sobre o 2º GB, e com a API devolvendo `['1ª SB', '6ª SB']`, as duas aparecem para escolha.
  - Ajustar os casos de `secoesDoCadastro` em `peculio.test.tsx:380-390` ao comportamento novo, ou removê-los junto com a função.
- [ ] **Passo 2:** rodar `pnpm --filter web test peculio militares`. Esperado: FALHA no caso novo.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.93.2: o Novo militar oferece as seções do alcance do Pecúlio`.

### Tarefa 2: o "Acesso ao sistema" some para quem não pode dar nível

**Arquivos:**
- Modificar: `apps/web/src/componentes/militares/AcessoAoSistema.tsx:45`.
  - Quando `error` é um `ErroApi` com `status === 403`, o componente devolve `null`.
  - Outros erros continuam com a mensagem, como hoje.
- Teste: `apps/web/src/__testes__/acesso-ao-sistema.test.tsx`.

- [ ] **Passo 1: os testes que falham**
  - `it('com 403 na consulta do acesso, o bloco Acesso ao sistema não aparece')`: não há região ou título "Acesso ao sistema" e não aparece o texto "Você não tem permissão".
  - `it('com outro erro, o bloco aparece com a mensagem')`: 500, com a mensagem no `role="alert"`.
- [ ] **Passo 2:** rodar `pnpm --filter web test acesso-ao-sistema`. Esperado: FALHA no primeiro.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.93.2: o Acesso ao sistema some para quem não dá nível de acesso`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.
